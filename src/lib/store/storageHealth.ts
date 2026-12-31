export interface StorageKeyUsage {
  key: string;
  bytes: number;
}

export interface StorageHealthReport {
  available: boolean;
  usedBytes: number;
  quotaBytes: number;
  percentUsed: number;
  status: 'ok' | 'warning' | 'critical';
  keyCount: number;
  largestKeys: StorageKeyUsage[];
}

/** Conservative cross-browser localStorage quota floor (~5 MiB in UTF-16 bytes). */
export const ESTIMATED_LOCAL_STORAGE_QUOTA_BYTES = 5 * 1024 * 1024;

/**
 * Measures on-device localStorage utilization across ALLROUNDER HELPER (`ar-*`)
 * and general keys so UI/settings screens can warn before hitting the ~5 MB
 * browser storage ceiling. Safe in SSR and private-browsing modes.
 */
export function getStorageHealth(
  quotaBytes: number = ESTIMATED_LOCAL_STORAGE_QUOTA_BYTES
): StorageHealthReport {
  if (typeof window === 'undefined') {
    return {
      available: false,
      usedBytes: 0,
      quotaBytes,
      percentUsed: 0,
      status: 'ok',
      keyCount: 0,
      largestKeys: [],
    };
  }

  try {
    const entries: StorageKeyUsage[] = [];
    let totalBytes = 0;

    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      const value = window.localStorage.getItem(key) ?? '';
      // UTF-16 code units occupy 2 bytes each in browser storage quotas
      const bytes = (key.length + value.length) * 2;
      totalBytes += bytes;
      entries.push({ key, bytes });
    }

    entries.sort((a, b) => b.bytes - a.bytes);
    const percentUsed = quotaBytes > 0 ? Math.min(100, Math.round((totalBytes / quotaBytes) * 1000) / 10) : 0;
    const status: StorageHealthReport['status'] =
      percentUsed >= 85 ? 'critical' : percentUsed >= 65 ? 'warning' : 'ok';

    return {
      available: true,
      usedBytes: totalBytes,
      quotaBytes,
      percentUsed,
      status,
      keyCount: entries.length,
      largestKeys: entries.slice(0, 5),
    };
  } catch {
    return {
      available: false,
      usedBytes: 0,
      quotaBytes,
      percentUsed: 0,
      status: 'ok',
      keyCount: 0,
      largestKeys: [],
    };
  }
}
