// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  unlockPdfWithPassword, detectEncryption, permissionsAllowUnrestrictedCopy,
  UNLOCK_MESSAGES, MAX_UNLOCK_PAGES, MAX_PAGE_PIXELS, MAX_TOTAL_PIXELS, MAX_OUTPUT_BYTES, MAX_INPUT_BYTES,
  REQUIRED_PERMISSIONS, DEFAULT_UNLOCK_LIMITS, limitMessage, type PageRenderer, type PdfjsLike, type UnlockLimitKind,
} from '../src/features/document/logic/pdfUnlock';

const fx = (n: string) => new Uint8Array(readFileSync(new URL(`./fixtures/${n}`, import.meta.url)));
const PIXEL = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q==', 'base64'));
// Real pdf.js does the decrypting; only canvas rasterising is faked (no DOM in node).
const fakeRender: PageRenderer = async () => ({ bytes: PIXEL, mime: 'image/jpeg', width: 8, height: 8 });
const lib = pdfjs as unknown as PdfjsLike;
const run = (f: string, pw?: string, r: PageRenderer = fakeRender) => unlockPdfWithPassword(lib, fx(f), pw, r);
const runLimited = (f: string, pw: string | undefined, limits: Parameters<typeof unlockPdfWithPassword>[5], r: PageRenderer = fakeRender) =>
  unlockPdfWithPassword(lib, fx(f), pw, r, undefined, limits);

describe('detectEncryption', () => {
  it('classifies plain / encrypted / invalid', async () => {
    expect(await detectEncryption(fx('plain.pdf'))).toBe('plain');
    expect(await detectEncryption(fx('aes256.pdf'))).toBe('encrypted');
    expect(await detectEncryption(fx('owner_only.pdf'))).toBe('encrypted');
    expect(await detectEncryption(fx('corrupt.pdf'))).toBe('invalid');
  });
});

describe('unlockPdfWithPassword', () => {
  it('reports unprotected PDFs as not-encrypted and returns no file', async () => {
    const r = await run('plain.pdf');
    expect(r.status).toBe('not-encrypted');
    expect(r.bytes).toBeUndefined();
  });

  for (const f of ['aes256.pdf', 'aes128.pdf', 'rc4_128.pdf']) {
    it(`unlocks ${f} with the correct password into a usable, unencrypted 3-page PDF`, async () => {
      const r = await run(f, 'userpw');
      expect(r.status).toBe('unlocked');
      expect(r.pageCount).toBe(3);
      const reopened = await PDFDocument.load(r.bytes!); // would throw if still encrypted
      expect(reopened.getPageCount()).toBe(3);
      expect(await detectEncryption(r.bytes!)).toBe('plain');
    });
  }

  it('preserves page size', async () => {
    const r = await run('aes256.pdf', 'userpw');
    const src = await PDFDocument.load(fx('plain.pdf'));
    const out = await PDFDocument.load(r.bytes!);
    expect(out.getPage(0).getSize()).toEqual(src.getPage(0).getSize());
  });

  it('asks for a password when none is given, and rejects a wrong one — with no file', async () => {
    const none = await run('aes256.pdf');
    expect(none.status).toBe('password-required');
    const bad = await run('aes256.pdf', 'WRONG');
    expect(bad.status).toBe('wrong-password');
    expect(bad.bytes).toBeUndefined();
  });

  it('treats a corrupt file as invalid', async () => {
    expect((await run('corrupt.pdf', 'userpw')).status).toBe('invalid');
  });

  it('refuses owner-restricted documents even with the right open-password', async () => {
    expect((await run('restricted.pdf')).status).toBe('restricted');
    const r = await run('restricted_userpw.pdf', 'userpw');
    expect(r.status).toBe('restricted');
    expect(r.bytes).toBeUndefined();
  });

  it('handles an encrypted PDF with an empty user password and no restrictions', async () => {
    expect((await run('owner_only.pdf')).status).toBe('unlocked');
  });

  it('never echoes the password in any result or message', async () => {
    const secret = 'S3cr3t-pw-value';
    for (const f of ['aes256.pdf', 'plain.pdf', 'corrupt.pdf']) {
      expect(JSON.stringify(await run(f, secret))).not.toContain(secret);
    }
  });

  it('does not claim success when the renderer fails', async () => {
    const boom: PageRenderer = async () => { throw new Error('canvas lost'); };
    const r = await run('aes256.pdf', 'userpw', boom);
    expect(r.status).toBe('failed');
    expect(r.bytes).toBeUndefined();
  });

  it('does not detach the caller\'s input bytes', async () => {
    const input = fx('aes256.pdf');
    const len = input.byteLength;
    await unlockPdfWithPassword(lib, input, 'userpw', fakeRender);
    expect(input.byteLength).toBe(len);
  });

  it('has a distinct message for every status and a sane page cap', () => {
    expect(new Set(Object.values(UNLOCK_MESSAGES)).size).toBe(Object.keys(UNLOCK_MESSAGES).length);
    expect(MAX_UNLOCK_PAGES).toBeGreaterThan(0);
  });
});

