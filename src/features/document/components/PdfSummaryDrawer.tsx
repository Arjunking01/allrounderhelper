import { copyToClipboard } from '@/lib/clipboard';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bot, Check, Copy, Sparkles, Square, X } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useAISettings } from '@/features/ai/logic/useAISettings';
import { sendWithFailover } from '@/features/ai/logic/providerOrchestrator';
import { MarkdownRenderer } from '@/features/ai/components/MarkdownRenderer';
import { buildAskAiAboutTextState } from '@/features/document/logic/aiHandoff';
import {
  buildPdfSummaryMessages,
  canRunPdfSummary,
  computeSummaryPageRange,
  consumePdfSummaryQuota,
  DAILY_PDF_SUMMARY_LIMIT,
  extractPdfTextRange,
  getDefaultSummaryScope,
  LARGE_PDF_PAGE_THRESHOLD,
  msUntilNextLocalMidnight,
  readPdfSummaryQuota,
  type PdfSummaryScope,
} from '@/features/document/logic/pdfSummaryEngine';

interface PdfSummaryDrawerProps {
  open: boolean;
  pdfDoc: PDFDocumentProxy | null;
  fileName: string;
  currentPage: number;
  totalPages: number;
  onClose: () => void;
}

interface CachedSummary {
  content: string;
  providerName: string;
  rangeLabel: string;
  truncated: boolean;
}

