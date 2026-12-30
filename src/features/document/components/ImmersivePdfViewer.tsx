import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  Bot,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Eye,
  List,
  Lock,
  Maximize2,
  Minimize2,
  RotateCw,
  ScrollText,
  Search,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { getPdfjs } from '@/features/document/logic/pdfjsSetup';
import { buildAskAiAboutTextState } from '@/features/document/logic/aiHandoff';
import { PdfSummaryDrawer } from '@/features/document/components/PdfSummaryDrawer';
import {
  clampPageNumber,
  clampZoom,
  getReadingBackdropClass,
  getReadingThemeFilter,
  type ReaderViewMode,
  type ReadingTheme,
} from '@/features/document/logic/pdfLibraryDb';

export interface ImmersivePdfViewerProps {
  file: File | Blob;
  fileName: string;
  initialPage?: number;
  initialZoom?: number;
  initialTheme?: ReadingTheme;
  initialViewMode?: ReaderViewMode;
  initialRotation?: number;
  initialBookmarks?: number[];
  onClose: () => void;
  onDocumentLoaded?: (pageCount: number) => void;
  onStateChange?: (state: {
    lastPage: number;
    zoom: number;
    theme: ReadingTheme;
    viewMode: ReaderViewMode;
    rotation: number;
    bookmarks: number[];
  }) => void;
}

interface OutlineEntry {
  title: string;
  pageNumber: number;
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  baseWidth: number;
  zoom: number;
  rotation: number;
  themeFilter: string;
  isActive: boolean;
  onVisible?: (pageNumber: number) => void;
}

const THEME_CYCLE: ReadingTheme[] = ['original', 'night', 'sepia', 'contrast'];
const THEME_LABELS: Record<ReadingTheme, string> = {
  original: 'Original',
  night: 'Night',
  sepia: 'Sepia',
  contrast: 'Contrast',
};

