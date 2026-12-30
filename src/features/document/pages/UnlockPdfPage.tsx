import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { DocumentToolLayout } from '@/components/DocumentToolLayout';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { FileDropzone } from '@/components/document/FileDropzone';
import { ProcessingIndicator } from '@/components/document/ProcessingIndicator';
import { DownloadCard } from '@/components/document/DownloadCard';
import { getDocumentToolBySlug } from '@/data/documentToolsRegistry';
import { useToolHistory, formatBytes } from '@/hooks/useToolHistory';
import { downloadBlob, stripExtension } from '../logic/fileUtils';
import { getPdfjs } from '../logic/pdfjsSetup';
import { DEFAULT_RENDER_SCALE, MAX_INPUT_BYTES, UNLOCK_MESSAGES, limitMessage, renderPageWithCanvas, unlockPdfWithPassword, type PdfjsLike, type UnlockResult } from '../logic/pdfUnlock';

const tool = getDocumentToolBySlug('unlock-pdf')!;

const article = {
  intro: 'Unlock PDF removes the password from a PDF you already have the password for. Enter the document\u2019s existing open-password and get a copy that opens without one. Everything runs in your browser; the file and the password never leave your device.',
  whyItMatters: 'Password-protected PDFs can\u2019t be merged, split or edited by most tools. If the document is yours, or you\u2019re authorised to open it, an unprotected working copy makes those tasks possible.',
  howItWorks: [
    'Select the protected PDF.',
    'Enter its existing open-password. The password is used once to open the file and is not saved or logged.',
    'The tool re-creates each page as an image in a new PDF and checks the result opens without a password before offering the download.',
  ],
  examples: [
    { title: 'Merging a protected statement', body: 'Unlock a bank statement you own, then combine it with other documents using Merge PDF.' },
  ],
  mistakes: [
    'Expecting this to find or guess a forgotten password \u2014 it can\u2019t, and doesn\u2019t try. You must supply the correct password.',
    'Expecting selectable text in the result \u2014 pages become images; run OCR Text Extraction on the copy if you need the text.',
  ],
  tips: [
    'Only unlock documents you own or are authorised to open.',
    'PDFs whose owner has restricted printing, copying or editing are not converted \u2014 those restrictions are respected.',
  ],
  faqs: [
    { question: 'Can you recover a lost password?', answer: 'No. Only a document\u2019s correct existing password can unlock it here.' },
    { question: 'Why are pages images in the unlocked copy?', answer: 'Browser PDF libraries can read an encrypted PDF with the password but can\u2019t re-write it as a normal PDF, so pages are re-created from what the password lets us display. Layout is preserved; text selection is not.' },
    { question: 'Is my password sent anywhere?', answer: 'No. It stays in this tab\u2019s memory during the attempt and is cleared afterwards.' },
  ],
  related: [
    { label: 'Merge PDF', href: '/document-tools/merge-pdf' },
    { label: 'OCR Text Extraction', href: '/document-tools/ocr-text-extraction' },
  ],
};

type Phase = 'idle' | 'need-password' | 'processing' | 'done' | 'error';

/** Shown BEFORE processing (not only after): what the copy will and will not be. */
const FIDELITY_NOTICE =
  'Each page is re-created as an image in a new PDF. The layout is kept, but text is not selectable or searchable, and links, forms and other interactive parts are lost. Use OCR Text Extraction afterwards if you need the text. PDFs whose owner has restricted printing, copying or editing are not converted.';

const UNEXPECTED_MESSAGE = 'Something unexpected went wrong. Nothing was changed. Choose the file again to retry.';

