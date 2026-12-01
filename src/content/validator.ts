import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import lessonSchema from '@/data/lesson.schema.json';
import type {
  CatalogLessonEntry,
  CourseCatalog,
  LessonPackage,
  ValidationIssue,
  ValidationResult,
} from './types';
import { sha256Utf8Hex } from '../domain/sha256';
import { verifyCaseExpectedDebts } from '../domain/debt';
import {
  expectedYouTubeWatchUrl,
  isSafeHttpsUrl,
  isValidYouTubeVideoId,
  isYouTubeVideo,
} from '../domain/video';

const SUPPORTED_SCHEMA_VERSIONS = new Set(['1.0.0', '1.1.0']);
const EXPECTED_SECTION_IDS = [
  's01',
  's02',
  's03',
  's04',
  's05',
  's06',
  's07',
  's08',
  's09',
  's10',
];

const ajv = new Ajv2020({
  allErrors: true,
  strict: false,
});
addFormats(ajv);

const validateLessonSchema = ajv.compile(lessonSchema);

function checkUniqueIds(
  items: ReadonlyArray<{ id: string }>,
  basePath: string,
  errors: ValidationIssue[]
): Set<string> {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (seen.has(item.id)) {
      errors.push({
        path: `${basePath}[${index}].id`,
        code: 'DUPLICATE_ID',
        message: `Trùng mã định danh "${item.id}" trong ${basePath}.`,
      });
    } else {
      seen.add(item.id);
    }
  });
  return seen;
}