export function PdfSummaryDrawer({
  open,
  pdfDoc,
  fileName,
  currentPage,
  totalPages,
  onClose,
}: PdfSummaryDrawerProps) {
  const navigate = useNavigate();
  const { settings } = useAISettings();

  const isLargePdf = totalPages > LARGE_PDF_PAGE_THRESHOLD;
  const [scope, setScope] = useState<PdfSummaryScope>(() => getDefaultSummaryScope(totalPages));
  const [quotaUsed, setQuotaUsed] = useState<number>(() => readPdfSummaryQuota().used);

  const [generating, setGenerating] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [streamedText, setStreamedText] = useState('');
  const [providerName, setProviderName] = useState<string | null>(null);
  const [wasTruncated, setWasTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // In-session cache so reopening the same PDF + page range never burns another daily credit.
  const cacheRef = useRef<Map<string, CachedSummary>>(new Map());
  const abortRef = useRef<AbortController | null>(null);
  // Range that the visible summary belongs to; the live range moves as the user scrolls.
  const [shownLabel, setShownLabel] = useState('');

  // Reset scope sensibly when a different PDF opens.
  useEffect(() => {
    setScope(getDefaultSummaryScope(totalPages));
    setStreamedText('');
    setProviderName(null);
    setError(null);
  }, [fileName, totalPages]);

  // Keep daily quota in sync across local midnight rollover.
  useEffect(() => {
    setQuotaUsed(readPdfSummaryQuota().used);
    const timer = window.setTimeout(() => {
      setQuotaUsed(readPdfSummaryQuota().used);
    }, msUntilNextLocalMidnight());
    return () => window.clearTimeout(timer);
  }, [open, quotaUsed]);

  // Closing the drawer cancels the request (the component stays mounted while closed).
  useEffect(() => {
    if (open || !abortRef.current) return;
    abortRef.current.abort();
    abortRef.current = null;
    setGenerating(false);
    setExtracting(false);
    setStreamedText('');
  }, [open]);

  // Abort in-flight stream on unmount.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const range = useMemo(
    () => computeSummaryPageRange(scope, currentPage, totalPages),
    [scope, currentPage, totalPages]
  );

  const cacheKey = `${fileName}::${range.startPage}-${range.endPage}`;
  const cachedForCurrentRange = cacheRef.current.get(cacheKey);
  const remaining = Math.max(0, DAILY_PDF_SUMMARY_LIMIT - quotaUsed);

  // Load cached summary automatically when switching back to an already-summarized range.
  useEffect(() => {
    if (!open || generating) return;
    if (cachedForCurrentRange) {
      setStreamedText(cachedForCurrentRange.content);
      setProviderName(cachedForCurrentRange.providerName);
      setWasTruncated(cachedForCurrentRange.truncated);
      setShownLabel(cachedForCurrentRange.rangeLabel);
      setError(null);
    }
  }, [open, generating, cachedForCurrentRange]);

  if (!open) return null;

  const scopeOptions: { id: PdfSummaryScope; label: string }[] = isLargePdf
    ? [
        { id: 'window', label: `Around p.${currentPage} (±10)` },
        { id: 'current', label: `Page ${currentPage} only` },
        { id: 'first20', label: 'First 20 pages' },
      ]
    : [
        { id: 'full', label: `Full PDF (1–${totalPages})` },
        { id: 'window', label: `Around p.${currentPage} (±10)` },
        { id: 'current', label: `Page ${currentPage} only` },
      ];

  async function handleGenerate() {
    if (!pdfDoc || generating) return;
    if (!canRunPdfSummary()) {
      setQuotaUsed(readPdfSummaryQuota().used);
      setError(`Daily limit reached (${DAILY_PDF_SUMMARY_LIMIT}/${DAILY_PDF_SUMMARY_LIMIT} PDF summaries today). Resets at midnight.`);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setError(null);
    setStreamedText('');
    setProviderName(null);
    setWasTruncated(false);
    setExtracting(true);
    setGenerating(true);
    setShownLabel(range.label);

    try {
      const extracted = await extractPdfTextRange(pdfDoc, range.startPage, range.endPage);
      if (controller.signal.aborted) return;
      setExtracting(false);

      if (!extracted.text || extracted.pagesWithText === 0) {
        setError(
          'No selectable text found in these pages (this PDF may be scanned images). Try the OCR Text Extraction tool first.'
        );
        return;
      }

      setWasTruncated(extracted.truncated);
      const messages = buildPdfSummaryMessages(fileName, extracted, totalPages);

      let accumulated = '';
      const orchestrated = await sendWithFailover(
        messages,
        settings,
        (chunk) => {
          if (controller.signal.aborted) return;
          if (chunk.reset) {
            // Retry or provider failover: drop the abandoned attempt's partial text.
            accumulated = '';
            setStreamedText('');
          }
          if (chunk.delta) {
            accumulated += chunk.delta;
            setStreamedText(accumulated);
          }
        },
        controller.signal,
        45_000,
        {
          userText: `Summarize PDF ${fileName} ${range.label}`,
          hasDocumentAttachment: true,
        }
      );

      if (controller.signal.aborted) return;

      const finalText = (orchestrated.result.content || accumulated).trim();
      // A partial answer that ended in an error is shown, but never costs a daily credit.
      if (orchestrated.result.finishReason === 'error' || orchestrated.result.finishReason === 'cancelled' || !finalText) {
        setError(orchestrated.result.error?.message || 'AI summary failed. Please try again.');
        return;
      }

      // Consume 1 of the 5 daily summary credits ONLY on actual success.
      const updatedQuota = consumePdfSummaryQuota();
      setQuotaUsed(updatedQuota.used);
      setStreamedText(finalText);
      setProviderName(orchestrated.providerName);

      cacheRef.current.set(cacheKey, {
        content: finalText,
        providerName: orchestrated.providerName,
        rangeLabel: range.label,
        truncated: extracted.truncated,
      });
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Could not generate summary right now.');
      }
    } finally {
      // A stopped run must not reset the state of a newer one.
      if (abortRef.current === controller) {
        setExtracting(false);
        setGenerating(false);
      }
    }
  }

  function handleStop() {
    abortRef.current?.abort();
    setGenerating(false);
    setExtracting(false);
  }

  async function handleCopy() {
    if (!streamedText) return;
    try {
      const ok = await copyToClipboard(streamedText); if (!ok) throw new Error('copy-failed');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure.
    }
  }

  function handleAskFollowUp() {
    if (!streamedText) return;
    navigate('/ai-assistant', {
      state: buildAskAiAboutTextState(
        `Summary of ${fileName} (${shownLabel}):\n\n${streamedText}`,
        `${fileName} (${shownLabel})`
      ),
    });
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="dark fixed inset-y-0 right-0 z-[175] flex w-[92vw] max-w-md flex-col border-l border-white/15 bg-navy-950/96 text-white shadow-2xl backdrop-blur-xl"
      style={{
        paddingTop: 'env(safe-area-inset-top, 0px)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
      role="dialog"
      aria-label="AI PDF Summary"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg gradient-brand text-white">
            <Sparkles size={14} />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold leading-tight">AI PDF Summary</h2>
            <p className="truncate text-[11px] text-white/55">{range.label} of {totalPages}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
              remaining === 0
                ? 'bg-rose-500/20 text-rose-300'
                : remaining === 1
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-electric-500/20 text-electric-300'
            }`}
          >
            {remaining}/{DAILY_PDF_SUMMARY_LIMIT} left today
          </span>
          <button
            onClick={onClose}
            aria-label="Close AI Summary"
            className="rounded-lg p-1.5 text-white/60 hover:bg-white/15 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Scope controls */}
      <div className="border-b border-white/10 px-4 py-3 space-y-2.5">
        {isLargePdf && (
          <p className="rounded-xl bg-electric-500/12 px-3 py-2 text-[11px] leading-relaxed text-electric-200">
            Large PDF ({totalPages} pages) detected — auto-selected <strong>{range.label}</strong> (±10 pages around your reading position) for fast, focused summarization.
          </p>
        )}

        <div className="flex flex-wrap gap-1.5">
          {scopeOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={generating}
              onClick={() => setScope(opt.id)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                scope === opt.id
                  ? 'bg-electric-500 text-white'
                  : 'bg-white/8 text-white/75 hover:bg-white/15'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {generating ? (
            <button
              type="button"
              onClick={handleStop}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/30 transition-colors"
            >
              <Square size={13} />
              Stop generating
            </button>
          ) : (
            <button
              type="button"
              disabled={remaining === 0 || !pdfDoc}
              onClick={() => void handleGenerate()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl gradient-brand px-3 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110 transition-all disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Sparkles size={13} />
              {cachedForCurrentRange
                ? `Re-summarize ${range.label}`
                : `Summarize ${range.label}`}
            </button>
          )}
        </div>
      </div>

      {/* Summary output area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 text-xs leading-relaxed text-white/90">
        {extracting && (
          <div className="flex items-center gap-2.5 py-6 text-white/70">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-electric-400" />
            <span>Extracting text from {range.label}…</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/12 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {!extracting && !error && !streamedText && (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-white/55">
            <Sparkles size={24} className="text-electric-400/70" />
            <p className="max-w-xs text-xs">
              {remaining === 0
                ? `You've used all ${DAILY_PDF_SUMMARY_LIMIT} PDF summaries for today. Your quota resets automatically at midnight.`
                : `Tap Summarize above to generate an Acrobat-style overview, key takeaways with page citations, and self-check questions for ${range.label}.`}
            </p>
          </div>
        )}

        {streamedText && (
          <div className="space-y-3">
            {wasTruncated && (
              <p className="rounded-lg bg-amber-500/15 px-2.5 py-1.5 text-[11px] text-amber-200">
                Long excerpt was trimmed to fit the AI summary window. Narrow to Current Page for full detail on a specific page.
              </p>
            )}
            <div className="prose-invert text-xs leading-relaxed">
              <MarkdownRenderer source={streamedText} />
            </div>
            {providerName && !generating && (
              <p className="pt-2 text-[10px] text-white/45">
                Summarized via {providerName} • {shownLabel}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Footer actions */}
      {streamedText && !generating && (
        <div className="flex items-center gap-2 border-t border-white/10 px-4 py-3">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15 transition-colors"
          >
            {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleAskFollowUp}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-electric-500/20 px-3 py-2 text-xs font-semibold text-electric-200 hover:bg-electric-500/30 transition-colors"
          >
            <Bot size={14} />
            Ask follow-up in AI Assistant
          </button>
        </div>
      )}
    </div>
  );
}
