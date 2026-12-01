import rawCatalog from '@/data/course.catalog.json';
import rawQlt002 from '@/data/QLT-002/lesson.json';
import type {
  CatalogLessonEntry,
  CourseCatalog,
  LessonPackage,
  ValidationResult,
} from './types';
import { validateCourseCatalog, validateLessonPackage } from './validator';

export interface CatalogStats {
  total: number;
  pilotPackage: number;
  draftSourceOnly: number;
  planned: number;
  modules: string[];
}

export interface ContentRegistryState {
  catalogResult: ValidationResult<CourseCatalog>;
  catalog: CourseCatalog | null;
  lessons: Record<string, LessonPackage>;
  lessonValidationResults: Record<string, ValidationResult<LessonPackage>>;
  importedLessonIds: string[];
}

export function createInitialContentRegistry(): ContentRegistryState {
  const catalogResult = validateCourseCatalog(rawCatalog);
  const catalog = catalogResult.valid ? catalogResult.data : null;

  const lessons: Record<string, LessonPackage> = {};
  const lessonValidationResults: Record<string, ValidationResult<LessonPackage>> = {};

  // Seed registry generically from validated JSON packages matching catalog entries
  const seededPackages: Record<string, unknown> = {
    'QLT-002/lesson.json': rawQlt002,
  };

  if (catalog) {
    for (const entry of catalog.lessons) {
      if (entry.availability === 'pilot_package' && entry.packagePath) {
        const rawPkg = seededPackages[entry.packagePath];
        if (rawPkg !== undefined) {
          const result = validateLessonPackage(rawPkg, catalog);
          lessonValidationResults[entry.id] = result;
          if (result.valid && result.data) {
            lessons[entry.id] = result.data;
          }
        }
      }
    }
  }

  return {
    catalogResult,
    catalog,
    lessons,
    lessonValidationResults,
    importedLessonIds: [],
  };
}

export function computeCatalogStats(catalog: CourseCatalog | null): CatalogStats {
  if (!catalog) {
    return {
      total: 0,
      pilotPackage: 0,
      draftSourceOnly: 0,
      planned: 0,
      modules: [],
    };
  }

  let pilotPackage = 0;
  let draftSourceOnly = 0;
  let planned = 0;
  const moduleList: string[] = [];

  for (const item of catalog.lessons) {
    if (item.availability === 'pilot_package') pilotPackage += 1;
    else if (item.availability === 'draft_source_only') draftSourceOnly += 1;
    else if (item.availability === 'planned') planned += 1;

    if (!moduleList.includes(item.module)) {
      moduleList.push(item.module);
    }
  }

  return {
    total: catalog.lessons.length,
    pilotPackage,
    draftSourceOnly,
    planned,
    modules: moduleList,
  };
}

export function getFirstAvailableLessonEntry(
  catalog: CourseCatalog | null,
  lessons: Record<string, LessonPackage>
): CatalogLessonEntry | null {
  if (!catalog) return null;
  return (
    catalog.lessons.find(
      (entry) => entry.availability === 'pilot_package' && Boolean(lessons[entry.id])
    ) ?? null
  );
}

/**
 * Validates and safely merges a candidate lesson package JSON into the registry.
 * Rejects invalid packages without overwriting any existing valid package.
 */
export function tryImportLessonPackage(
  state: ContentRegistryState,
  jsonText: string
): {
  nextState: ContentRegistryState;
  result: ValidationResult<LessonPackage>;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      nextState: state,
      result: {
        valid: false,
        data: null,
        errors: [
          {
            path: '$',
            code: 'JSON_PARSE_ERROR',
            message:
              err instanceof Error
                ? `Lỗi cú pháp JSON: ${err.message}`
                : 'Không thể phân tích cú pháp JSON.',
          },
        ],
      },
    };
  }

  // Validate against schema + domain rules (don't block technical fixtures with new IDs)
  const validation = validateLessonPackage(parsed);
  if (!validation.valid || !validation.data) {
    return {
      nextState: state,
      result: validation,
    };
  }

  const pkg = validation.data;
  const nextLessons = { ...state.lessons, [pkg.id]: pkg };
  const nextResults = { ...state.lessonValidationResults, [pkg.id]: validation };

  let nextCatalog = state.catalog;
  if (nextCatalog) {
    const exists = nextCatalog.lessons.some((l) => l.id === pkg.id);
    if (!exists) {
      nextCatalog = {
        ...nextCatalog,
        lessons: [
          ...nextCatalog.lessons,
          {
            id: pkg.id,
            title: pkg.title,
            scope: pkg.scope,
            module: pkg.module,
            order: pkg.order,
            availability: 'pilot_package',
            packagePath: `${pkg.id}/lesson.json`,
          },
        ],
      };
    }
  }

  const importedLessonIds = state.importedLessonIds.includes(pkg.id)
    ? state.importedLessonIds
    : [...state.importedLessonIds, pkg.id];

  return {
    nextState: {
      ...state,
      catalog: nextCatalog,
      lessons: nextLessons,
      lessonValidationResults: nextResults,
      importedLessonIds,
    },
    result: validation,
  };
}