export default function UnlockPdfPage() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const [fileName, setFileName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [result, setResult] = useState<{ blob: Blob; name: string; pages: number; reducedResolution: boolean } | null>(null);
  const bytesRef = useRef<Uint8Array | null>(null); // held only while a password may still be needed
  // Mirrors `fileName` but updated synchronously (not via setState) so attempt() — called in the
  // same tick as setFileName() below, before React re-renders — always builds the output name
  // from the file that was actually just chosen, not a stale pre-upload value.
  const fileNameRef = useRef('');
  const abortRef = useRef<AbortController | null>(null); // lets Cancel / leaving the page stop the work
  const busyRef = useRef(false); // guards against double submission and drops during processing
  const mountedRef = useRef(true);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const { addEntry } = useToolHistory();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      // Do not retain document bytes or a password after leaving the page.
      mountedRef.current = false;
      abortRef.current?.abort();
      bytesRef.current = null;
    };
  }, []);

  /** Move to a state the user can always act on. Document bytes are dropped unless a retry needs them. */
  function settle(next: Phase, msg: string, keepBytes: boolean) {
    if (!mountedRef.current) return;
    if (!keepBytes) bytesRef.current = null;
    setPassword('');
    setShowPassword(false);
    setMessage(msg);
    setPhase(next);
  }

  async function attempt(pw: string | undefined) {
    const bytes = bytesRef.current;
    if (!bytes || busyRef.current) return;
    busyRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase('processing');
    try {
      const r: UnlockResult = await unlockPdfWithPassword(getPdfjs() as unknown as PdfjsLike, bytes, pw, renderPageWithCanvas, DEFAULT_RENDER_SCALE, {}, controller.signal);
      if (!mountedRef.current) return;
      if (r.status === 'unlocked' && r.bytes) {
        const name = `${stripExtension(fileNameRef.current)}-unlocked.pdf`;
        const blob = new Blob([r.bytes as BlobPart], { type: 'application/pdf' });
        setResult({ blob, name, pages: r.pageCount ?? 0, reducedResolution: (r.scaleUsed ?? DEFAULT_RENDER_SCALE) < DEFAULT_RENDER_SCALE });
        try { addEntry({ tool: tool.name, toolSlug: tool.slug, fileName: name, sizeLabel: formatBytes(blob.size) }); } catch { /* history is a convenience; never lose a finished unlock over it */ }
        settle('done', r.message, false);
      } else if (r.status === 'cancelled') {
        bytesRef.current = null;
        fileNameRef.current = '';
        setPassword(''); setShowPassword(false); setResult(null); setMessage(''); setFileName('');
        setPhase('idle');
      } else if (r.status === 'password-required' || r.status === 'wrong-password') {
        settle('need-password', r.message, true);
      } else {
        settle('error', r.message, false);
      }
    } catch {
      // Anything unexpected (pdf.js failed to load, history storage threw, ...) must still land in a usable state.
      settle('error', UNEXPECTED_MESSAGE, false);
    } finally {
      busyRef.current = false;
      abortRef.current = null;
      if (mountedRef.current) setPassword(''); // never keep the password after an attempt, whatever happened
    }
  }

  async function onFiles(files: File[]) {
    if (busyRef.current) return; // ignore drops while an attempt is running
    const file = files[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      settle('error', 'Please choose a PDF file.', false);
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      settle('error', limitMessage('file-size'), false); // rejected before the file is read into memory
      return;
    }
    setFileName(file.name);
    fileNameRef.current = file.name;
    try {
      bytesRef.current = new Uint8Array(await file.arrayBuffer());
    } catch {
      settle('error', 'This file could not be read. Check that it still exists and try again.', false);
      return;
    }
    await attempt(undefined);
  }

  function reset() {
    if (busyRef.current) return;
    bytesRef.current = null;
    fileNameRef.current = '';
    setPassword('');
    setShowPassword(false);
    setResult(null);
    setMessage('');
    setFileName('');
    setPhase('idle');
  }

  return (
    <DocumentToolLayout toolName={tool.name} tagline={tool.tagline} description={tool.description} path="/document-tools/unlock-pdf" icon={Lock} breadcrumb={{ label: 'Unlock PDF' }} toolSlug={tool.slug} article={article}>
      <Card>
        {phase === 'processing' ? (
          <>
            <ProcessingIndicator status="processing" message="Unlocking... large files can take a while. Keep this tab open." />
            <Button className="mt-3" variant="ghost" onClick={() => abortRef.current?.abort()}>Cancel</Button>
          </>
        ) : phase === 'done' && result ? (
          <>
            <p role="status" className="mb-3 text-sm text-navy-700 dark:text-ink-200">
              {message} {result.pages} {result.pages === 1 ? 'page' : 'pages'}.
              {result.reducedResolution ? ' Resolution was reduced to keep this large document within safe limits.' : ''}
            </p>
            <DownloadCard fileName={result.name} sizeLabel={formatBytes(result.blob.size)} onDownload={() => downloadBlob(result.blob, result.name)} onReset={reset} />
          </>
        ) : phase === 'need-password' ? (
          <form
            onSubmit={(e) => { e.preventDefault(); if (password.length > 0) void attempt(password); }}
            className="space-y-3"
          >
            <p className="text-sm text-navy-700 dark:text-ink-200">{fileName}</p>
            <label className="block text-sm font-medium text-navy-800 dark:text-ink-100" htmlFor="pdf-open-password">PDF open-password</label>
            <div className="flex gap-2">
              <input
                id="pdf-open-password" ref={passwordInputRef} type={showPassword ? 'text' : 'password'}
                autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} autoFocus
                aria-describedby="pdf-unlock-feedback"
                value={password} onChange={(e) => setPassword(e.target.value)}
                className="min-w-0 flex-1 rounded-xl border border-navy-200 dark:border-white/15 bg-white dark:bg-navy-900 px-3 py-2"
              />
              <Button type="button" variant="ghost" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((v) => !v)}>
                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </Button>
            </div>
            <p id="pdf-unlock-feedback" role="alert" className="text-sm text-navy-600 dark:text-ink-300">{message}</p>
            <p className="text-xs text-navy-500 dark:text-ink-500">{FIDELITY_NOTICE}</p>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={password.length === 0}>Unlock</Button>
              <Button type="button" variant="ghost" onClick={reset}>Choose another file</Button>
            </div>
          </form>
        ) : (
          <>
            <FileDropzone accept="application/pdf" label="Drop a password-protected PDF here" hint={`PDF only \u2014 you\u2019ll need its password (max ${Math.round(MAX_INPUT_BYTES / (1024 * 1024))} MB)`} onFiles={onFiles} />
            <p className="mt-3 text-xs text-navy-500 dark:text-ink-500">{FIDELITY_NOTICE}</p>
            <div className="mt-4">
              <ProcessingIndicator status={phase === 'error' ? 'error' : 'idle'} message={message || UNLOCK_MESSAGES.failed} />
              {phase === 'error' && <Button className="mt-3" variant="ghost" onClick={reset}>Try another file</Button>}
            </div>
          </>
        )}
      </Card>
    </DocumentToolLayout>
  );
}