describe('permissionsAllowUnrestrictedCopy', () => {
  it('null (no restrictions) is allowed; missing copy/print/modify/assemble is not', () => {
    expect(permissionsAllowUnrestrictedCopy(null)).toBe(true);
    expect(permissionsAllowUnrestrictedCopy([4, 8, 16, 1024])).toBe(true);
    expect(permissionsAllowUnrestrictedCopy([4, 8, 1024])).toBe(false);
    expect(permissionsAllowUnrestrictedCopy([])).toBe(false);
  });
});

describe('resource limits (Phase 3a hardening) — rejected up front, never a partial file', () => {
  const countingRender = () => {
    const calls = { n: 0 };
    const r: PageRenderer = async (...a) => { calls.n++; return fakeRender(...a); };
    return { calls, r };
  };
  const expectLimit = (r: Awaited<ReturnType<typeof run>>, kind: UnlockLimitKind, overrides: Partial<typeof DEFAULT_UNLOCK_LIMITS> = {}) => {
    expect(r.status).toBe('too-large');
    expect(r.limit).toBe(kind);
    expect(r.bytes).toBeUndefined();
    expect(r.message).toBe(limitMessage(kind, { ...DEFAULT_UNLOCK_LIMITS, ...overrides }));
  };

  it('rejects an input larger than the input limit before decrypting or rendering anything', async () => {
    const { calls, r } = countingRender();
    expectLimit(await runLimited('aes256.pdf', 'userpw', { maxInputBytes: 100 }, r), 'file-size', { maxInputBytes: 100 });
    expect(calls.n).toBe(0);
  });

  it('rejects more pages than the page cap before rendering', async () => {
    const { calls, r } = countingRender();
    expectLimit(await runLimited('aes256.pdf', 'userpw', { maxPages: 2 }, r), 'pages', { maxPages: 2 });
    expect(calls.n).toBe(0);
  });

  it('rejects when the total pixel budget cannot be met at a legible resolution', async () => {
    const { calls, r } = countingRender();
    expectLimit(await runLimited('aes256.pdf', 'userpw', { maxTotalPixels: 1000 }, r), 'total-pixels');
    expect(calls.n).toBe(0);
  });

  it('rejects an oversize page (real 20000x20000pt fixture) instead of rendering a blank or crashing canvas', async () => {
    const { calls, r } = countingRender();
    const res = await run('hugepage_aes256.pdf', 'userpw', r);
    expectLimit(res, 'page-size');
    expect(calls.n).toBe(0);
  });

  it('rejects mid-assembly when accumulated output would exceed the output budget, returning no file', async () => {
    expectLimit(await runLimited('aes256.pdf', 'userpw', { maxOutputBytes: 100 }, fakeRender), 'output-size', { maxOutputBytes: 100 });
  });

  it('lowers resolution (and reports it) rather than failing when the budget is only slightly short', async () => {
    const a4Area = 595.276 * 841.89;
    let seenScale = 0;
    const r: PageRenderer = async (p, s) => { seenScale = s; return fakeRender(p, s); };
    const res = await runLimited('aes256.pdf', 'userpw', { maxTotalPixels: a4Area * 3 * 2.25 }, r); // => scale 1.5
    expect(res.status).toBe('unlocked');
    expect(res.scaleUsed).toBeLessThan(2);
    expect(res.scaleUsed).toBeGreaterThanOrEqual(1);
    expect(seenScale).toBeCloseTo(res.scaleUsed!, 5);
    expect(res.pageCount).toBe(3);
  });

  it('processes a real 120-page AES-256 PDF sequentially and keeps the page count and page size', async () => {
    let live = 0, maxLive = 0;
    const r: PageRenderer = async (p, s) => { live++; maxLive = Math.max(maxLive, live); const out = await fakeRender(p, s); live--; return out; };
    const res = await run('large_120p_aes256.pdf', 'userpw', r);
    expect(res.status).toBe('unlocked');
    expect(res.pageCount).toBe(120);
    expect(maxLive).toBe(1); // never more than one page being rendered at a time
    const out = await PDFDocument.load(res.bytes!);
    expect(out.getPageCount()).toBe(120);
    expect(out.getPage(119).getSize().width).toBeCloseTo(595.276, 2);
  });

  it('exposes sane, ordered limits and a distinct message per limit', () => {
    expect(MAX_PAGE_PIXELS).toBeLessThanOrEqual(16_777_216); // iOS Safari canvas ceiling
    expect(MAX_OUTPUT_BYTES).toBeLessThan(MAX_INPUT_BYTES * 4);
    expect(MAX_TOTAL_PIXELS).toBeGreaterThan(MAX_PAGE_PIXELS);
    expect(MAX_UNLOCK_PAGES).toBeGreaterThan(0);
    const kinds: UnlockLimitKind[] = ['pages', 'file-size', 'page-size', 'total-pixels', 'output-size'];
    expect(new Set(kinds.map((k) => limitMessage(k))).size).toBe(kinds.length);
  });
});

