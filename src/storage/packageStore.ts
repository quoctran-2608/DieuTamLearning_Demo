import type { LessonPackage } from '../content/types';
import { validateLessonPackage } from '../content/validator';

export const IMPORTED_PACKAGES_STORAGE_KEY = 'dtlearning:v1:imported_packages';

export interface PersistedPackagesLoadResult {
  packages: LessonPackage[];
  quarantinedCount: number;
  quarantinedErrors: string[];
  storageAvailable: boolean;
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return null;
    }
    const s = globalThis.localStorage;
    void s.length;
    return s;
  } catch {
    return null;
  }
}

/**
 * Loads and re-validates persisted user-imported lesson packages on boot.
 * Invalid entries are quarantined and never overwrite seeded packages.
 */
export function loadPersistedImportedPackages(): PersistedPackagesLoadResult {
  const storage = getSafeStorage();
  if (!storage) {
    return {
      packages: [],
      quarantinedCount: 0,
      quarantinedErrors: [],
      storageAvailable: false,
    };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(IMPORTED_PACKAGES_STORAGE_KEY);
  } catch {
    return {
      packages: [],
      quarantinedCount: 0,
      quarantinedErrors: [],
      storageAvailable: false,
    };
  }

  if (!raw) {
    return {
      packages: [],
      quarantinedCount: 0,
      quarantinedErrors: [],
      storageAvailable: true,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      packages: [],
      quarantinedCount: 1,
      quarantinedErrors: ['Kho gói bài học nhập thêm bị lỗi cú pháp JSON.'],
      storageAvailable: true,
    };
  }

  if (!Array.isArray(parsed)) {
    return {
      packages: [],
      quarantinedCount: 1,
      quarantinedErrors: ['Kho gói bài học nhập thêm không phải mảng hợp lệ.'],
      storageAvailable: true,
    };
  }

  const validPackages: LessonPackage[] = [];
  const quarantinedErrors: string[] = [];
  let quarantinedCount = 0;

  for (let i = 0; i < parsed.length; i++) {
    const validation = validateLessonPackage(parsed[i]);
    if (validation.valid && validation.data) {
      validPackages.push(validation.data);
    } else {
      quarantinedCount += 1;
      quarantinedErrors.push(
        `Gói nhập thêm #${i + 1} không hợp lệ: ${validation.errors[0]?.message ?? 'Lỗi kiểm định'}`
      );
    }
  }

  return {
    packages: validPackages,
    quarantinedCount,
    quarantinedErrors,
    storageAvailable: true,
  };
}

export function savePersistedImportedPackages(packages: LessonPackage[]): {
  saved: boolean;
  errorMessage: string | null;
} {
  const storage = getSafeStorage();
  if (!storage) {
    return {
      saved: false,
      errorMessage:
        'Không thể lưu gói bài học vào localStorage. Gói hiện chỉ dùng tạm trong phiên này.',
    };
  }

  try {
    storage.setItem(IMPORTED_PACKAGES_STORAGE_KEY, JSON.stringify(packages));
    return { saved: true, errorMessage: null };
  } catch {
    return {
      saved: false,
      errorMessage:
        'Không thể lưu gói bài học vào localStorage (bị chặn hoặc đầy dung lượng). Gói hiện chỉ có hiệu lực trong phiên tạm.',
    };
  }
}
