/**
 * Known-password PDF unlock (Phase 3).
 *
 * SCOPE — read before changing:
 *  - Works ONLY when the user supplies the document's correct existing open-password.
 *    There is no guessing, retrying, dictionary or brute-force path, and none must be added.
 *  - The password is passed straight to pdf.js and is never stored, logged, put in an Error
 *    message, or returned in a result.
 *  - Owner-restricted documents (print/copy/modify/assemble forbidden) are NOT converted:
 *    holding the open-password does not grant the right to strip the owner's restrictions.
 *
 * WHY RASTERISING — measured, not assumed (see TEST_REPORT.md, Phase 3):
 *  - pdf.js can decrypt (given the password) but cannot write PDFs.
 *  - pdf-lib cannot decrypt. `PDFDocument.load(bytes, { ignoreEncryption: true })` does NOT
 *    throw, but copies still-encrypted streams: the result is a file that parses yet whose
 *    pages fail with "Unknown compression method in flate stream". Using it would produce a
 *    document that is *claimed* unlocked but is unusable, so it is deliberately not used.
 *  - Therefore the unlocked copy is rebuilt from pages rendered by pdf.js. Pages become
 *    images: layout is preserved, selectable text is not (the OCR tool can restore it).
 *
 * The renderer is injected so the logic is testable without a DOM; the browser renderer
 * (`renderPageWithCanvas`) is the only DOM-dependent piece.
 */
import { PDFDocument } from 'pdf-lib';

/** Minimal slice of the pdf.js API this module relies on (keeps tests/DI simple). */
export interface PdfjsPage {
  getViewport(opts: { scale: number }): { width: number; height: number };
  /** pdf.js releases per-page caches with this; optional so test doubles stay small. */
  cleanup?(): unknown;
}
export interface PdfjsDocument {
  numPages: number;
  getPage(n: number): Promise<PdfjsPage>;
  getPermissions(): Promise<number[] | null>;
}
export interface PdfjsLoadingTask {
  promise: Promise<PdfjsDocument>;
  destroy(): Promise<void> | void;
}
export interface PdfjsLike {
  getDocument(src: { data: Uint8Array; password?: string; verbosity?: number }): PdfjsLoadingTask;
}

export interface RenderedPage {
  bytes: Uint8Array;
  mime: 'image/jpeg' | 'image/png';
  /** Pixel size of the rendered image. */
  width: number;
  height: number;
}
export type PageRenderer = (page: PdfjsPage, scale: number) => Promise<RenderedPage>;

/** pdf.js PermissionFlag values we require before producing an unrestricted copy. */
export const REQUIRED_PERMISSIONS = {
  PRINT: 4,
  MODIFY_CONTENTS: 8,
  COPY: 16,
  ASSEMBLE: 1024,
} as const;

export const PDFJS_PASSWORD = { NEED_PASSWORD: 1, INCORRECT_PASSWORD: 2 } as const;

export const MAX_UNLOCK_PAGES = 300;
/**
 * Largest single rendered page, in pixels. 16 Mpx is deliberately the iOS Safari canvas area
 * ceiling (4096 x 4096): above it a canvas silently renders blank on iPhones/iPads, which would
 * yield a "successful" but empty document. Predictable rejection beats a blank page.
 */
export const MAX_PAGE_PIXELS = 16_000_000;
export const DEFAULT_RENDER_SCALE = 2;
/** Below 1 px per PDF point (72 dpi) text in the image copy stops being reliably legible. */
export const MIN_RENDER_SCALE = 1;
/** Largest input file accepted. The bytes are held at least twice (ours + pdf.js worker copy). */
export const MAX_INPUT_BYTES = 50 * 1024 * 1024;
/**
 * Total pixels rendered across the whole document. Pages are rendered one at a time and each
 * canvas is released, so this bounds WORK (CPU time / battery), not peak memory.
 */
export const MAX_TOTAL_PIXELS = 160_000_000; // >= 300 A4 pages at the 1.0 minimum scale (300 x ~0.50 Mpx)
/**
 * Accumulated size of the encoded page images held in memory while the PDF is assembled.
 * This is the budget that actually bounds peak memory (pdf-lib keeps every embedded image until
 * save(), and save() briefly needs a second copy), so it is the strictest of the limits.
 */