export function validateLessonPackage(
  rawInput: unknown,
  catalog?: CourseCatalog
): ValidationResult<LessonPackage> {
  const errors: ValidationIssue[] = [];

  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {
      valid: false,
      data: null,
      errors: [
        {
          path: '$',
          code: 'INVALID_ROOT',
          message: 'Gói bài học phải là một đối tượng JSON hợp lệ.',
        },
      ],
    };
  }

  const candidateVersion = (rawInput as Record<string, unknown>).schemaVersion;
  if (typeof candidateVersion === 'string' && !SUPPORTED_SCHEMA_VERSIONS.has(candidateVersion)) {
    errors.push({
      path: '/schemaVersion',
      code: 'UNSUPPORTED_SCHEMA_VERSION',
      message: `Phiên bản schema "${candidateVersion}" chưa được hỗ trợ (chỉ hỗ trợ 1.0.0 và 1.1.0).`,
    });
  }

  const schemaOk = validateLessonSchema(rawInput);
  if (!schemaOk && validateLessonSchema.errors) {
    for (const err of validateLessonSchema.errors) {
      errors.push({
        path: err.instancePath || '/',
        code: `SCHEMA_${(err.keyword || 'error').toUpperCase()}`,
        message: `${err.instancePath || '/'}: ${err.message || 'Không đạt chuẩn JSON Schema Draft 2020-12.'}`,
      });
    }
  }

  if (errors.length > 0) {
    return { valid: false, data: null, errors };
  }

  const lesson = rawInput as LessonPackage;

  // 1. Unique IDs across collections
  const sourceIds = checkUniqueIds(lesson.sources, '/sources', errors);
  const referenceIds = checkUniqueIds(lesson.references, '/references', errors);
  const sectionIds = checkUniqueIds(lesson.sections, '/sections', errors);
  checkUniqueIds(lesson.cases, '/cases', errors);
  checkUniqueIds(lesson.quiz, '/quiz', errors);
  checkUniqueIds(lesson.flashcards, '/flashcards', errors);
  if (lesson.diagram) {
    checkUniqueIds(lesson.diagram.steps, '/diagram/steps', errors);
  }

  // 2. Exact 10 sections s01..s10 in order
  if (lesson.sections.length !== 10) {
    errors.push({
      path: '/sections',
      code: 'SECTION_COUNT',
      message: `Bài học phải có đúng 10 phần (hiện có ${lesson.sections.length}).`,
    });
  } else {
    lesson.sections.forEach((sec, idx) => {
      if (sec.id !== EXPECTED_SECTION_IDS[idx]) {
        errors.push({
          path: `/sections[${idx}].id`,
          code: 'SECTION_ORDER',
          message: `Phần thứ ${idx + 1} phải có id "${EXPECTED_SECTION_IDS[idx]}", nhưng nhận "${sec.id}".`,
        });
      }
    });
  }

  // 3. Source SHA-256 UTF-8 verification & HTTPS URL check
  let verifiedSourceHashes = 0;
  lesson.sources.forEach((src, idx) => {
    if (!isSafeHttpsUrl(src.url)) {
      errors.push({
        path: `/sources[${idx}].url`,
        code: 'INVALID_SOURCE_URL',
        message: `URL nguồn "${src.id}" phải sử dụng giao thức HTTPS hợp lệ.`,
      });
    }
    const actualHash = sha256Utf8Hex(src.text);
    if (actualHash !== src.sha256) {
      errors.push({
        path: `/sources[${idx}].sha256`,
        code: 'SOURCE_HASH_MISMATCH',
        message: `Sai mã băm SHA-256 (UTF-8) ở nguồn "${src.id}" (kỳ vọng ${src.sha256.slice(0, 12)}…, thực tế ${actualHash.slice(0, 12)}…).`,
      });
    } else {
      verifiedSourceHashes += 1;
    }
  });

  // 4. Reference integrity (reference -> source)
  lesson.references.forEach((ref, idx) => {
    if (!sourceIds.has(ref.sourceId)) {
      errors.push({
        path: `/references[${idx}].sourceId`,
        code: 'MISSING_SOURCE_REF',
        message: `Tham chiếu "${ref.id}" trỏ tới sourceId "${ref.sourceId}" không tồn tại.`,
      });
    }
  });

  // Helper to verify refs array
  const verifyRefs = (refs: string[], path: string) => {
    refs.forEach((refId, idx) => {
      if (!referenceIds.has(refId)) {
        errors.push({
          path: `${path}[${idx}]`,
          code: 'MISSING_REFERENCE',
          message: `Tham chiếu "${refId}" tại ${path} không tồn tại trong references.`,
        });
      }
    });
  };

  lesson.sections.forEach((sec, idx) => verifyRefs(sec.refs, `/sections[${idx}].refs`));
  if (lesson.diagram) {
    verifyRefs(lesson.diagram.refs, '/diagram/refs');
  }
  lesson.flashcards.forEach((fc, idx) => verifyRefs(fc.refs, `/flashcards[${idx}].refs`));

  // 5. Quiz integrity
  lesson.quiz.forEach((q, idx) => {
    verifyRefs(q.refs, `/quiz[${idx}].refs`);
    if (q.type === 'single_choice') {
      const optIds = checkUniqueIds(q.options, `/quiz[${idx}].options`, errors);
      if (!optIds.has(q.correctOptionId)) {
        errors.push({
          path: `/quiz[${idx}].correctOptionId`,
          code: 'INVALID_CORRECT_OPTION',
          message: `Câu hỏi "${q.id}" có correctOptionId "${q.correctOptionId}" không nằm trong options.`,
        });
      }
    }
  });

  // 6. Cases: integer VND paid <= amount, unique row IDs, sectionId, expectedDebt & variant
  lesson.cases.forEach((c, idx) => {
    verifyRefs(c.refs, `/cases[${idx}].refs`);
    if (!sectionIds.has(c.sectionId)) {
      errors.push({
        path: `/cases[${idx}].sectionId`,
        code: 'MISSING_SECTION_REF',
        message: `Tình huống "${c.id}" tham chiếu sectionId "${c.sectionId}" không tồn tại.`,
      });
    }

    const rowIds = checkUniqueIds(c.rows, `/cases[${idx}].rows`, errors);
    let hasRowAmountError = false;
    c.rows.forEach((r, rIdx) => {
      if (r.paidVnd > r.amountVnd) {
        hasRowAmountError = true;
        errors.push({
          path: `/cases[${idx}].rows[${rIdx}].paidVnd`,
          code: 'PAID_EXCEEDS_AMOUNT',
          message: `Dòng "${r.id}" trong "${c.id}" có paidVnd (${r.paidVnd}) lớn hơn amountVnd (${r.amountVnd}).`,
        });
      }
    });

    if (!rowIds.has(c.variant.rowId)) {
      hasRowAmountError = true;
      errors.push({
        path: `/cases[${idx}].variant.rowId`,
        code: 'MISSING_VARIANT_ROW',
        message: `Biến thể "${c.variant.id}" trỏ tới rowId "${c.variant.rowId}" không tồn tại.`,
      });
    }

    if (!hasRowAmountError) {
      try {
        const verification = verifyCaseExpectedDebts(c);
        if (!verification.baseMatches) {
          errors.push({
            path: `/cases[${idx}].expectedDebtVnd`,
            code: 'EXPECTED_DEBT_MISMATCH',
            message: `Tình huống "${c.id}" có expectedDebtVnd=${c.expectedDebtVnd} nhưng kết quả tính lại là ${verification.baseDebtVnd}.`,
          });
        }
        if (!verification.variantMatches) {
          errors.push({
            path: `/cases[${idx}].variant.expectedDebtVnd`,
            code: 'VARIANT_DEBT_MISMATCH',
            message: `Biến thể "${c.variant.id}" có expectedDebtVnd=${c.variant.expectedDebtVnd} nhưng kết quả tính lại là ${verification.variantDebtVnd}.`,
          });
        }
      } catch (calcError) {
        errors.push({
          path: `/cases[${idx}]`,
          code: 'DEBT_CALC_ERROR',
          message: calcError instanceof Error ? calcError.message : 'Lỗi tính toán nợ thuế.',
        });
      }
    }
  });

  // 7. Video cross-check
  if (lesson.video) {
    if (!isSafeHttpsUrl(lesson.video.qaUrl)) {
      errors.push({
        path: '/video/qaUrl',
        code: 'INVALID_QA_URL',
        message: 'video.qaUrl phải là đường dẫn HTTPS hợp lệ.',
      });
    }
    if (isYouTubeVideo(lesson.video)) {
      if (!isValidYouTubeVideoId(lesson.video.videoId)) {
        errors.push({
          path: '/video/videoId',
          code: 'INVALID_YOUTUBE_ID',
          message: `videoId YouTube "${lesson.video.videoId}" không đúng định dạng 11 ký tự.`,
        });
      } else {
        const expectedUrl = expectedYouTubeWatchUrl(lesson.video.videoId);
        if (lesson.video.url !== expectedUrl) {
          errors.push({
            path: '/video/url',
            code: 'YOUTUBE_URL_MISMATCH',
            message: `video.url phải khớp chính xác với videoId (${expectedUrl}).`,
          });
        }
      }
    }
  }

  // 8. Review rules consistency
  if (lesson.review.passScore > lesson.review.maxScore) {
    errors.push({
      path: '/review/passScore',
      code: 'INVALID_REVIEW_SCORE',
      message: 'review.passScore không được lớn hơn review.maxScore.',
    });
  }
  if (lesson.review.practicePass > lesson.review.practiceMax) {
    errors.push({
      path: '/review/practicePass',
      code: 'INVALID_PRACTICE_SCORE',
      message: 'review.practicePass không được lớn hơn review.practiceMax.',
    });
  }

  // 9. Optional catalog consistency check (if lesson ID exists in catalog)
  if (catalog) {
    if (lesson.courseId !== catalog.courseId) {
      errors.push({
        path: '/courseId',
        code: 'COURSE_ID_MISMATCH',
        message: `courseId "${lesson.courseId}" không khớp danh mục "${catalog.courseId}".`,
      });
    }
    const entry = catalog.lessons.find((item) => item.id === lesson.id);
    if (entry) {
      if (entry.module !== lesson.module) {
        errors.push({
          path: '/module',
          code: 'MODULE_MISMATCH',
          message: `Phần "${lesson.module}" không khớp danh mục ("${entry.module}").`,
        });
      }
      if (entry.order !== lesson.order) {
        errors.push({
          path: '/order',
          code: 'ORDER_MISMATCH',
          message: `Thứ tự bài ${lesson.order} không khớp danh mục (${entry.order}).`,
        });
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, data: null, errors };
  }

  return {
    valid: true,
    data: lesson,
    errors: [],
    summary: {
      sectionsCount: lesson.sections.length,
      sourcesCount: lesson.sources.length,
      referencesCount: lesson.references.length,
      diagramStepsCount: lesson.diagram ? lesson.diagram.steps.length : 0,
      casesCount: lesson.cases.length,
      quizCount: lesson.quiz.length,
      flashcardsCount: lesson.flashcards.length,
      verifiedSourceHashes,
    },
  };
}

