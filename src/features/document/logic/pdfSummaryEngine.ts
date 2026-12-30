/**
 * Adobe Acrobat-style AI PDF Summary Engine with Smart Reading Window & 5/day Quota.
 *
 * - Small PDFs (<= 25 pages): defaults to summarizing the full document.
 * - Large PDFs (> 25 pages): automatically defaults to a ±10 page window centered
 *   around the user's current reading page (`[currentPage - 10, currentPage + 10]`)
 *   so 100–500 page textbooks summarize fast, accurately, and within token budgets.
 * - Enforces a per-browser daily quota of 5 PDF summaries/day (resets at local midnight),
 *   consuming a credit ONLY when an AI summary actually succeeds.
 */

import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { ProviderMessage } from '@/features/ai/logic/aiTypes';
import { localStorageService } from '@/services/localStorageService';

export const DAILY_PDF_SUMMARY_LIMIT = 5;
export const LARGE_PDF_PAGE_THRESHOLD = 25;
export const READING_WINDOW_RADIUS = 10;
export const MAX_SUMMARY_INPUT_CHARS = 28_000;

const QUOTA_STORAGE_KEY = 'ar-pdf-summary-daily-quota-v1';

export type PdfSummaryScope = 'full' | 'window' | 'current' | 'first20';

export interface SummaryPageRange {
  startPage: number;
  endPage: number;
  pageCount: number;
  label: string;
}

export interface PdfSummaryQuotaRecord {
  date: string; // YYYY-MM-DD (local)
  used: number;
}

export interface ExtractedRangeText {
  text: string;
  startPage: number;
  endPage: number;
  pagesWithText: number;
  truncated: boolean;
}

export function getLocalDateKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function msUntilNextLocalMidnight(now: Date = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
  return Math.max(1000, next.getTime() - now.getTime());
}

export function readPdfSummaryQuota(now: Date = new Date()): PdfSummaryQuotaRecord {
  const today = getLocalDateKey(now);
  const stored = localStorageService.get<PdfSummaryQuotaRecord>(QUOTA_STORAGE_KEY, {
    date: today,
    used: 0,
  });
  if (!stored || stored.date !== today || typeof stored.used !== 'number' || stored.used < 0) {
    return { date: today, used: 0 };
  }
  return stored;
}

export function getRemainingPdfSummaries(now: Date = new Date()): number {
  const record = readPdfSummaryQuota(now);
  return Math.max(0, DAILY_PDF_SUMMARY_LIMIT - record.used);
}

export function canRunPdfSummary(now: Date = new Date()): boolean {
  return getRemainingPdfSummaries(now) > 0;
}

export function consumePdfSummaryQuota(now: Date = new Date()): PdfSummaryQuotaRecord {
  const current = readPdfSummaryQuota(now);
  const next: PdfSummaryQuotaRecord = {
    date: current.date,
    used: Math.min(DAILY_PDF_SUMMARY_LIMIT, current.used + 1),
  };
  localStorageService.set(QUOTA_STORAGE_KEY, next);
  return next;
}

export function getDefaultSummaryScope(totalPages: number): PdfSummaryScope {
  return totalPages > LARGE_PDF_PAGE_THRESHOLD ? 'window' : 'full';
}

/**
 * Computes the exact 1-indexed `[startPage, endPage]` range for a given scope.
 * For large PDFs, `'window'` selects 10 pages before and 10 pages after `currentPage`
 * (clamped safely to `[1, totalPages]`).
 */
export function computeSummaryPageRange(
  scope: PdfSummaryScope,
  currentPage: number,
  totalPages: number
): SummaryPageRange {
  const safeTotal = Math.max(1, Math.floor(totalPages));
  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage)), safeTotal);

  let startPage = 1;
  let endPage = safeTotal;

  if (scope === 'current') {
    startPage = safeCurrent;
    endPage = safeCurrent;
  } else if (scope === 'window') {
    startPage = Math.max(1, safeCurrent - READING_WINDOW_RADIUS);
    endPage = Math.min(safeTotal, safeCurrent + READING_WINDOW_RADIUS);
  } else if (scope === 'first20') {
    startPage = 1;
    endPage = Math.min(safeTotal, 20);
  } else {
    // 'full' — capped at LARGE_PDF_PAGE_THRESHOLD if called defensively on huge docs
    startPage = 1;
    endPage = Math.min(safeTotal, LARGE_PDF_PAGE_THRESHOLD);
  }

  const pageCount = endPage - startPage + 1;
  const label = startPage === endPage ? `Page ${startPage}` : `Pages ${startPage}–${endPage}`;
  return { startPage, endPage, pageCount, label };
}