describe('failure handling — a failure never yields a file and never throws', () => {
  it('reports failedStage "render" when a page cannot be drawn', async () => {
    const boom: PageRenderer = async () => { throw new Error('canvas lost'); };
    const r = await run('aes256.pdf', 'userpw', boom);
    expect(r.status).toBe('failed');
    expect(r.failedStage).toBe('render');
    expect(r.bytes).toBeUndefined();
  });

  it('reports failedStage "render" when the renderer returns undecodable image data', async () => {
    const junk: PageRenderer = async () => ({ bytes: new Uint8Array([1, 2, 3]), mime: 'image/jpeg', width: 8, height: 8 });
    const r = await run('aes256.pdf', 'userpw', junk);
    expect(r.status).toBe('failed');
    expect(r.failedStage).toBe('render');
  });

  it('reports failedStage "export" when the PDF cannot be saved', async () => {
    const spy = vi.spyOn(PDFDocument.prototype, 'save').mockRejectedValue(new Error('disk full'));
    try {
      const r = await run('aes256.pdf', 'userpw');
      expect(r.status).toBe('failed');
      expect(r.failedStage).toBe('export');
      expect(r.bytes).toBeUndefined();
    } finally {
      spy.mockRestore();
    }
  });

  it('converts an unexpected exception from pdf.js itself into a result instead of throwing', async () => {
    const exploding: PdfjsLike = { getDocument: () => { throw new Error('worker failed to start'); } };
    const r = await unlockPdfWithPassword(exploding, fx('aes256.pdf'), 'userpw', fakeRender);
    expect(r.status).toBe('failed');
    expect(JSON.stringify(r)).not.toContain('userpw');
  });

  it('does not accept the password through any path other than the single value supplied (no retries)', async () => {
    const seen: (string | undefined)[] = [];
    const spyLib: PdfjsLike = { getDocument: (src) => { seen.push(src.password); return lib.getDocument(src); } };
    const r = await unlockPdfWithPassword(spyLib, fx('aes256.pdf'), 'WRONG', fakeRender);
    expect(r.status).toBe('wrong-password');
    expect(seen).toEqual(['WRONG']); // exactly one attempt, exactly the supplied value
  });
});

