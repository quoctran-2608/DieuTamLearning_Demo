import rawCatalog from '@/data/course.catalog.json';
import rawQlt002 from '@/data/QLT-002/lesson.json';
import type {
  CatalogLessonEntry,
  CourseCatalog,
  LessonPackage,
  ValidationResult,
} from './types';
import { validateCourseCatalog, validateLessonPackage } from './validator';
import {
  loadPersistedImportedPackages,
  savePersistedImportedPackages,
} from '../storage/packageStore';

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
  seededLessonIds: string[];
  importedLessonIds: string[];
  packageStoreWarnings: string[];
}

export interface PackageImportPreview {
  result: ValidationResult<LessonPackage>;
  replacesExistingId: boolean;
  replacesSeededPackage: boolean;
  existingContentVersion: string | null;
  unsupportedDiagramNote: string | null;
}

function mergePackageIntoCatalog(
  catalog: CourseCatalog | null,
  pkg: LessonPackage
): CourseCatalog | null {
  if (!catalog) return null;
  const idx = catalog.lessons.findIndex((l) => l.id === pkg.id);
  if (idx === -1) {
    return {
      ...catalog,
      lessons: [
        ...catalog.lessons,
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

  // Upgrade draft/planned catalog entry in controlled way when a valid pilot package is imported
  const current = catalog.lessons[idx];
  const updated: CatalogLessonEntry = {
    ...current,
    title: pkg.title,
    scope: pkg.scope,
    module: pkg.module,
    order: pkg.order,
    availability: 'pilot_package',
    packagePath: `${pkg.id}/lesson.json`,
  };
  const nextLessons = [...catalog.lessons];
  nextLessons[idx] = updated;
  return {
    ...catalog,
    lessons: nextLessons,
  };
}

export function createInitialContentRegistry(): ContentRegistryState {
  const catalogResult = validateCourseCatalog(rawCatalog);
  let catalog = catalogResult.valid ? catalogResult.data : null;

  const lessons: Record<string, LessonPackage> = {};
  const lessonValidationResults: Record<string, ValidationResult<LessonPackage>> = {};
  const seededLessonIds: string[] = [];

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
            seededLessonIds.push(entry.id);
          }
        }
      }
    }
  }

  // Hydrate validated user-imported packages persisted in localStorage across reloads
  const persisted = loadPersistedImportedPackages();
  const importedLessonIds: string[] = [];
  for (const pkg of persisted.packages) {
    lessons[pkg.id] = pkg;
    lessonValidationResults[pkg.id] = validateLessonPackage(pkg);
    catalog = mergePackageIntoCatalog(catalog, pkg);
    if (!importedLessonIds.includes(pkg.id)) {
      importedLessonIds.push(pkg.id);
    }
  }

  return {
    catalogResult,
    catalog,
    lessons,
    lessonValidationResults,
    seededLessonIds,
    importedLessonIds,
    packageStoreWarnings: persisted.quarantinedErrors,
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
 * Validates a candidate lesson JSON without mutating state, producing a metadata
 * and governance preview so the user can review before committing.
 */
export function previewImportLessonPackage(
  state: ContentRegistryState,
  jsonText: string
): PackageImportPreview {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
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
      replacesExistingId: false,
      replacesSeededPackage: false,
      existingContentVersion: null,
      unsupportedDiagramNote: null,
    };
  }

  const validation = validateLessonPackage(parsed);
  if (!validation.valid || !validation.data) {
    return {
      result: validation,
      replacesExistingId: false,
      replacesSeededPackage: false,
      existingContentVersion: null,
      unsupportedDiagramNote: null,
    };
  }

  const pkg = validation.data;
  const existing = state.lessons[pkg.id];
  const unsupportedDiagramNote =
    pkg.diagram && pkg.diagram.kind !== 'decision_sequence'
      ? `Loại sơ đồ "${String(pkg.diagram.kind)}" chưa có renderer hỗ trợ trong phiên bản pilot này.`
      : null;

  return {
    result: validation,
    replacesExistingId: Boolean(existing),
    replacesSeededPackage: state.seededLessonIds.includes(pkg.id),
    existingContentVersion: existing?.contentVersion ?? null,
    unsupportedDiagramNote,
  };
}

/**
 * Commits a previously validated lesson package into the registry and persists
 * imported packages in localStorage across reload.
 */
export function commitImportedLessonPackage(
  state: ContentRegistryState,
  pkg: LessonPackage,
  validation: ValidationResult<LessonPackage>
): {
  nextState: ContentRegistryState;
  persisted: boolean;
  persistWarning: string | null;
} {
  const nextLessons = { ...state.lessons, [pkg.id]: pkg };
  const nextResults = { ...state.lessonValidationResults, [pkg.id]: validation };
  const nextCatalog = mergePackageIntoCatalog(state.catalog, pkg);
  const importedLessonIds = state.importedLessonIds.includes(pkg.id)
    ? state.importedLessonIds
    : [...state.importedLessonIds, pkg.id];

  const importedList = importedLessonIds
    .map((id) => nextLessons[id])
    .filter((item): item is LessonPackage => Boolean(item));
  const saveRes = savePersistedImportedPackages(importedList);

  return {
    nextState: {
      ...state,
      catalog: nextCatalog,
      lessons: nextLessons,
      lessonValidationResults: nextResults,
      importedLessonIds,
    },
    persisted: saveRes.saved,
    persistWarning: saveRes.errorMessage,
  };
}

/**
 * Removes a user-imported package from localStorage & re-hydrates registry cleanly
 * (seeded packages such as QLT-002 are always preserved).
 */
export function removeImportedLessonPackage(
  state: ContentRegistryState,
  lessonId: string
): ContentRegistryState {
  if (!state.importedLessonIds.includes(lessonId)) return state;
  const remainingIds = state.importedLessonIds.filter((id) => id !== lessonId);
  const remainingPackages = remainingIds
    .map((id) => state.lessons[id])
    .filter((p): p is LessonPackage => Boolean(p));
  savePersistedImportedPackages(remainingPackages);
  return createInitialContentRegistry();
}

/**
 * Convenience wrapper used by regression scripts & direct import: validates and commits
 * if valid, rejecting invalid packages without overwriting existing valid packages.
 */
export function tryImportLessonPackage(
  state: ContentRegistryState,
  jsonText: string
): {
  nextState: ContentRegistryState;
  result: ValidationResult<LessonPackage>;
  persisted: boolean;
  persistWarning: string | null;
} {
  const preview = previewImportLessonPackage(state, jsonText);
  if (!preview.result.valid || !preview.result.data) {
    return {
      nextState: state,
      result: preview.result,
      persisted: false,
      persistWarning: null,
    };
  }
  const committed = commitImportedLessonPackage(state, preview.result.data, preview.result);
  return {
    nextState: committed.nextState,
    result: preview.result,
    persisted: committed.persisted,
    persistWarning: committed.persistWarning,
  };
}