/**
 * Extracts text from `[startPage, endPage]` with explicit `[Page N]` markers so the AI
 * can cite exact page numbers in its summary, stopping cleanly at `maxChars`.
 */
export async function extractPdfTextRange(
  pdfDoc: PDFDocumentProxy,
  startPage: number,
  endPage: number,
  maxChars: number = MAX_SUMMARY_INPUT_CHARS
): Promise<ExtractedRangeText> {
  const sections: string[] = [];

  for (let p = startPage; p <= endPage; p += 1) {
    const page = await pdfDoc.getPage(p);
    const content = await page.getTextContent();
    const rawPageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (rawPageText) sections.push(`[Page ${p}]\n${rawPageText}\n\n`);
  }

  // Fair share per page: short pages keep everything and donate their unused budget. Filling
  // front-to-back instead would drop the current page and everything after it in a ±10 window.
  const budgets = Array.from<number>({ length: sections.length }).fill(0);
  let remaining = maxChars;
  sections
    .map((section, index) => ({ index, length: section.length }))
    .sort((a, b) => a.length - b.length)
    .forEach(({ index, length }, position) => {
      budgets[index] = Math.min(length, Math.floor(remaining / (sections.length - position)));
      remaining -= budgets[index];
    });

  let truncated = false;
  const chunks = sections.map((section, index) => {
    if (section.length <= budgets[index]) return section;
    truncated = true;
    return `${section.slice(0, Math.max(0, budgets[index] - 3))}…\n\n`;
  });

  return {
    text: chunks.join('').trim(),
    startPage,
    endPage,
    pagesWithText: sections.length,
    truncated,
  };
}

export function buildPdfSummaryMessages(
  fileName: string,
  extracted: ExtractedRangeText,
  totalPages: number
): ProviderMessage[] {
  const rangeDesc =
    extracted.startPage === extracted.endPage
      ? `Page ${extracted.startPage} of ${totalPages}`
      : `Pages ${extracted.startPage}–${extracted.endPage} of ${totalPages}`;

  const truncationNote = extracted.truncated
    ? ' (Note: text was trimmed to fit the summary window.)'
    : '';

  return [
    {
      role: 'system',
      content:
        'You are an expert academic and technical PDF summarizer inside an Adobe Acrobat-style reader. ' +
        'Produce a crisp, structured, scannable Markdown summary grounded strictly in the provided PDF text. ' +
        'Always cite page numbers inline like (p. 14) whenever referencing a specific concept, definition, or figure. ' +
        'DOUBLE-CHECK BEFORE FINALIZING: silently verify every formula, number, definition, and page citation against the ' +
        'provided PDF excerpt, fix any mismatch, never invent facts not present in the excerpt, and explicitly note if any ' +
        'pages appear scanned or missing text.',
    },
    {
      role: 'user',
      content:
        `Summarize "${fileName}" (${rangeDesc})${truncationNote}.\n\n` +
        `Structure your response with these exact Markdown headings:\n` +
        `### Overview\n2–3 concise sentences capturing the core purpose and flow of this section.\n\n` +
        `### Key Takeaways\n5–7 crisp bullet points with inline page citations like (p. 12).\n\n` +
        `### Key Terms & Formulas\nShort list of important definitions, laws, or formulas mentioned (omit this section if none appear).\n\n` +
        `### Quick Self-Check\n3 short revision questions based strictly on these pages.\n\n` +
        `--- PDF EXCERPT ---\n${extracted.text}`,
    },
  ];
}
