import { describe, expect, it } from 'vitest';
import {
  clampPageNumber,
  clampZoom,
  consumePendingLaunchedPdf,
  getReadingThemeFilter,
  makePdfRecordId,
  setPendingLaunchedPdf,
} from '@/features/document/logic/pdfLibraryDb';

describe('pdfLibraryDb helpers', () => {
  it('clamps page numbers safely within document bounds', () => {
    expect(clampPageNumber(0, 10)).toBe(1);
    expect(clampPageNumber(-5, 10)).toBe(1);
    expect(clampPageNumber(15, 10)).toBe(10);
    expect(clampPageNumber(4.6, 10)).toBe(5);
    expect(clampPageNumber(Number.NaN, 10)).toBe(1);
  });

  it('clamps zoom levels between 0.5x and 3.5x', () => {
    expect(clampZoom(0.1)).toBe(0.5);
    expect(clampZoom(5.0)).toBe(3.5);
    expect(clampZoom(1.754)).toBe(1.75);
  });

  it('returns distinct CSS filters for Night, Sepia, Contrast, and Original themes', () => {
    expect(getReadingThemeFilter('original')).toBe('none');
    expect(getReadingThemeFilter('night')).toContain('invert(');
    expect(getReadingThemeFilter('sepia')).toContain('sepia(');
    expect(getReadingThemeFilter('contrast')).toContain('contrast(');
  });

  it('builds stable case-insensitive PDF record IDs', () => {
    expect(makePdfRecordId('Physics.PDF', 1024)).toBe(makePdfRecordId('physics.pdf', 1024));
  });

  it('hands off OS-launched PDF files exactly once', () => {
    const file = new File(['%PDF-1.4'], 'notes.pdf', { type: 'application/pdf' });
    setPendingLaunchedPdf(file);
    expect(consumePendingLaunchedPdf()).toBe(file);
    expect(consumePendingLaunchedPdf()).toBeNull();
  });
});