export const MAX_OUTPUT_BYTES = 100 * 1024 * 1024;

export interface UnlockLimits {
  maxInputBytes: number;
  maxPages: number;
  maxPagePixels: number;
  maxTotalPixels: number;
  maxOutputBytes: number;
  minScale: number;
}
export const DEFAULT_UNLOCK_LIMITS: UnlockLimits = {
  maxInputBytes: MAX_INPUT_BYTES,
  maxPages: MAX_UNLOCK_PAGES,
  maxPagePixels: MAX_PAGE_PIXELS,
  maxTotalPixels: MAX_TOTAL_PIXELS,
  maxOutputBytes: MAX_OUTPUT_BYTES,
  minScale: MIN_RENDER_SCALE,
};

/** Which limit stopped a 'too-large' result (for tests and for precise UI wording). */
export type UnlockLimitKind = 'pages' | 'file-size' | 'page-size' | 'total-pixels' | 'output-size';
/** Where a 'failed' result broke (never includes document content). */
export type UnlockFailureStage = 'render' | 'export' | 'verify';

export type UnlockStatus =
  | 'unlocked'
  | 'not-encrypted'
  | 'password-required'
  | 'wrong-password'
  | 'restricted'
  | 'invalid'
  | 'too-large'
  | 'cancelled'
  | 'failed';

export interface UnlockResult {
  status: UnlockStatus;
  /** Present only when status === 'unlocked'. */
  bytes?: Uint8Array;
  pageCount?: number;
  /** Render scale actually used (pixels per PDF point); lower than requested means resolution was reduced. */
  scaleUsed?: number;
  /** Present when status === 'too-large'. */
  limit?: UnlockLimitKind;
  /** Present when status === 'failed'. */
  failedStage?: UnlockFailureStage;
  /** Plain-language explanation, safe to show to the user. Never contains the password. */
  message: string;
}

/** Fixed, user-facing copy. Exported so UI and tests share one source. */
export const UNLOCK_MESSAGES: Record<UnlockStatus, string> = {
  unlocked:
    'Unlocked. Pages were re-created as images so the copy opens without a password; text in the copy is not selectable (use OCR Text Extraction if you need it).',
  'not-encrypted': 'This PDF is not password-protected, so there is nothing to unlock.',
  'password-required': 'This PDF needs its open-password. Enter it to continue.',
  'wrong-password': 'That password did not open this PDF. Check it and try again.',
  restricted:
    'This PDF opens, but its owner has restricted printing, copying or editing. This tool will not remove those restrictions.',
  invalid: 'Could not read this file as a PDF. It may be corrupted or not a PDF.',
  'too-large': 'This PDF is larger than can be unlocked safely in the browser.',
  cancelled: 'Cancelled. No file was produced and the original file was not changed.',
  failed: 'Something went wrong while unlocking this PDF. The original file was not changed.',
};

const mb = (n: number) => `${Math.round(n / (1024 * 1024))} MB`;
/** Specific, user-facing explanation per limit. Fixed strings plus numeric limits only. */
export function limitMessage(kind: UnlockLimitKind, l: UnlockLimits = DEFAULT_UNLOCK_LIMITS): string {
  switch (kind) {
    case 'pages': return `This PDF has more than ${l.maxPages} pages, which is more than can be unlocked safely in the browser. Split it into smaller parts first.`;
    case 'file-size': return `This file is larger than ${mb(l.maxInputBytes)}, which is more than can be unlocked safely in the browser.`;
    case 'page-size': return 'A page in this PDF is too large to render safely on this device, so nothing was converted.';
    case 'total-pixels': return 'This PDF has too much page content to unlock in one go in the browser. Split it into smaller parts first.';
    case 'output-size': return `The unlocked copy would be larger than ${mb(l.maxOutputBytes)}, which this browser tool cannot build safely. Split the PDF into smaller parts first.`;
  }
}

const FAILURE_MESSAGES: Record<UnlockFailureStage, string> = {
  render: 'A page could not be drawn, so no file was produced. The original file was not changed.',
  export: 'The unlocked copy could not be assembled, so no file was produced. The original file was not changed.',
  verify: 'The unlocked copy failed its safety check (it did not reopen correctly), so it was discarded. The original file was not changed.',
};