function PdfPageCanvas({
  pdfDoc,
  pageNumber,
  baseWidth,
  zoom,
  rotation,
  themeFilter,
  isActive,
  onVisible,
}: PdfPageCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [inViewport, setInViewport] = useState(isActive);
  const [aspectRatio, setAspectRatio] = useState(1.414); // A4 fallback until page metadata resolves

  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInViewport(true);
      return;
    }

    // rootMargin only applies to the observer's own root, so it must be the scroll container:
    // against the default viewport root the 900px pre-render margin is silently ignored.
    const root = node.closest('[data-pdf-scroll]');

    const renderObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInViewport(entry.isIntersecting);
        }
      },
      { root, rootMargin: '900px 0px' }
    );
    renderObserver.observe(node);

    let visibilityObserver: IntersectionObserver | null = null;
    if (onVisible) {
      visibilityObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              onVisible(pageNumber);
            }
          }
        },
        // A thin band at mid-screen works at every zoom level and picks exactly one page.
        { root, rootMargin: '-49% 0px -49% 0px' }
      );
      visibilityObserver.observe(node);
    }

    return () => {
      renderObserver.disconnect();
      visibilityObserver?.disconnect();
    };
  }, [pageNumber, onVisible]);

  // One boolean, so a page does not repaint (and flash) merely because it became "current".
  const shouldRender = inViewport || isActive;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!shouldRender) {
      // Release GPU/RAM backing store for far-offscreen pages without collapsing layout height.
      canvas.width = 0;
      canvas.height = 0;
      return;
    }

    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function renderPage() {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1, rotation });
        const targetCssWidth = Math.max(260, baseWidth * zoom);
        const scale = targetCssWidth / baseViewport.width;
        const viewport = page.getViewport({ scale, rotation });

        setAspectRatio(viewport.height / viewport.width);

        // Cap total pixels: iOS blanks canvases above ~16.7M pixels (reachable at high zoom).
        const dpr = Math.min(
          window.devicePixelRatio || 1,
          2.25,
          Math.sqrt(16_000_000 / (viewport.width * viewport.height))
        );
        const targetCanvas = canvasRef.current;
        if (!targetCanvas || cancelled) return;

        targetCanvas.width = Math.floor(viewport.width * dpr);
        targetCanvas.height = Math.floor(viewport.height * dpr);
        const task = page.render({
          canvas: targetCanvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        renderTask = task;
        await task.promise;
      } catch (err) {
        // Ignore expected render cancellations during fast zoom/scroll.
        if (err instanceof Error && err.name === 'RenderingCancelledException') return;
      }
    }

    void renderPage();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // No-op if already settled.
      }
    };
  }, [pdfDoc, pageNumber, baseWidth, zoom, rotation, shouldRender]);

  const cssWidth = Math.max(260, Math.floor(baseWidth * zoom));
  const cssHeight = Math.floor(cssWidth * aspectRatio);

  return (
    <div
      ref={containerRef}
      data-pdf-page={pageNumber}
      className="relative mx-auto shrink-0 bg-white shadow-[0_2px_16px_rgba(0,0,0,0.35)]"
      style={{
        width: `${cssWidth}px`,
        height: `${cssHeight}px`,
        filter: themeFilter,
      }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}

/**
 * Zero-Chrome Adobe Acrobat-Style Fullscreen PDF Reader.
 *
 * Occupies 100% of `100dvh × 100vw` with NO permanent top PDF-name bar or bottom chrome.
 * Single-tapping the reading canvas toggles sleek, auto-hiding floating glass pills.
 */
export function ImmersivePdfViewer({
  file,
  fileName,
  initialPage = 1,
  initialZoom = 1,
  initialTheme = 'original',
  initialViewMode = 'continuous',
  initialRotation = 0,
  initialBookmarks = [],
  onClose,
  onDocumentLoaded,
  onStateChange,
}: ImmersivePdfViewerProps) {
  const navigate = useNavigate();

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [zoom, setZoom] = useState(clampZoom(initialZoom));
  const [theme, setTheme] = useState<ReadingTheme>(initialTheme);
  const [viewMode, setViewMode] = useState<ReaderViewMode>(initialViewMode);
  const [rotation, setRotation] = useState(initialRotation);
  const [bookmarks, setBookmarks] = useState<number[]>(initialBookmarks);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Floating HUD state — hidden automatically so 100% of screen is pure reading space.
  const [hudVisible, setHudVisible] = useState(true);
  const [scrollPillVisible, setScrollPillVisible] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'outline' | 'bookmarks'>('outline');
  const [outline, setOutline] = useState<OutlineEntry[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // In-PDF search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [searchMatchIdx, setSearchMatchIdx] = useState(0);
  const [searching, setSearching] = useState(false);

  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 800
  );

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const hudTimerRef = useRef<number | null>(null);
  const scrollPillTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<number>(0);
  const tapTimeoutRef = useRef<number | null>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const swipeStartXRef = useRef<number | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const pinchRef = useRef<{ x: number; y: number; contentX: number; contentY: number; scale: number } | null>(null);
  const pendingScrollRef = useRef<{ left: number; top: number } | null>(null);
  const programmaticScrollAtRef = useRef(0);
  const lastScrollRef = useRef({ left: 0, top: 0 });
  const loadGenerationRef = useRef(0);
  const loadingTaskRef = useRef<{ destroy: () => Promise<void> } | null>(null);

  // Parents pass inline callbacks; hold them in refs so a parent re-render never reloads the PDF.
  const initialPageRef = useRef(initialPage);
  const onDocumentLoadedRef = useRef(onDocumentLoaded);
  const onStateChangeRef = useRef(onStateChange);
  const latestStateRef = useRef<Parameters<NonNullable<ImmersivePdfViewerProps['onStateChange']>>[0] | null>(null);
  useEffect(() => {
    onDocumentLoadedRef.current = onDocumentLoaded;
    onStateChangeRef.current = onStateChange;
  });

  const baseWidth = useMemo(() => {
    // Full-bleed edge-to-edge on mobile, comfortable reading width on desktop.
    if (viewportWidth < 768) return viewportWidth;
    return Math.min(viewportWidth - 32, 920);
  }, [viewportWidth]);

  const themeFilter = useMemo(() => getReadingThemeFilter(theme), [theme]);
  const backdropClass = useMemo(() => getReadingBackdropClass(theme), [theme]);

  const scheduleHudHide = useCallback(() => {
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      setHudVisible(false);
    }, 3200);
  }, []);

  const revealHud = useCallback(() => {
    setHudVisible(true);
    scheduleHudHide();
  }, [scheduleHudHide]);

  // Auto-hide HUD shortly after opening so the reader starts completely distraction-free.
  useEffect(() => {
    if (!loading && !passwordRequired && !drawerOpen && !searchOpen && !summaryOpen) {
      scheduleHudHide();
    }
    return () => {
      if (hudTimerRef.current !== null) window.clearTimeout(hudTimerRef.current);
    };
  }, [loading, passwordRequired, drawerOpen, searchOpen, summaryOpen, scheduleHudHide]);

  // Track viewport resizes & fullscreen changes.
  useEffect(() => {
    function handleResize() {
      setViewportWidth(window.innerWidth);
    }
    function handleFullscreenChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    window.addEventListener('resize', handleResize);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  // Load PDF document via pdfjs-dist (supports password retry).
  const loadDocument = useCallback(
    async (password?: string) => {
      setLoading(true);
      setError(null);
      setPasswordError(null);

      const generation = ++loadGenerationRef.current;
      const isStale = () => generation !== loadGenerationRef.current;
      void loadingTaskRef.current?.destroy();
      loadingTaskRef.current = null;

      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const pdfjs = getPdfjs();
        const loadingTask = pdfjs.getDocument({
          data: bytes,
          ...(password ? { password } : {}),
        });
        if (isStale()) {
          void loadingTask.destroy();
          return;
        }
        loadingTaskRef.current = loadingTask;
        const doc = await loadingTask.promise;
        if (isStale()) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setPasswordRequired(false);
        setCurrentPage(clampPageNumber(initialPageRef.current, doc.numPages));
        onDocumentLoadedRef.current?.(doc.numPages);
        setLoading(false);

        // Extract outline / Table of Contents asynchronously if present.
        try {
          const rawOutline = await doc.getOutline();
          if (rawOutline && rawOutline.length > 0) {
            const entries: OutlineEntry[] = [];
            for (const item of rawOutline.slice(0, 80)) {
              try {
                const dest =
                  typeof item.dest === 'string'
                    ? await doc.getDestination(item.dest)
                    : item.dest;
                if (Array.isArray(dest) && dest[0]) {
                  const pageIdx = await doc.getPageIndex(dest[0] as Parameters<typeof doc.getPageIndex>[0]);
                  entries.push({ title: item.title || `Page ${pageIdx + 1}`, pageNumber: pageIdx + 1 });
                }
              } catch {
                // Skip unresolvable outline entries cleanly.
              }
            }
            if (!isStale()) setOutline(entries);
          } else {
            setOutline([]);
          }
        } catch {
          setOutline([]);
        }
      } catch (err) {
        if (isStale()) return;
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'PasswordException') {
          setPasswordRequired(true);
          if (password) setPasswordError('Incorrect password — please try again.');
        } else {
          setError('Could not open this PDF. The file may be corrupted or unsupported.');
        }
      } finally {
        if (!isStale()) setLoading(false);
      }
    },
    [file]
  );

  useEffect(() => {
    void loadDocument();
    return () => {
      // pdf.js 6 removed PDFDocumentProxy.destroy(); the loading task owns the worker document.
      loadGenerationRef.current += 1;
      void loadingTaskRef.current?.destroy();
      loadingTaskRef.current = null;
    };
  }, [loadDocument]);

  // Lock the page underneath and hide the app's floating UI while the reader is open.
  useEffect(() => {
    const { body, documentElement: html } = document;
    const previousBody = body.style.overflow;
    const previousHtml = html.style.overflow;
    body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    body.dataset.immersiveReader = 'true';
    return () => {
      body.style.overflow = previousBody;
      html.style.overflow = previousHtml;
      delete body.dataset.immersiveReader;
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  // Persist reading state changes back to parent/IndexedDB (debounced).
  useEffect(() => {
    if (!pdfDoc || numPages === 0) return;
    const state = { lastPage: currentPage, zoom, theme, viewMode, rotation, bookmarks };
    latestStateRef.current = state;
    const t = window.setTimeout(() => onStateChangeRef.current?.(state), 450);
    return () => window.clearTimeout(t);
  }, [pdfDoc, numPages, currentPage, zoom, theme, viewMode, rotation, bookmarks]);

  // Closing within the debounce window must not lose the last page or bookmark.
  useEffect(() => {
    return () => {
      if (latestStateRef.current) onStateChangeRef.current?.(latestStateRef.current);
    };
  }, []);

  const jumpToPage = useCallback(
    (target: number) => {
      const safe = clampPageNumber(target, numPages);
      setCurrentPage(safe);
      programmaticScrollAtRef.current = Date.now();
      if (viewMode === 'single') scrollContainerRef.current?.scrollTo({ top: 0 });
      if (viewMode === 'continuous' && scrollContainerRef.current) {
        const el = scrollContainerRef.current.querySelector<HTMLElement>(`[data-pdf-page="${safe}"]`);
        el?.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    },
    [numPages, viewMode]
  );

  // Keep the reading position when switching between scroll and single-page layouts.
  const previousViewModeRef = useRef(viewMode);
  useLayoutEffect(() => {
    if (previousViewModeRef.current === viewMode) return;
    previousViewModeRef.current = viewMode;
    jumpToPage(currentPage);
  }, [viewMode, currentPage, jumpToPage]);

  // Zooming keeps your place: a pinch anchors between the fingers, everything else on mid-screen.
  // The last scroll position is used because the browser clamps scrollTop as soon as pages shrink.
  const previousZoomRef = useRef(zoom);
  useLayoutEffect(() => {
    const ratio = zoom / previousZoomRef.current;
    previousZoomRef.current = zoom;
    const scroller = scrollContainerRef.current;
    let target = pendingScrollRef.current;
    pendingScrollRef.current = null;
    if (!scroller || ratio === 1) return;
    if (!target) {
      const { left, top } = lastScrollRef.current;
      const halfWidth = scroller.clientWidth / 2;
      const halfHeight = scroller.clientHeight / 2;
      target = { left: (left + halfWidth) * ratio - halfWidth, top: (top + halfHeight) * ratio - halfHeight };
    }
    programmaticScrollAtRef.current = Date.now();
    scroller.scrollTo(target);
    lastScrollRef.current = { left: scroller.scrollLeft, top: scroller.scrollTop };
  }, [zoom]);

  // Jump to initialPage once pages mount in continuous mode.
  const initialJumpDoneRef = useRef(false);
  useEffect(() => {
    if (pdfDoc && numPages > 0 && initialPage > 1 && !initialJumpDoneRef.current) {
      initialJumpDoneRef.current = true;
      window.requestAnimationFrame(() => jumpToPage(initialPage));
    }
  }, [pdfDoc, numPages, initialPage, jumpToPage]);

  // Keyboard shortcuts for desktop reading.
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        if (e.key === 'Escape') {
          setSearchOpen(false);
          setDrawerOpen(false);
        }
        return;
      }
      if (e.key === 'Escape') {
        if (summaryOpen) setSummaryOpen(false);
        else if (drawerOpen) setDrawerOpen(false);
        else if (searchOpen) setSearchOpen(false);
        else if (hudVisible) setHudVisible(false);
        else onClose();
      } else if (e.key === 'h' || e.key === 'H') {
        setHudVisible((v) => !v);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (viewMode === 'single') {
          e.preventDefault();
          jumpToPage(currentPage + 1);
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (viewMode === 'single') {
          e.preventDefault();
          jumpToPage(currentPage - 1);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setHudVisible(true);
        setSearchOpen(true);
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => clampZoom(z + 0.2));
      } else if (e.key === '-') {
        setZoom((z) => clampZoom(z - 0.2));
      } else if (e.key === '0') {
        setZoom(1);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [summaryOpen, drawerOpen, searchOpen, hudVisible, onClose, viewMode, currentPage, jumpToPage]);

  // Hide HUD immediately when scrolling and show micro corner page pill briefly.
  function handleScroll() {
    const scroller = scrollContainerRef.current;
    if (scroller) lastScrollRef.current = { left: scroller.scrollLeft, top: scroller.scrollTop };
    // Scrubber drags and search jumps scroll the page too; only a user scroll hides the controls.
    const userScroll = Date.now() - programmaticScrollAtRef.current > 200;
    if (userScroll && hudVisible && !searchOpen && !drawerOpen && !summaryOpen) {
      setHudVisible(false);
    }
    setScrollPillVisible(true);
    if (scrollPillTimerRef.current !== null) {
      window.clearTimeout(scrollPillTimerRef.current);
    }
    scrollPillTimerRef.current = window.setTimeout(() => {
      setScrollPillVisible(false);
    }, 1200);
  }

  // Single-tap toggles floating HUD; double-tap toggles zoom (1x ↔ 1.75x).
  function handleCanvasClick(e: React.MouseEvent<HTMLDivElement>) {
    if (summaryOpen) {
      setSummaryOpen(false);
      return;
    }
    if (drawerOpen) {
      setDrawerOpen(false);
      return;
    }
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      if (tapTimeoutRef.current !== null) window.clearTimeout(tapTimeoutRef.current);
      lastTapRef.current = 0;
      setZoom((z) => (z > 1.15 ? 1 : 1.75));
      return;
    }
    lastTapRef.current = now;

    // Edge-tap page turning in single-page mode.
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;

    tapTimeoutRef.current = window.setTimeout(() => {
      if (viewMode === 'single' && relX < 0.22) {
        jumpToPage(currentPage - 1);
      } else if (viewMode === 'single' && relX > 0.78) {
        jumpToPage(currentPage + 1);
      } else {
        setHudVisible((prev) => {
          const next = !prev;
          if (next) scheduleHudHide();
          return next;
        });
      }
    }, 290);
  }

  // Pinch-to-zoom & single-page swipe gestures. The pinch is previewed with a CSS transform and
  // committed once on release, so canvases are not re-rendered on every touch frame.
  function handleTouchStart(e: React.TouchEvent<HTMLDivElement>) {
    const scroller = scrollContainerRef.current;
    if (e.touches.length === 2 && scroller) {
      swipeStartXRef.current = null;
      if (tapTimeoutRef.current !== null) window.clearTimeout(tapTimeoutRef.current);
      const [a, b] = [e.touches[0], e.touches[1]];
      const x = (a.clientX + b.clientX) / 2;
      const y = (a.clientY + b.clientY) / 2;
      pinchStartDistRef.current = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
      pinchStartZoomRef.current = zoom;
      pinchRef.current = { x, y, contentX: scroller.scrollLeft + x, contentY: scroller.scrollTop + y, scale: 1 };
    } else if (e.touches.length === 1 && viewMode === 'single' && zoom <= 1) {
      swipeStartXRef.current = e.touches[0].clientX;
    }
  }

  function handleTouchMove(e: React.TouchEvent<HTMLDivElement>) {
    const pinch = pinchRef.current;
    const content = contentRef.current;
    if (e.touches.length !== 2 || !pinch || !content || pinchStartDistRef.current === null) return;
    const [a, b] = [e.touches[0], e.touches[1]];
    const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    const startZoom = pinchStartZoomRef.current;
    pinch.scale = clampZoom((startZoom * dist) / pinchStartDistRef.current) / startZoom;
    content.style.transformOrigin = `${pinch.contentX}px ${pinch.contentY}px`;
    content.style.transform = `scale(${pinch.scale})`;
  }

  function handleTouchEnd(e: React.TouchEvent<HTMLDivElement>) {
    const pinch = pinchRef.current;
    if (pinch && e.touches.length < 2) {
      pinchRef.current = null;
      pinchStartDistRef.current = null;
      if (contentRef.current) contentRef.current.style.transform = '';
      const nextZoom = clampZoom(pinchStartZoomRef.current * pinch.scale);
      if (nextZoom !== zoom) {
        pendingScrollRef.current = {
          left: pinch.contentX * pinch.scale - pinch.x,
          top: pinch.contentY * pinch.scale - pinch.y,
        };
        setZoom(nextZoom);
      }
      return;
    }
    if (viewMode === 'single' && swipeStartXRef.current !== null && e.changedTouches.length === 1) {
      const deltaX = e.changedTouches[0].clientX - swipeStartXRef.current;
      swipeStartXRef.current = null;
      if (Math.abs(deltaX) > 65) {
        if (deltaX < 0) jumpToPage(currentPage + 1);
        else jumpToPage(currentPage - 1);
      }
    }
  }

  function toggleBookmark() {
    setBookmarks((prev) =>
      prev.includes(currentPage)
        ? prev.filter((p) => p !== currentPage)
        : [...prev, currentPage].sort((a, b) => a - b)
    );
    revealHud();
  }

  function cycleTheme() {
    setTheme((prev) => {
      const nextIdx = (THEME_CYCLE.indexOf(prev) + 1) % THEME_CYCLE.length;
      return THEME_CYCLE[nextIdx];
    });
    revealHud();
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen API unsupported or blocked (e.g., iOS Safari).
    }
  }

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!pdfDoc || !searchQuery.trim()) {
      setSearchMatches([]);
      return;
    }
    setSearching(true);
    const needle = searchQuery.trim().toLowerCase();
    const matchedPages: number[] = [];
    try {
      for (let p = 1; p <= pdfDoc.numPages; p += 1) {
        const page = await pdfDoc.getPage(p);
        const content = await page.getTextContent();
        const text = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .toLowerCase();
        if (text.includes(needle)) {
          matchedPages.push(p);
        }
      }
      setSearchMatches(matchedPages);
      setSearchMatchIdx(0);
      if (matchedPages.length > 0) {
        jumpToPage(matchedPages[0]);
      }
    } catch {
      // The document was closed mid-search.
    } finally {
      setSearching(false);
    }
  }

  function stepSearchMatch(delta: number) {
    if (searchMatches.length === 0) return;
    const nextIdx = (searchMatchIdx + delta + searchMatches.length) % searchMatches.length;
    setSearchMatchIdx(nextIdx);
    jumpToPage(searchMatches[nextIdx]);
  }

  async function handleAskAiCurrentPage() {
    if (!pdfDoc) return;
    try {
      const page = await pdfDoc.getPage(currentPage);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .trim();
      if (!text) return;
      navigate('/ai-assistant', {
        state: buildAskAiAboutTextState(text, `${fileName} (Page ${currentPage})`),
      });
    } catch {
      // Ignore extraction failure.
    }
  }

  const isBookmarked = bookmarks.includes(currentPage);
  const pageNumbers = useMemo(
    () => (viewMode === 'single' ? [currentPage] : Array.from({ length: numPages }, (_, i) => i + 1)),
    [viewMode, currentPage, numPages]
  );

  // Portalled to <body> so no transformed ancestor can shrink or re-anchor this fixed layer.
  return createPortal(
    <div
      className={`fixed inset-0 z-[150] h-[100dvh] w-screen overflow-hidden select-none transition-colors duration-200 ${backdropClass}`}
      role="region"
      aria-label={`PDF Reader: ${fileName}`}
    >
      {/* 100% Edge-to-Edge Reading Canvas — ZERO permanent top/bottom bars */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        onClick={handleCanvasClick}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        data-pdf-scroll
        className="h-full w-full overflow-auto overscroll-contain"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          touchAction: 'pan-x pan-y',
        }}
      >
        {loading && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 text-white/80">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-electric-400" />
            <p className="text-xs font-medium tracking-wide">Opening document…</p>
          </div>
        )}

        {!loading && passwordRequired && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full items-center justify-center p-4"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadDocument(passwordInput);
              }}
              className="w-full max-w-sm rounded-2xl border border-white/15 bg-navy-900/95 p-6 text-white shadow-2xl backdrop-blur-xl"
            >
              <div className="mb-3 flex items-center gap-2 text-electric-400">
                <Lock size={18} />
                <h2 className="text-sm font-semibold">Password-protected PDF</h2>
              </div>
              <p className="mb-4 text-xs text-white/70">
                Enter the password to open <span className="font-medium text-white">{fileName}</span>.
              </p>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Document password"
                autoFocus
                className="mb-3 w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-electric-400"
              />
              {passwordError && <p className="mb-3 text-xs text-rose-400">{passwordError}</p>}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl px-3 py-2 text-xs font-medium text-white/70 hover:bg-white/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-electric-500 px-4 py-2 text-xs font-semibold text-white hover:bg-electric-400"
                >
                  Unlock
                </button>
              </div>
            </form>
          </div>
        )}

        {!loading && error && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center text-white"
          >
            <p className="max-w-sm text-sm text-rose-300">{error}</p>
            <button
              onClick={onClose}
              className="rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
            >
              Back to PDF Library
            </button>
          </div>
        )}

        {!loading && !error && !passwordRequired && pdfDoc && (
          <div
            ref={contentRef}
            // w-max + min-w-full: centred when narrow, fully scrollable (no clipped left edge) when zoomed.
            className={`flex min-h-full w-max min-w-full flex-col items-center ${
              viewMode === 'continuous' ? 'gap-1.5 py-1' : 'justify-center'
            }`}
          >
            {pageNumbers.map((pageNum) => (
              <PdfPageCanvas
                key={pageNum}
                pdfDoc={pdfDoc}
                pageNumber={pageNum}
                baseWidth={baseWidth}
                zoom={zoom}
                rotation={rotation}
                themeFilter={themeFilter}
                isActive={pageNum === currentPage}
                onVisible={viewMode === 'continuous' ? setCurrentPage : undefined}
              />
            ))}
          </div>
        )}
      </div>

      {/* Transient Micro Page Counter (ONLY visible while scrolling, zero layout space) */}
      {!hudVisible && scrollPillVisible && numPages > 0 && (
        <div
          className="pointer-events-none fixed right-3 z-[155] rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-white/90 backdrop-blur-md transition-opacity duration-200"
          style={{ bottom: 'calc(0.85rem + env(safe-area-inset-bottom, 0px))' }}
        >
          {currentPage} / {numPages}
        </div>
      )}

      {/* Auto-Hiding Top Floating Glass Pill (NOT a persistent bar; tap canvas to toggle) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`fixed inset-x-3 z-[160] mx-auto flex max-w-2xl items-center justify-between gap-1.5 rounded-full border border-white/15 bg-navy-950/85 px-2.5 py-1.5 text-white shadow-2xl backdrop-blur-xl transition-all duration-200 ${
          hudVisible
            ? 'translate-y-0 opacity-100'
            : 'pointer-events-none -translate-y-6 opacity-0'
        }`}
        style={{ top: 'calc(0.65rem + env(safe-area-inset-top, 0px))' }}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <button
            onClick={onClose}
            aria-label="Close PDF reader"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-white/15 transition-colors"
          >
            <ArrowLeft size={16} />
          </button>
          <span
            title={fileName}
            className="truncate text-xs font-medium text-white/90 max-w-[130px] sm:max-w-[260px]"
          >
            {fileName}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            onClick={() => {
              setSearchOpen((v) => !v);
              setHudVisible(true);
            }}
            aria-label="Search in PDF"
            title="Search text"
            className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              searchOpen ? 'bg-electric-500 text-white' : 'hover:bg-white/15'
            }`}
          >
            <Search size={15} />
          </button>
          <button
            onClick={toggleBookmark}
            aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark page'}
            title={isBookmarked ? 'Remove bookmark' : 'Bookmark page'}
            className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
              isBookmarked ? 'text-amber-400 bg-amber-400/15' : 'hover:bg-white/15'
            }`}
          >
            <Bookmark size={15} fill={isBookmarked ? 'currentColor' : 'none'} />
          </button>
          <button
            onClick={cycleTheme}
            aria-label={`Reading theme: ${THEME_LABELS[theme]}`}
            title={`Theme: ${THEME_LABELS[theme]}`}
            className="flex h-8 items-center gap-1 rounded-full px-2 text-[11px] font-medium hover:bg-white/15 transition-colors"
          >
            <Eye size={14} />
            <span className="hidden sm:inline">{THEME_LABELS[theme]}</span>
          </button>
          <button
            onClick={() => {
              setSummaryOpen(false);
              setDrawerOpen(true);
              setHudVisible(true);
            }}
            aria-label="Outline and bookmarks"
            title="Contents & Bookmarks"
            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/15 transition-colors"
          >
            <List size={15} />
          </button>
          <button
            onClick={() => {
              setDrawerOpen(false);
              setSummaryOpen((v) => !v);
              setHudVisible(true);
            }}
            aria-label="AI PDF Summary"
            title="AI Summary (5/day)"
            className={`flex h-8 items-center gap-1 rounded-full px-2 text-[11px] font-semibold transition-colors ${
              summaryOpen ? 'bg-electric-500 text-white' : 'text-amber-300 hover:bg-amber-400/15'
            }`}
          >
            <Sparkles size={14} />
            <span className="hidden sm:inline">Summarize</span>
          </button>
          <button
            onClick={() => void handleAskAiCurrentPage()}
            aria-label="Ask AI about this page"
            title="Ask AI about this page"
            className="flex h-8 w-8 items-center justify-center rounded-full text-electric-300 hover:bg-electric-500/20 transition-colors"
          >
            <Bot size={15} />
          </button>
        </div>
      </div>

      {/* Floating Search Bar (only when search toggled) */}
      {searchOpen && (
        <form
          onSubmit={(e) => void runSearch(e)}
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-x-3 z-[165] mx-auto flex max-w-md items-center gap-1.5 rounded-2xl border border-white/15 bg-navy-950/92 px-3 py-2 text-white shadow-2xl backdrop-blur-xl"
          style={{ top: 'calc(3.85rem + env(safe-area-inset-top, 0px))' }}
        >
          <Search size={14} className="shrink-0 text-white/50" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find text in PDF…"
            autoFocus
            className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-white/45 outline-none"
          />
          {searching ? (
            <span className="text-[11px] text-white/60">Searching…</span>
          ) : searchMatches.length > 0 ? (
            <div className="flex items-center gap-1 text-[11px] tabular-nums text-white/80">
              <span>
                {searchMatchIdx + 1}/{searchMatches.length}
              </span>
              <button
                type="button"
                onClick={() => stepSearchMatch(-1)}
                aria-label="Previous match"
                className="rounded p-1 hover:bg-white/15"
              >
                <ChevronLeft size={13} />
              </button>
              <button
                type="button"
                onClick={() => stepSearchMatch(1)}
                aria-label="Next match"
                className="rounded p-1 hover:bg-white/15"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Close search"
            className="rounded-lg p-1 text-white/60 hover:bg-white/15 hover:text-white"
          >
            <X size={14} />
          </button>
        </form>
      )}

      {/* Auto-Hiding Bottom Floating Glass Pill */}
      {numPages > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`fixed inset-x-3 z-[160] mx-auto flex max-w-xl flex-col gap-2 rounded-2xl border border-white/15 bg-navy-950/85 px-3.5 py-2.5 text-white shadow-2xl backdrop-blur-xl transition-all duration-200 ${
            hudVisible
              ? 'translate-y-0 opacity-100'
              : 'pointer-events-none translate-y-8 opacity-0'
          }`}
          style={{ bottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
        >
          {/* Compact page scrubber */}
          <div className="flex items-center gap-2.5">
            <span className="shrink-0 text-[11px] font-semibold tabular-nums text-white/85">
              {currentPage} / {numPages}
            </span>
            <input
              type="range"
              min={1}
              max={numPages}
              value={currentPage}
              aria-label="Jump to page"
              onChange={(e) => {
                jumpToPage(Number(e.target.value));
                scheduleHudHide();
              }}
              className="h-1.5 flex-1 cursor-pointer accent-electric-500"
            />
          </div>

          {/* Compact zoom / layout / rotate / fullscreen controls */}
          <div className="flex items-center justify-between gap-1 text-xs">
            <div className="flex items-center gap-0.5">
              <button
                onClick={() => {
                  setZoom((z) => clampZoom(z - 0.2));
                  scheduleHudHide();
                }}
                aria-label="Zoom out"
                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/15"
              >
                <ZoomOut size={14} />
              </button>
              <button
                onClick={() => {
                  setZoom(1);
                  scheduleHudHide();
                }}
                title="Reset to Fit Width"
                className="rounded-lg px-2 py-1 text-[11px] font-semibold tabular-nums hover:bg-white/15"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                onClick={() => {
                  setZoom((z) => clampZoom(z + 0.2));
                  scheduleHudHide();
                }}
                aria-label="Zoom in"
                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/15"
              >
                <ZoomIn size={14} />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  setViewMode((m) => (m === 'continuous' ? 'single' : 'continuous'));
                  scheduleHudHide();
                }}
                title={viewMode === 'continuous' ? 'Switch to single-page mode' : 'Switch to continuous scroll'}
                className="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium hover:bg-white/15"
              >
                {viewMode === 'continuous' ? <ScrollText size={13} /> : <Columns2 size={13} />}
                <span>{viewMode === 'continuous' ? 'Scroll' : 'Page'}</span>
              </button>
              <button
                onClick={() => {
                  setRotation((r) => (r + 90) % 360);
                  scheduleHudHide();
                }}
                aria-label="Rotate 90 degrees"
                title="Rotate 90°"
                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/15"
              >
                <RotateCw size={14} />
              </button>
              <button
                onClick={() => void toggleFullscreen()}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/15"
              >
                {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adobe Acrobat-style AI PDF Summary Slide-Over Drawer (5/day quota, ±10 page smart window) */}
      <PdfSummaryDrawer
        open={summaryOpen}
        pdfDoc={pdfDoc}
        fileName={fileName}
        currentPage={currentPage}
        totalPages={numPages}
        onClose={() => setSummaryOpen(false)}
      />

      {/* Slide-over Outline & Bookmarks Drawer */}
      {drawerOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-y-0 right-0 z-[170] flex w-72 max-w-[85vw] flex-col border-l border-white/15 bg-navy-950/95 text-white shadow-2xl backdrop-blur-xl"
          style={{
            paddingTop: 'env(safe-area-inset-top, 0px)',
            paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          }}
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div className="flex gap-1 rounded-lg bg-white/10 p-0.5 text-xs">
              <button
                onClick={() => setDrawerTab('outline')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  drawerTab === 'outline' ? 'bg-electric-500 text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                Contents
              </button>
              <button
                onClick={() => setDrawerTab('bookmarks')}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  drawerTab === 'bookmarks' ? 'bg-electric-500 text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                Bookmarks ({bookmarks.length})
              </button>
            </div>
            <button
              onClick={() => setDrawerOpen(false)}
              aria-label="Close drawer"
              className="rounded-lg p-1.5 text-white/60 hover:bg-white/15 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3">
            {drawerTab === 'outline' ? (
              outline.length > 0 ? (
                <ul className="space-y-1">
                  {outline.map((entry, idx) => (
                    <li key={`${entry.pageNumber}-${idx}`}>
                      <button
                        onClick={() => {
                          jumpToPage(entry.pageNumber);
                          setDrawerOpen(false);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs hover:bg-white/10"
                      >
                        <span className="truncate text-white/90">{entry.title}</span>
                        <span className="shrink-0 tabular-nums text-white/50">p.{entry.pageNumber}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-2 py-6 text-center text-xs text-white/55">
                  This PDF has no embedded table of contents. Use the page scrubber or bookmarks to jump around.
                </p>
              )
            ) : bookmarks.length > 0 ? (
              <ul className="space-y-1">
                {bookmarks.map((pageNum) => (
                  <li key={pageNum}>
                    <button
                      onClick={() => {
                        jumpToPage(pageNum);
                        setDrawerOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-white/10"
                    >
                      <span className="flex items-center gap-2 text-white/90">
                        <Bookmark size={13} className="text-amber-400" fill="currentColor" />
                        Page {pageNum}
                      </span>
                      <span className="text-white/50">Jump →</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-2 py-6 text-center text-xs text-white/55">
                No bookmarks yet. Tap the bookmark icon on any page to save it here.
              </p>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