describe('owner-restriction policy (negative control)', () => {
  it('requires print, modify, copy and assemble permissions — each one individually', () => {
    expect(Object.keys(REQUIRED_PERMISSIONS).sort()).toEqual(['ASSEMBLE', 'COPY', 'MODIFY_CONTENTS', 'PRINT']);
    const all = Object.values(REQUIRED_PERMISSIONS);
    for (const missing of all) {
      expect(permissionsAllowUnrestrictedCopy(all.filter((f) => f !== missing))).toBe(false);
    }
  });

  it('a restricted real PDF is refused with its own message and no bytes, even with the correct open-password', async () => {
    const r = await run('restricted_userpw.pdf', 'userpw');
    expect(r.status).toBe('restricted');
    expect(r.message).toBe(UNLOCK_MESSAGES.restricted);
    expect(r.bytes).toBeUndefined();
    expect(r.pageCount).toBeUndefined();
  });
});

describe('limit boundaries — one below, at and above (Phase 3a certification)', () => {
  const counting = () => {
    const calls = { n: 0 };
    const r: PageRenderer = async (...a) => { calls.n++; return fakeRender(...a); };
    return { calls, r };
  };
  const A4 = 595.276 * 841.89;

  it('page cap, real constant: exactly MAX_UNLOCK_PAGES pages unlock; one more is rejected before any rendering', async () => {
    expect(MAX_UNLOCK_PAGES).toBe(300);
    const at = counting();
    const ok = await run('pages300_aes256.pdf', 'userpw', at.r);
    expect(ok.status).toBe('unlocked');
    expect(ok.pageCount).toBe(300);
    expect(at.calls.n).toBe(300);
    expect((await PDFDocument.load(ok.bytes!)).getPageCount()).toBe(300);

    const above = counting();
    const bad = await run('pages301_aes256.pdf', 'userpw', above.r);
    expect(bad.status).toBe('too-large');
    expect(bad.limit).toBe('pages');
    expect(bad.bytes).toBeUndefined();
    expect(above.calls.n).toBe(0);
  });

  it('page cap, overridden: 2 pages-limit rejects a 3-page file, 3 and 4 accept it', async () => {
    expect((await runLimited('aes256.pdf', 'userpw', { maxPages: 2 })).limit).toBe('pages');
    expect((await runLimited('aes256.pdf', 'userpw', { maxPages: 3 })).status).toBe('unlocked');
    expect((await runLimited('aes256.pdf', 'userpw', { maxPages: 4 })).status).toBe('unlocked');
  });

  it('input size, real constant: MAX_INPUT_BYTES is 50 MiB; one byte over is refused before any parsing, at the limit is not refused for size', async () => {
    expect(MAX_INPUT_BYTES).toBe(50 * 1024 * 1024);
    const { calls, r } = countingRenderer();
    const over = await unlockPdfWithPassword(lib, new Uint8Array(MAX_INPUT_BYTES + 1), 'x', r);
    expect(over.status).toBe('too-large');
    expect(over.limit).toBe('file-size');
    const at = await unlockPdfWithPassword(lib, new Uint8Array(MAX_INPUT_BYTES), 'x', r);
    expect(at.status).toBe('invalid'); // zeros are not a PDF — but the size gate let it through
    expect(calls.n).toBe(0);
    function countingRenderer() { const c = { n: 0 }; return { calls: c, r: (async (...a: Parameters<PageRenderer>) => { c.n++; return fakeRender(...a); }) as PageRenderer }; }
  });

  it('input size, real file: size-1 rejects, size and size+1 accept', async () => {
    const size = fx('aes256.pdf').byteLength;
    expect((await runLimited('aes256.pdf', 'userpw', { maxInputBytes: size - 1 })).limit).toBe('file-size');
    expect((await runLimited('aes256.pdf', 'userpw', { maxInputBytes: size })).status).toBe('unlocked');
    expect((await runLimited('aes256.pdf', 'userpw', { maxInputBytes: size + 1 })).status).toBe('unlocked');
  });

  it('per-page pixels: at the page area it renders at scale 1; below it the file is refused with page-size and nothing is rendered', async () => {
    const at = counting();
    const ok = await runLimited('aes256.pdf', 'userpw', { maxPagePixels: A4 * 1.0001 }, at.r);
    expect(ok.status).toBe('unlocked');
    expect(ok.scaleUsed).toBeGreaterThanOrEqual(1);
    expect(ok.scaleUsed).toBeLessThan(1.001);
    const below = counting();
    const bad = await runLimited('aes256.pdf', 'userpw', { maxPagePixels: A4 * 0.9999 }, below.r);
    expect(bad.limit).toBe('page-size');
    expect(below.calls.n).toBe(0);
  });

  it('total pixels: just enough for scale 1 unlocks; slightly less is refused with total-pixels and nothing is rendered', async () => {
    const ok = await runLimited('aes256.pdf', 'userpw', { maxTotalPixels: A4 * 3 * 1.0001 });
    expect(ok.status).toBe('unlocked');
    const below = counting();
    const bad = await runLimited('aes256.pdf', 'userpw', { maxTotalPixels: A4 * 3 * 0.9999 }, below.r);
    expect(bad.limit).toBe('total-pixels');
    expect(below.calls.n).toBe(0);
  });

  it('output budget: a limit equal to the real output size accepts, one byte less refuses with no file', async () => {
    const big = await run('aes256.pdf', 'userpw');
    const S = big.bytes!.byteLength;
    expect((await runLimited('aes256.pdf', 'userpw', { maxOutputBytes: S })).status).toBe('unlocked');
    const bad = await runLimited('aes256.pdf', 'userpw', { maxOutputBytes: S - 1 });
    expect(bad.status).toBe('too-large');
    expect(bad.limit).toBe('output-size');
    expect(bad.bytes).toBeUndefined();
  });

  it('the shipped constants match the documented table', () => {
    expect([MAX_UNLOCK_PAGES, MAX_PAGE_PIXELS, MAX_TOTAL_PIXELS, MAX_OUTPUT_BYTES, MAX_INPUT_BYTES]).toEqual([
      300, 16_000_000, 160_000_000, 100 * 1024 * 1024, 50 * 1024 * 1024,
    ]);
  });
});