function result(status: UnlockStatus, extra: Partial<UnlockResult> = {}): UnlockResult {
  return { status, message: UNLOCK_MESSAGES[status], ...extra };
}
function tooLarge(limit: UnlockLimitKind, limits: UnlockLimits): UnlockResult {
  return result('too-large', { limit, message: limitMessage(limit, limits) });
}
function failed(failedStage: UnlockFailureStage): UnlockResult {
  return result('failed', { failedStage, message: FAILURE_MESSAGES[failedStage] });
}

/** True if the bytes look like a PDF that pdf-lib refuses to load because it is encrypted. */
export async function detectEncryption(bytes: Uint8Array): Promise<'plain' | 'encrypted' | 'invalid'> {
  try {
    await PDFDocument.load(bytes, { updateMetadata: false });
    return 'plain';
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    return /encrypted/i.test(msg) ? 'encrypted' : 'invalid';
  }
}

export function permissionsAllowUnrestrictedCopy(perms: number[] | null): boolean {
  // pdf.js returns null when the document has no restrictions at all.
  if (perms === null) return true;
  return Object.values(REQUIRED_PERMISSIONS).every((flag) => perms.includes(flag));
}

function passwordErrorCode(e: unknown): number | null {
  if (e && typeof e === 'object' && (e as { name?: string }).name === 'PasswordException') {
    const code = (e as { code?: number }).code;
    return typeof code === 'number' ? code : null;
  }
  return null;
}

/**
 * Try to produce a password-free, verified copy of `input` using ONE user-supplied password.
 * Pass an AbortSignal to cancel: work stops at the next page boundary, nothing is returned, and
 * the pdf.js document is destroyed. Never throws for expected failure modes; returns a status instead. Unexpected exceptions are
 * also converted into a 'failed' result, so callers always get a result object.
 *
 * Resource policy: every limit is checked BEFORE the expensive work where it can be known
 * (input size, page count, page geometry, total pixels) and DURING assembly where it cannot
 * (accumulated output size). Hitting a limit returns 'too-large' with no file; the function never
 * returns a partial document.
 */
export async function unlockPdfWithPassword(
  pdfjs: PdfjsLike,
  input: Uint8Array,
  password: string | undefined,
  renderPage: PageRenderer,
  scale: number = DEFAULT_RENDER_SCALE,
  limitOverrides: Partial<UnlockLimits> = {},
  signal?: AbortSignal,
): Promise<UnlockResult> {
  const limits: UnlockLimits = { ...DEFAULT_UNLOCK_LIMITS, ...limitOverrides };
  try {
    if (input.byteLength > limits.maxInputBytes) return tooLarge('file-size', limits);

    const enc = await detectEncryption(input);
    if (enc === 'invalid') return result('invalid');
    if (enc === 'plain') return result('not-encrypted');
    if (signal?.aborted) return result('cancelled');
    return await unlockEncrypted(pdfjs, input, password, renderPage, scale, limits, signal);
  } catch {
    return failed('export');
  }
}

