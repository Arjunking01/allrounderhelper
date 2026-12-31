import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Clock, Download, FileUp, Smartphone, Trash2 } from 'lucide-react';
import { DocumentToolLayout } from '@/components/DocumentToolLayout';
import type { ToolArticleContent } from '@/components/ToolArticle';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ToastProvider';
import { getDocumentToolBySlug } from '@/data/documentToolsRegistry';
import { formatBytes } from '@/hooks/useToolHistory';
import { ImmersivePdfViewer } from '@/features/document/components/ImmersivePdfViewer';
import { detectAndroidNativeApp, isAndroidDevice } from '@/config/appRelease';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import {
  consumePendingLaunchedPdf,
  deleteStoredPdf,
  getStoredPdf,
  listRecentPdfs,
  makePdfRecordId,
  savePdfToLibrary,
  subscribeLaunchedPdf,
  updatePdfReadingState,
  type ReaderViewMode,
  type ReadingTheme,
  type StoredPdfSummary,
} from '@/features/document/logic/pdfLibraryDb';

const tool = getDocumentToolBySlug('pdf-reader')!;

const article: ToolArticleContent = {
  intro:
    'Read PDFs edge to edge, without a permanent title bar taking up screen space. Tap the page to show the floating controls, and scroll to hide them again.',
  whyItMatters:
    'Textbooks and lecture notes are hard to read on a phone when toolbars cover part of the page. This reader gives the whole screen to the document and remembers where you stopped.',
  howItWorks: [
    'Pick a PDF from your device or drag it onto the box above.',
    'Tap the middle of the page for search, themes, bookmarks, zoom and AI tools.',
    'Pinch or double-tap to zoom. Switch between continuous scroll and single-page mode.',
    'On desktop Chrome or Edge, install the app to open .pdf files straight from your file manager.',
  ],
  examples: [
    { title: 'Night revision', body: 'Switch to the Night or Sepia theme to read a chapter in low light.' },
    { title: 'Long textbook', body: 'AI Summary selects the 10 pages before and after the page you are reading.' },
  ],
  mistakes: [
    'Expecting scanned image-only pages to be searchable. Run OCR Text Extraction first.',
    'Relying on the recent library as your only copy. Keep the original file, since the browser can clear its storage.',
  ],
  tips: ['Bookmark pages you want to revise later.', 'Summaries are limited to 5 per day, so choose the page range first.'],
  faqs: [
    {
      question: 'Are my PDFs uploaded to a server?',
      answer:
        'Reading and the recent library stay on your device. If you use AI Summary or Ask AI, the text of the selected pages is sent to an AI provider.',
    },
    {
      question: 'How do I open PDFs from my phone’s Files app?',
      answer:
        'On Android Chrome, install the app and use Share → ALLROUNDER HELPER on any PDF in WhatsApp or Files to open it straight into fullscreen reading mode. On desktop Chrome or Edge, right-click any .pdf → Open with ALLROUNDER HELPER.',
    },
  ],
  related: [
    { label: 'PDF to Text', href: '/document-tools/pdf-to-text' },
    { label: 'OCR Text Extraction', href: '/document-tools/ocr-text-extraction' },
    { label: 'Unlock PDF', href: '/document-tools/unlock-pdf' },
  ],
};

interface ActivePdfSession {
  id: string;
  file: File | Blob;
  name: string;
  lastPage: number;
  zoom: number;
  theme: ReadingTheme;
  viewMode: ReaderViewMode;
  rotation: number;
  bookmarks: number[];
}

