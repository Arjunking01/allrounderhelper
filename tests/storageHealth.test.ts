import { beforeEach, describe, expect, it } from 'vitest';
import { getStorageHealth } from '../src/lib/store/storageHealth';

describe('getStorageHealth', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('reports zero usage and ok status on an empty store', () => {
    const report = getStorageHealth(1024);
    expect(report.available).toBe(true);
    expect(report.usedBytes).toBe(0);
    expect(report.percentUsed).toBe(0);
    expect(report.status).toBe('ok');
    expect(report.keyCount).toBe(0);
  });

  it('flags warning and critical thresholds accurately and sorts largestKeys descending', () => {
    window.localStorage.setItem('ar-small', 'ok');
    window.localStorage.setItem('ar-big', 'x'.repeat(400));

    const warningReport = getStorageHealth(1200);
    expect(warningReport.status).toBe('warning');
    expect(warningReport.largestKeys[0].key).toBe('ar-big');

    const criticalReport = getStorageHealth(900);
    expect(criticalReport.status).toBe('critical');
    expect(criticalReport.percentUsed).toBeGreaterThanOrEqual(85);
  });
});