export function validateCourseCatalog(rawInput: unknown): ValidationResult<CourseCatalog> {
  const errors: ValidationIssue[] = [];
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    return {
      valid: false,
      data: null,
      errors: [{ path: '$', code: 'INVALID_CATALOG', message: 'Danh mục khóa học không hợp lệ.' }],
    };
  }

  const cat = rawInput as Partial<CourseCatalog>;
  if (cat.schemaVersion !== '1.0.0') {
    errors.push({
      path: '/schemaVersion',
      code: 'CATALOG_SCHEMA_VERSION',
      message: `Catalog schemaVersion "${String(cat.schemaVersion)}" không được hỗ trợ.`,
    });
  }
  if (!cat.courseId || !cat.title || !Array.isArray(cat.lessons) || cat.lessons.length === 0) {
    errors.push({
      path: '/lessons',
      code: 'CATALOG_EMPTY',
      message: 'Danh mục thiếu courseId, title hoặc danh sách bài học.',
    });
  } else {
    const seenIds = new Set<string>();
    const seenOrders = new Set<number>();
    const validAvailability = new Set(['pilot_package', 'draft_source_only', 'planned']);

    cat.lessons.forEach((entry: CatalogLessonEntry, idx: number) => {
      if (seenIds.has(entry.id)) {
        errors.push({
          path: `/lessons[${idx}].id`,
          code: 'DUPLICATE_LESSON_ID',
          message: `Trùng mã bài học "${entry.id}" trong danh mục.`,
        });
      }
      seenIds.add(entry.id);
      if (seenOrders.has(entry.order)) {
        errors.push({
          path: `/lessons[${idx}].order`,
          code: 'DUPLICATE_ORDER',
          message: `Trùng thứ tự ${entry.order} trong danh mục.`,
        });
      }
      seenOrders.add(entry.order);
      if (!validAvailability.has(entry.availability)) {
        errors.push({
          path: `/lessons[${idx}].availability`,
          code: 'INVALID_AVAILABILITY',
          message: `Trạng thái availability "${String(entry.availability)}" không hợp lệ.`,
        });
      }
    });
  }

  if (errors.length > 0) {
    return { valid: false, data: null, errors };
  }

  return {
    valid: true,
    data: cat as CourseCatalog,
    errors: [],
  };
}