export default function PdfReaderPage() {
  const { showToast } = useToast();
  const { canInstall, promptInstall } = useInstallPrompt();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [recentPdfs, setRecentPdfs] = useState<StoredPdfSummary[]>([]);
  const [activePdf, setActivePdf] = useState<ActivePdfSession | null>(null);
  const [dragging, setDragging] = useState(false);

  const refreshLibrary = useCallback(async () => {
    const list = await listRecentPdfs();
    setRecentPdfs(list);
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  const openFile = useCallback(
    async (file: File) => {
      const isPdf =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        showToast('Please select a PDF file (.pdf).', 'error');
        return;
      }

      const id = makePdfRecordId(file.name, file.size);
      const existing = await getStoredPdf(id);
      setActivePdf({
        id,
        file,
        name: file.name,
        lastPage: existing?.lastPage ?? 1,
        zoom: existing?.zoom ?? 1,
        theme: existing?.theme ?? 'original',
        viewMode: existing?.viewMode ?? 'continuous',
        rotation: existing?.rotation ?? 0,
        bookmarks: existing?.bookmarks ?? [],
      });
    },
    [showToast]
  );

  // Consume any PDF passed from the OS via PWA File Handling API (`window.launchQueue`).
  // Consume any PDF handed over by the Android Companion APK (`ACTION_VIEW` / `ACTION_SEND` from WhatsApp).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('native') !== '1') return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/__native_pdf__', { cache: 'no-store' });
        if (!res.ok) return;
        const blob = await res.blob();
        const encodedName = res.headers.get('X-Native-Filename');
        const fileName = encodedName ? decodeURIComponent(encodedName) : 'document.pdf';
        if (!cancelled) {
          window.history.replaceState({}, '', '/document-tools/pdf-reader');
          const nativeFile = new File([blob], fileName, { type: 'application/pdf' });
          void openFile(nativeFile);
        }
      } catch {
        // Ignore if opened outside the native Android shell.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [openFile]);

  // Consume any PDF shared from WhatsApp / Android Files via PWA Web Share Target (`POST /share-pdf`).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('shared') !== '1' || typeof caches === 'undefined') return;

    let cancelled = false;
    (async () => {
      try {
        const cache = await caches.open('ar-shared-pdf-v1');
        const response = await cache.match('/_shared_pdf');
        if (!response) return;
        await cache.delete('/_shared_pdf');
        const blob = await response.blob();
        const encodedName = response.headers.get('X-Shared-Filename');
        const fileName = encodedName ? decodeURIComponent(encodedName) : 'shared-document.pdf';
        if (!cancelled) {
          window.history.replaceState({}, '', '/document-tools/pdf-reader');
          const sharedFile = new File([blob], fileName, { type: blob.type || 'application/pdf' });
          void openFile(sharedFile);
        }
      } catch {
        // Ignore cache read failure.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [openFile]);

  useEffect(() => {
    const pending = consumePendingLaunchedPdf();
    if (pending) {
      void openFile(pending);
    }
    return subscribeLaunchedPdf((launchedFile) => {
      consumePendingLaunchedPdf(); // otherwise the same file reopens on the next visit
      void openFile(launchedFile);
    });
  }, [openFile]);

  async function openRecent(item: StoredPdfSummary) {
    const record = await getStoredPdf(item.id);
    if (!record) {
      showToast('This PDF is no longer cached locally. Please reopen it from your device.', 'error');
      void refreshLibrary();
      return;
    }
    setActivePdf({
      id: record.id,
      file: record.blob,
      name: record.name,
      lastPage: record.lastPage,
      zoom: record.zoom,
      theme: record.theme,
      viewMode: record.viewMode,
      rotation: record.rotation,
      bookmarks: record.bookmarks,
    });
  }

  async function handleRemoveRecent(id: string) {
    await deleteStoredPdf(id);
    void refreshLibrary();
    showToast('Removed from recent library');
  }

  if (activePdf) {
    return (
      <ImmersivePdfViewer
        key={activePdf.id}
        file={activePdf.file}
        fileName={activePdf.name}
        initialPage={activePdf.lastPage}
        initialZoom={activePdf.zoom}
        initialTheme={activePdf.theme}
        initialViewMode={activePdf.viewMode}
        initialRotation={activePdf.rotation}
        initialBookmarks={activePdf.bookmarks}
        onClose={() => {
          setActivePdf(null);
          void refreshLibrary();
        }}
        onDocumentLoaded={(pageCount) => {
          void savePdfToLibrary(activePdf.file, activePdf.name, pageCount, {
            lastPage: activePdf.lastPage,
            zoom: activePdf.zoom,
            theme: activePdf.theme,
            viewMode: activePdf.viewMode,
            rotation: activePdf.rotation,
            bookmarks: activePdf.bookmarks,
          });
        }}
        onStateChange={(state) => {
          void updatePdfReadingState(activePdf.id, state);
        }}
      />
    );
  }

  return (
    <DocumentToolLayout
      toolName={tool.name}
      tagline={tool.tagline}
      description={tool.description}
      path="/document-tools/pdf-reader"
      icon={BookOpen}
      breadcrumb={{ label: 'PDF Reader' }}
      toolSlug={tool.slug}
      showHistory={false}
      article={article}
    >
      <div className="space-y-5">
        {canInstall && isAndroidDevice() && !detectAndroidNativeApp().isNativeApp && (
          <Card className="border-[#168cff]/30 bg-[#168cff]/[0.06] p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0878ed]/15 text-[#0878ed] dark:text-[#57b2ff]">
                  <Smartphone size={18} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-navy-900 dark:text-white leading-tight">
                    Install ALLROUNDER HELPER in 1 tap
                  </p>
                  <p className="mt-0.5 text-xs text-navy-600 dark:text-[#b7bfd3] leading-snug">
                    Add to your home screen with zero downloads or Play Protect scans — share any WhatsApp PDF straight into ad-free fullscreen reading.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void promptInstall()}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110 active:scale-95 transition-all"
              >
                <Download size={14} />
                Install App
              </button>
            </div>
          </Card>
        )}
        <Card>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped) void openFile(dropped);
            }}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
              dragging
                ? 'border-electric-500 bg-electric-500/10'
                : 'border-navy-200 dark:border-white/15 hover:border-electric-400/70'
            }`}
          >
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl gradient-brand text-white shadow-lg">
              <BookOpen size={22} />
            </div>
            <h2 className="text-base font-semibold text-navy-900 dark:text-ink-100">
              Open a PDF in Zero-Chrome Reading Mode
            </h2>
            <p className="mt-1 max-w-md text-xs text-navy-500 dark:text-ink-400">
              100% edge-to-edge reading space with auto-hiding controls, Night &amp; Sepia themes,
              pinch-to-zoom, offline resume, and in-PDF search.
            </p>
            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-medium text-navy-600 dark:text-[#b7bfd3]">
              <span className="rounded-full border border-navy-200/80 dark:border-white/12 px-2.5 py-0.5">100% Ad-Free</span>
              <span className="rounded-full border border-navy-200/80 dark:border-white/12 px-2.5 py-0.5">AI PDF Summary</span>
              <span className="rounded-full border border-navy-200/80 dark:border-white/12 px-2.5 py-0.5">Night &amp; Sepia Mode</span>
              <span className="rounded-full border border-navy-200/80 dark:border-white/12 px-2.5 py-0.5">Offline Resume</span>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button
                icon={<FileUp size={15} />}
                onClick={() => fileInputRef.current?.click()}
              >
                Choose PDF File
              </Button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                const selected = e.target.files?.[0];
                if (selected) void openFile(selected);
                e.target.value = '';
              }}
            />
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-electric-500/8 px-3.5 py-2.5 text-xs text-navy-600 dark:text-ink-300">
            <Smartphone size={15} className="mt-0.5 shrink-0 text-electric-500" />
            <p>
              <strong className="font-semibold text-navy-900 dark:text-ink-100">Open PDFs straight from WhatsApp:</strong>{' '}
              Install ALLROUNDER HELPER as an app — on Android, tap <strong>Share → ALLROUNDER HELPER</strong> on any WhatsApp PDF, or use <strong>Choose PDF File</strong> above. On desktop Chrome/Edge, open <code className="font-mono">.pdf</code> files directly with the installed app.
            </p>
          </div>
        </Card>

        {recentPdfs.length > 0 && (
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-navy-900 dark:text-ink-100">
                <Clock size={15} className="text-electric-500" />
                Recent Offline Library
              </h3>
              <span className="text-xs text-navy-400 dark:text-ink-500">
                Resumes exact page &amp; theme
              </span>
            </div>
            <ul className="divide-y divide-navy-100 dark:divide-white/10">
              {recentPdfs.map((item) => {
                const progress =
                  item.pageCount > 0 ? Math.min(100, Math.round((item.lastPage / item.pageCount) * 100)) : 0;
                return (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1">
                    <button
                      onClick={() => void openRecent(item)}
                      className="min-w-0 flex-1 text-left group"
                    >
                      <p className="truncate text-sm font-medium text-navy-900 group-hover:text-electric-500 dark:text-ink-100">
                        {item.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-navy-500 dark:text-ink-400">
                        <span>
                          Page {item.lastPage} of {item.pageCount || '?'} ({progress}%)
                        </span>
                        <span>•</span>
                        <span>{formatBytes(item.size)}</span>
                      </div>
                      <div className="mt-1.5 h-1 w-full max-w-[200px] overflow-hidden rounded-full bg-navy-100 dark:bg-white/10">
                        <div
                          className="h-full rounded-full bg-electric-500"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </button>
                    <button
                      onClick={() => void handleRemoveRecent(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="shrink-0 rounded-lg p-2 text-navy-400 hover:bg-rose-500/10 hover:text-rose-500 transition-colors"
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>
    </DocumentToolLayout>
  );
}
