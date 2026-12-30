/**
 * Component tests for UnlockPdfPage (UI behaviour only).
 *
 * The unlock ENGINE is mocked here on purpose: decryption, limits and the owner-restriction policy are
 * covered with real encrypted fixtures in tests/pdfUnlock.test.ts. These tests prove the page's own
 * state handling: recovery from exceptions, no double submission, password clearing, cancel, history
 * isolation and pre-processing disclosure. jsdom has no canvas/layout, so none of that is asserted here.
 *
 * STATUS: written 2026-11-08 in an offline sandbox where Vitest/RTL/jsdom could not be installed, so this
 * file has NOT been executed under real Vitest. The same behaviours were verified by driving the real page
 * in headless Chromium (see TEST_REPORT.md, checks U1-U44). Run `npm test` and fix any harness-level
 * mismatch before trusting it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { UnlockResult } from '../src/features/document/logic/pdfUnlock';

const unlockMock = vi.fn();
const addEntryMock = vi.fn();

vi.mock('../src/components/DocumentToolLayout', () => ({
  DocumentToolLayout: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));
vi.mock('../src/features/document/logic/pdfjsSetup', () => ({ getPdfjs: () => ({}) }));
vi.mock('../src/hooks/useToolHistory', async () => {
  const actual = await vi.importActual<typeof import('../src/hooks/useToolHistory')>('../src/hooks/useToolHistory');
  return { ...actual, useToolHistory: () => ({ addEntry: addEntryMock }) };
});
vi.mock('../src/features/document/logic/pdfUnlock', async () => {
  const actual = await vi.importActual<typeof import('../src/features/document/logic/pdfUnlock')>('../src/features/document/logic/pdfUnlock');
  return { ...actual, unlockPdfWithPassword: (...a: unknown[]) => unlockMock(...a) };
});

import UnlockPdfPage from '../src/features/document/pages/UnlockPdfPage';
import { UNLOCK_MESSAGES } from '../src/features/document/logic/pdfUnlock';

const res = (status: UnlockResult['status'], extra: Partial<UnlockResult> = {}): UnlockResult => ({ status, message: UNLOCK_MESSAGES[status], ...extra });
const pdf = (name = 'doc.pdf') => new File([new Uint8Array([37, 80, 68, 70])], name, { type: 'application/pdf' });
const fileInput = (c: HTMLElement) => c.querySelector('input[type=file]') as HTMLInputElement;

beforeEach(() => {
  unlockMock.mockReset();
  addEntryMock.mockReset();
});

describe('UnlockPdfPage', () => {
  it('tells the user what the copy will and will not be BEFORE any processing', () => {
    render(<UnlockPdfPage />);
    expect(screen.getByText(/not selectable or searchable/i)).toBeInTheDocument();
    expect(screen.getByText(/restricted printing, copying or editing are not converted/i)).toBeInTheDocument();
    expect(unlockMock).not.toHaveBeenCalled();
  });

  it('recovers into a usable error state when the unlock call throws unexpectedly (never stuck on "processing")', async () => {
    unlockMock.mockRejectedValue(new Error('pdf.js failed to start'));
    const { container } = render(<UnlockPdfPage />);
    await userEvent.upload(fileInput(container), pdf());
    expect(await screen.findByRole('button', { name: 'Try another file' })).toBeInTheDocument();
    expect(screen.queryByText(/Unlocking/)).not.toBeInTheDocument();
  });

  it('asks for a password, submits it exactly once per manual attempt, and clears it after a wrong password', async () => {
    unlockMock.mockResolvedValueOnce(res('password-required')).mockResolvedValueOnce(res('wrong-password'));
    const { container } = render(<UnlockPdfPage />);
    await userEvent.upload(fileInput(container), pdf());
    const box = await screen.findByLabelText('PDF open-password');
    await userEvent.type(box, 'hunter2');
    await userEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(UNLOCK_MESSAGES['wrong-password']));
    expect(unlockMock).toHaveBeenCalledTimes(2); // initial probe + ONE manual attempt: no automatic retries
    expect(unlockMock.mock.calls[1][2]).toBe('hunter2');
    expect(screen.getByLabelText('PDF open-password')).toHaveValue('');
    expect(screen.getByLabelText('PDF open-password')).toHaveAttribute('type', 'password');
  });

  it('show/hide toggle flips the input type and exposes aria-pressed', async () => {
    unlockMock.mockResolvedValue(res('password-required'));
    const { container } = render(<UnlockPdfPage />);
    await userEvent.upload(fileInput(container), pdf());
    const box = await screen.findByLabelText('PDF open-password');
    await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(box).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('navigating away mid-unlock (unmount while the call is still pending) neither throws nor warns about a state update on an unmounted component', async () => {
    let finish!: (r: UnlockResult) => void;
    unlockMock.mockReturnValueOnce(new Promise<UnlockResult>((r) => { finish = r; }));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container, unmount } = render(<UnlockPdfPage />);
    await userEvent.upload(fileInput(container), pdf());
    expect(unlockMock).toHaveBeenCalledTimes(1); // the initial probe is in flight, unresolved

    unmount(); // simulates navigating to another route mid-unlock
    finish(res('password-required')); // the stale call resolves after the component is gone

    await Promise.resolve(); // let the resolved promise's .then() actually run
    expect(consoleError).not.toHaveBeenCalledWith(expect.stringContaining('state update on an unmounted component'));
    consoleError.mockRestore();
  });

  it('ignores repeated submits while an unlock is running', async () => {
    let finish!: (r: UnlockResult) => void;
    unlockMock.mockResolvedValueOnce(res('password-required')).mockReturnValueOnce(new Promise<UnlockResult>((r) => { finish = r; }));
    const { container } = render(<UnlockPdfPage />);
    await userEvent.upload(fileInput(container), pdf());
    await userEvent.type(await screen.findByLabelText('PDF open-password'), 'pw');
    const form = container.querySelector('form')!;
    fireEvent.submit(form); fireEvent.submit(form); fireEvent.submit(form);
    expect(unlockMock).toHaveBeenCalledTimes(2);
    expect(fileInput(container)).toBeNull(); // no dropzone while processing -> the file cannot be replaced
    finish(res('wrong-password'));
    await screen.findByLabelText('PDF open-password');
  });

  it('Cancel stops processing and returns to a clean idle page', async () => {
    unlockMock.mockResolvedValueOnce(res('password-required')).mockImplementationOnce(
      (_l, _b, _p, _r, _s, _lim, signal: AbortSignal) => new Promise<UnlockResult>((resolve) => signal.addEventListener('abort', () => resolve(res('cancelled')))),
    );
    const { container } = render(<UnlockPdfPage />);
    await userEvent.upload(fileInput(container), pdf());
    await userEvent.type(await screen.findByLabelText('PDF open-password'), 'pw');
    await userEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(fileInput(container)).not.toBeNull());
    expect(screen.queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();
  });

  it('a failing history write does not discard a finished unlock', async () => {
    addEntryMock.mockImplementation(() => { throw new Error('quota'); });
    unlockMock.mockResolvedValue(res('unlocked', { bytes: new Uint8Array([1, 2, 3]), pageCount: 3, scaleUsed: 2 }));
    const { container } = render(<UnlockPdfPage />);
    await userEvent.upload(fileInput(container), pdf('statement.pdf'));
    expect(await screen.findByRole('button', { name: 'Download' })).toBeInTheDocument();
    expect(screen.getByText('statement-unlocked.pdf')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/3 pages/);
  });

  it('says so when resolution had to be reduced', async () => {
    unlockMock.mockResolvedValue(res('unlocked', { bytes: new Uint8Array([1]), pageCount: 120, scaleUsed: 1.5 }));
    const { container } = render(<UnlockPdfPage />);
    await userEvent.upload(fileInput(container), pdf());
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/Resolution was reduced/));
  });

  it('rejects non-PDF files and over-limit files without calling the engine', async () => {
    const { container } = render(<UnlockPdfPage />);
    await userEvent.upload(fileInput(container), new File(['x'], 'notes.txt', { type: 'text/plain' }), { applyAccept: false });
    expect(await screen.findByText(/choose a PDF/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try another file' }));
    const big = pdf('big.pdf');
    Object.defineProperty(big, 'size', { value: 50 * 1024 * 1024 + 1 });
    await userEvent.upload(fileInput(container), big);
    expect(await screen.findByText(/larger than 50 MB/)).toBeInTheDocument();
    expect(unlockMock).not.toHaveBeenCalled();
  });

  it('refuses to present a download for a restricted document', async () => {
    unlockMock.mockResolvedValue(res('restricted'));
    const { container } = render(<UnlockPdfPage />);
    await userEvent.upload(fileInput(container), pdf());
    expect(await screen.findByText(/will not remove those restrictions/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();
  });
});
