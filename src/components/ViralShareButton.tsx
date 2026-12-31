import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { clsx } from '@/lib/utils/clsx';

interface ViralShareButtonProps {
  title: string;
  text: string;
  url?: string;
  label?: string;
  className?: string;
}

/**
 * 1-tap Product-Led Growth share button. Uses the native mobile Share Sheet
 * (WhatsApp/Instagram/Telegram) when available, and gracefully falls back to
 * WhatsApp direct share + clipboard copy on desktop browsers.
 */
export function ViralShareButton({
  title,
  text,
  url = 'https://allrounderhelper.vercel.app',
  label = 'Share on WhatsApp',
  className,
}: ViralShareButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    const fullText = `${text}\n${url}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (err) {
        // User cancelled native share sheet — do not open fallback popup
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fullText);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      }
    } catch {
      // Clipboard unavailable — fall through to WhatsApp link
    }

    const waUrl = `https://wa.me/?text=${encodeURIComponent(fullText)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }

  return (
    <button
      type="button"
      onClick={handleShare}
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-all hover:bg-emerald-500/20 active:scale-[0.98] dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300 dark:hover:bg-emerald-400/20',
        className
      )}
    >
      {copied ? <Check size={13} /> : <Share2 size={13} />}
      <span>{copied ? 'Copied & Opening WhatsApp' : label}</span>
    </button>
  );
}
