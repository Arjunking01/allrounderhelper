import { beforeEach, describe, expect, it } from 'vitest';
import {
  canRunPdfSummary,
  computeSummaryPageRange,
  consumePdfSummaryQuota,
  DAILY_PDF_SUMMARY_LIMIT,
  extractPdfTextRange,
  MAX_SUMMARY_INPUT_CHARS,
  getDefaultSummaryScope,
  getRemainingPdfSummaries,
  readPdfSummaryQuota,
} from '@/features/document/logic/pdfSummaryEngine';

describe('pdfSummaryEngine', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to full PDF for small documents (<= 25 pages) and ±10 reading window for large PDFs (> 25 pages)', () => {
    expect(getDefaultSummaryScope(12)).toBe('full');
    expect(getDefaultSummaryScope(25)).toBe('full');
    expect(getDefaultSummaryScope(26)).toBe('window');
    expect(getDefaultSummaryScope(240)).toBe('window');
  });

  it('computes ±10 page window centered on current reading page and clamps safely at bounds', () => {
    // Middle of large textbook
    expect(computeSummaryPageRange('window', 50, 200)).toEqual({
      startPage: 40,
      endPage: 60,
      pageCount: 21,
      label: 'Pages 40–60',
    });

    // Near start of large textbook
    expect(computeSummaryPageRange('window', 3, 200)).toEqual({
      startPage: 1,
      endPage: 13,
      pageCount: 13,
      label: 'Pages 1–13',
    });

    // Near end of large textbook
    expect(computeSummaryPageRange('window', 196, 200)).toEqual({
      startPage: 186,
      endPage: 200,
      pageCount: 15,
      label: 'Pages 186–200',
    });

    // Single page scope
    expect(computeSummaryPageRange('current', 42, 200)).toEqual({
      startPage: 42,
      endPage: 42,
      pageCount: 1,
      label: 'Page 42',
    });
  });

  it('enforces 5 summaries per day and resets automatically on the next local day', () => {
    const day1 = new Date(2026, 11, 26, 10, 0, 0);
    const day2 = new Date(2026, 11, 27, 0, 1, 0);

    expect(DAILY_PDF_SUMMARY_LIMIT).toBe(5);
    expect(getRemainingPdfSummaries(day1)).toBe(5);
    expect(canRunPdfSummary(day1)).toBe(true);

    for (let i = 0; i < 5; i += 1) {
      consumePdfSummaryQuota(day1);
    }

    expect(readPdfSummaryQuota(day1).used).toBe(5);
    expect(getRemainingPdfSummaries(day1)).toBe(0);
    expect(canRunPdfSummary(day1)).toBe(false);

    // Next local day resets back to 5
    expect(getRemainingPdfSummaries(day2)).toBe(5);
    expect(canRunPdfSummary(day2)).toBe(true);
  });

  it('keeps every page of the window when the text exceeds the character budget', async () => {
    const pdfDoc = {
      getPage: async (p: number) => ({ getTextContent: async () => ({ items: [{ str: `page${p} `.repeat(500) }] }) }),
    } as unknown as Parameters<typeof extractPdfTextRange>[0];

    const out = await extractPdfTextRange(pdfDoc, 40, 60);

    expect(out.truncated).toBe(true);
    expect(out.text.length).toBeLessThanOrEqual(MAX_SUMMARY_INPUT_CHARS);
    for (let p = 40; p <= 60; p += 1) expect(out.text).toContain(`[Page ${p}]`);
  });
});