describe('cancellation — stops work, returns no file, releases the pdf.js document', () => {
  const trackedLib = () => {
    const state = { destroyed: 0 };
    const l: PdfjsLike = { getDocument: (src) => { const t = lib.getDocument(src); const d = t.destroy.bind(t); t.destroy = async () => { state.destroyed++; return d(); }; return t; } };
    return { state, l };
  };

  it('an already-aborted signal does no work at all', async () => {
    const c = new AbortController(); c.abort();
    let renders = 0;
    const r = await unlockPdfWithPassword(lib, fx('aes256.pdf'), 'userpw', async (...a) => { renders++; return fakeRender(...a); }, undefined, {}, c.signal);
    expect(r.status).toBe('cancelled');
    expect(r.bytes).toBeUndefined();
    expect(renders).toBe(0);
  });

  it('aborting mid-document stops at the next page, returns no bytes, and destroys the pdf.js task', async () => {
    const c = new AbortController();
    const { state, l } = trackedLib();
    let renders = 0;
    const r = await unlockPdfWithPassword(l, fx('large_120p_aes256.pdf'), 'userpw', async (...a) => { renders++; if (renders === 5) c.abort(); return fakeRender(...a); }, undefined, {}, c.signal);
    expect(r.status).toBe('cancelled');
    expect(r.bytes).toBeUndefined();
    expect(renders).toBe(5); // no page rendered after the abort
    expect(state.destroyed).toBe(1);
    expect(r.message).toBe(UNLOCK_MESSAGES.cancelled);
  });

  it('the pdf.js task is destroyed after success, wrong password and failure too (no leaked documents)', async () => {
    for (const [pw, rend] of [['userpw', fakeRender], ['WRONG', fakeRender], ['userpw', (async () => { throw new Error('x'); }) as PageRenderer]] as const) {
      const { state, l } = trackedLib();
      await unlockPdfWithPassword(l, fx('aes256.pdf'), pw, rend);
      expect(state.destroyed).toBe(1);
    }
  });
});