async function unlockEncrypted(
  pdfjs: PdfjsLike,
  input: Uint8Array,
  password: string | undefined,
  renderPage: PageRenderer,
  scale: number,
  limits: UnlockLimits,
  signal?: AbortSignal,
): Promise<UnlockResult> {
  // Copy: pdf.js transfers the buffer to its worker, which would detach the caller's bytes.
  const task = pdfjs.getDocument({ data: input.slice(), password: password || undefined, verbosity: 0 });
  try {
    let doc: PdfjsDocument;
    try {
      doc = await task.promise;
    } catch (e) {
      const code = passwordErrorCode(e);
      if (code === PDFJS_PASSWORD.NEED_PASSWORD) return result('password-required');
      if (code === PDFJS_PASSWORD.INCORRECT_PASSWORD) return result('wrong-password');
      // Includes unsupported/legacy encryption pdf.js cannot parse: surface as unreadable, never as "unlocked".
      return result('invalid');
    }

    if (signal?.aborted) return result('cancelled');
    if (doc.numPages > limits.maxPages) return tooLarge('pages', limits);
    if (!permissionsAllowUnrestrictedCopy(await doc.getPermissions())) return result('restricted');

    // Pass 1 (cheap, no rendering): measure every page so limits are enforced up front.
    const sizes: { w: number; h: number }[] = [];
    let totalArea = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      if (signal?.aborted) return result('cancelled');
      const page = await doc.getPage(n);
      const v = page.getViewport({ scale: 1 }); // PDF points
      page.cleanup?.();
      if (!Number.isFinite(v.width) || !Number.isFinite(v.height) || v.width < 1 || v.height < 1) return result('invalid');
      sizes.push({ w: v.width, h: v.height });
      totalArea += v.width * v.height;
    }

    // One uniform scale for the whole document keeps output consistent and predictable.
    let s = scale;
    s = Math.min(s, Math.sqrt(limits.maxTotalPixels / totalArea));
    for (const { w, h } of sizes) s = Math.min(s, Math.sqrt(limits.maxPagePixels / (w * h)));
    if (!(s >= limits.minScale)) {
      // Rendering at this size would force a resolution too low to be a faithful copy.
      const worstPage = sizes.some(({ w, h }) => w * h * limits.minScale ** 2 > limits.maxPagePixels);
      return tooLarge(worstPage ? 'page-size' : 'total-pixels', limits);
    }

    // Pass 2: sequential render + embed. Only one page canvas is alive at a time.
    const out = await PDFDocument.create();
    let outputBytes = 0;
    for (let n = 1; n <= doc.numPages; n++) {
      if (signal?.aborted) return result('cancelled'); // stops between pages; the in-flight page finishes, then everything is released
      let embedded;
      const { w, h } = sizes[n - 1];
      try {
        const page = await doc.getPage(n);
        const img = await renderPage(page, s);
        page.cleanup?.();
        outputBytes += img.bytes.byteLength;
        if (outputBytes > limits.maxOutputBytes) return tooLarge('output-size', limits);
        embedded = img.mime === 'image/png' ? await out.embedPng(img.bytes) : await out.embedJpg(img.bytes);
      } catch {
        return failed('render');
      }
      out.addPage([w, h]).drawImage(embedded, { x: 0, y: 0, width: w, height: h });
    }

    if (signal?.aborted) return result('cancelled');
    let bytes: Uint8Array;
    try {
      bytes = await out.save();
    } catch {
      return failed('export');
    }
    if (bytes.byteLength > limits.maxOutputBytes) return tooLarge('output-size', limits);

    // Verify before claiming success: must parse WITHOUT encryption handling and keep the page count.
    try {
      const check = await PDFDocument.load(bytes);
      if (check.getPageCount() !== doc.numPages) return failed('verify');
      if ((await detectEncryption(bytes)) !== 'plain') return failed('verify');
    } catch {
      return failed('verify');
    }

    return result('unlocked', { bytes, pageCount: doc.numPages, scaleUsed: s });
  } catch {
    return failed('export');
  } finally {
    try { await task.destroy(); } catch { /* best-effort cleanup */ }
  }
}

/** Browser renderer: pdf.js page → canvas → JPEG bytes. The only DOM-dependent function here. */
export const renderPageWithCanvas: PageRenderer = async (page, scale) => {
  const p = page as unknown as {
    getViewport(o: { scale: number }): { width: number; height: number };
    render(o: { canvasContext: CanvasRenderingContext2D; viewport: unknown; canvas: HTMLCanvasElement }): { promise: Promise<void> };
  };
  const viewport = p.getViewport({ scale });
  const canvas = document.createElement('canvas');
  try {
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available');
    ctx.fillStyle = '#ffffff'; // JPEG has no alpha: avoid black backgrounds
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await p.render({ canvasContext: ctx, viewport, canvas }).promise;
    const blob: Blob = await new Promise((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Encoding failed'))), 'image/jpeg', 0.92),
    );
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return { bytes, mime: 'image/jpeg' as const, width: canvas.width, height: canvas.height };
  } finally {
    canvas.width = 0; canvas.height = 0; // release canvas memory early, on success AND failure
  }
};
