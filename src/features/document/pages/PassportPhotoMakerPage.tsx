import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Download, FileUp, Grid2x2, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { DocumentToolLayout } from '@/components/DocumentToolLayout';
import type { ToolArticleContent } from '@/components/ToolArticle';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ToastProvider';
import { getDocumentToolBySlug } from '@/data/documentToolsRegistry';
import { downloadBlob } from '@/features/document/logic/fileUtils';
import { formatBytes } from '@/hooks/useToolHistory';

const tool = getDocumentToolBySlug('passport-photo-maker')!;

interface PhotoPreset {
  id: string;
  label: string;
  sub: string;
  width: number;
  height: number;
  defaultKb: number;
}

const PRESETS: PhotoPreset[] = [
  { id: 'in-passport', label: 'India Passport / Exam', sub: '35 × 45 mm', width: 413, height: 531, defaultKb: 50 },
  { id: 'jee-nta', label: 'JEE / NTA / EAMCET', sub: '3.5 × 4.5 cm', width: 413, height: 531, defaultKb: 100 },
  { id: 'us-visa', label: 'US / Visa Square', sub: '2 × 2 inch', width: 600, height: 600, defaultKb: 150 },
  { id: 'pan-card', label: 'PAN / Aadhaar', sub: '2.5 × 3.5 cm', width: 295, height: 413, defaultKb: 40 },
  { id: 'signature', label: 'Exam Signature', sub: '3.5 × 1.5 cm', width: 413, height: 177, defaultKb: 25 },
];

const BG_SWATCHES = [
  { label: 'Pure White', hex: '#ffffff' },
  { label: 'Light Blue', hex: '#e6f2ff' },
  { label: 'Soft Gray', hex: '#f1f5f9' },
];

const KB_PRESETS = [20, 50, 100, 200];

const article: ToolArticleContent = {
  intro:
    'Crop, frame, and compress any portrait into an exact passport or Indian competitive exam photo (JEE Main, AP EAMCET, BITSAT, UPSC, SSC, PAN) — or export a ready-to-print 4×6 sheet with 8 photos, entirely in your browser.',
  whyItMatters:
    'Exam portals reject photos that exceed strict KB limits (like 50 KB or 100 KB) or wrong aspect ratios. Binary-search JPEG compression hits under your target KB automatically without uploading your photo to any server.',
  howItWorks: [
    'Upload a clear, front-facing portrait photo from your phone or computer.',
    'Select a preset (India Passport, JEE/NTA, US Visa, PAN, or Signature) and adjust zoom/position inside the guide.',
    'Pick your target file size (20 KB, 50 KB, 100 KB, 200 KB, or custom KB) — compression runs automatically.',
    'Download a single portal-ready JPG or a 300 DPI 4×6 inch sheet with 8 tiled copies for printing.',
  ],
  examples: [
    { title: 'JEE Main / NTA upload', body: 'Choose JEE / NTA / EAMCET preset with 100 KB target to get a 413×531 px JPG under 100 KB.' },
    { title: '₹10 local studio print', body: 'Download the 4×6 Print Sheet (8 photos) and print it on standard 4×6 glossy paper.' },
  ],
  mistakes: [
    'Using heavy shadows behind your head — shoot facing a window against a plain light wall.',
    'Setting an unrealistically tiny KB target (under 10 KB) on high-res photos, which introduces JPEG artifacts.',
  ],
  tips: [
    'Keep eyes aligned near the upper third of the dashed framing guide.',
    'Everything runs locally on your device — your ID photo is never uploaded anywhere.',
  ],
  faqs: [
    {
      question: 'Does this upload my photo to any server?',
      answer: 'Never. Cropping, exact-KB compression, and 4×6 print sheet generation all run locally in your browser canvas.',
    },
    {
      question: 'How does the exact-KB compressor work?',
      answer: 'It runs a fast binary search over JPEG quality levels so the exported file lands cleanly under your chosen KB limit at the highest possible sharpness.',
    },
  ],
  related: [
    { label: 'Image Compressor', href: '/document-tools/image-compressor' },
    { label: 'Image Resizer', href: '/document-tools/image-resizer' },
    { label: 'Image Cropper', href: '/document-tools/image-cropper' },
  ],
};

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
  });
}

async function compressCanvasToTargetKb(
  canvas: HTMLCanvasElement,
  targetKb: number
): Promise<{ blob: Blob; quality: number } | null> {
  const maxBytes = Math.max(8, targetKb) * 1024;
  // Fast path: check high quality first.
  const high = await canvasToJpegBlob(canvas, 0.94);
  if (!high) return null;
  if (high.size <= maxBytes) return { blob: high, quality: 0.94 };

  let lowQ = 0.12;
  let highQ = 0.94;
  let bestBlob: Blob = high;
  let bestQ = 0.12;

  for (let i = 0; i < 7; i += 1) {
    const mid = (lowQ + highQ) / 2;
    const candidate = await canvasToJpegBlob(canvas, mid);
    if (!candidate) break;
    if (candidate.size <= maxBytes) {
      bestBlob = candidate;
      bestQ = mid;
      lowQ = mid;
    } else {
      highQ = mid;
      if (bestBlob.size > maxBytes && candidate.size < bestBlob.size) {
        bestBlob = candidate;
        bestQ = mid;
      }
    }
  }

  return { blob: bestBlob, quality: Math.round(bestQ * 100) / 100 };
}

export default function PassportPhotoMakerPage() {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const outputCanvasRef = useRef<HTMLCanvasElement>(null);

  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [sourceName, setSourceName] = useState('passport-photo');
  const [preset, setPreset] = useState<PhotoPreset>(PRESETS[0]);
  const [targetKb, setTargetKb] = useState<number>(PRESETS[0].defaultKb);
  const [zoom, setZoom] = useState<number>(1.05);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [bgColor, setBgColor] = useState<string>('#ffffff');
  const [addBorder, setAddBorder] = useState<boolean>(true);
  const [showGuide, setShowGuide] = useState<boolean>(true);

  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [usedQuality, setUsedQuality] = useState<number>(0.92);
  const [processing, setProcessing] = useState<boolean>(false);

  function handleFile(file: File) {
    if (!file.type.startsWith('image/')) {
      showToast('Please select an image file (JPG, PNG, or WEBP).', 'error');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setImgEl(img);
      setSourceName(file.name.replace(/\.[^.]+$/, '') || 'passport-photo');
      setZoom(1.05);
      setOffsetX(0);
      setOffsetY(0);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast('Could not read that image file.', 'error');
    };
    img.src = url;
  }

  const renderPassportCanvas = useCallback(async () => {
    const canvas = outputCanvasRef.current;
    if (!canvas || !imgEl) return;

    canvas.width = preset.width;
    canvas.height = preset.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, preset.width, preset.height);

    // Cover-fit image inside target dimensions, then apply user zoom & pan.
    const coverScale = Math.max(preset.width / imgEl.naturalWidth, preset.height / imgEl.naturalHeight);
    const drawW = imgEl.naturalWidth * coverScale * zoom;
    const drawH = imgEl.naturalHeight * coverScale * zoom;
    const dx = (preset.width - drawW) / 2 + (offsetX / 100) * preset.width * 0.45;
    const dy = (preset.height - drawH) / 2 + (offsetY / 100) * preset.height * 0.45;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imgEl, dx, dy, drawW, drawH);

    if (addBorder) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, preset.width - 2, preset.height - 2);
    }

    setProcessing(true);
    try {
      const result = await compressCanvasToTargetKb(canvas, targetKb);
      if (result) {
        setCompressedBlob(result.blob);
        setUsedQuality(result.quality);
      }
    } finally {
      setProcessing(false);
    }
  }, [imgEl, preset, zoom, offsetX, offsetY, bgColor, addBorder, targetKb]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void renderPassportCanvas();
    }, 90);
    return () => window.clearTimeout(t);
  }, [renderPassportCanvas]);

  function handleDownloadSingle() {
    if (!compressedBlob) return;
    downloadBlob(compressedBlob, `${sourceName}-${preset.id}-${targetKb}kb.jpg`);
    showToast('Passport photo downloaded');
  }

  async function handleDownloadPrintSheet() {
    const srcCanvas = outputCanvasRef.current;
    if (!srcCanvas || !imgEl) return;

    // 4×6 inch sheet at 300 DPI = 1200 × 1800 px (2 columns × 4 rows = 8 photos)
    const sheet = document.createElement('canvas');
    sheet.width = 1800;
    sheet.height = 1200;
    const ctx = sheet.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, sheet.width, sheet.height);

    const cols = 4;
    const rows = 2;
    const gap = 26;
    const cellW = Math.min(413, Math.floor((sheet.width - gap * (cols + 1)) / cols));
    const cellH = Math.round((cellW * preset.height) / preset.width);
    const totalW = cols * cellW + (cols - 1) * gap;
    const totalH = rows * cellH + (rows - 1) * gap;
    const startX = Math.floor((sheet.width - totalW) / 2);
    const startY = Math.floor((sheet.height - totalH) / 2);

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = startX + c * (cellW + gap);
        const y = startY + r * (cellH + gap);
        ctx.drawImage(srcCanvas, x, y, cellW, cellH);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, cellW, cellH);
      }
    }

    const blob = await canvasToJpegBlob(sheet, 0.95);
    if (!blob) return;
    downloadBlob(blob, `${sourceName}-4x6-sheet-8photos.jpg`);
    showToast('4×6 print sheet (8 photos) downloaded');
  }

  const meetsTarget = compressedBlob ? compressedBlob.size <= targetKb * 1024 : false;

  return (
    <DocumentToolLayout
      toolName={tool.name}
      tagline={tool.tagline}
      description={tool.description}
      path="/document-tools/passport-photo-maker"
      icon={Camera}
      breadcrumb={{ label: 'Passport Photo' }}
      toolSlug={tool.slug}
      showHistory={false}
      article={article}
    >
      <div className="space-y-4">
        {/* Preset selector pills */}
        <Card>
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-navy-500 dark:text-ink-400">
            1. Choose Photo Size Preset
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPreset(p);
                  setTargetKb(p.defaultKb);
                }}
                className={`rounded-xl border px-3 py-2 text-left transition-all ${
                  preset.id === p.id
                    ? 'border-[#168cff] bg-[#168cff]/12 text-[#0878ed] dark:text-[#3ba0ff]'
                    : 'border-navy-200/70 dark:border-white/10 hover:border-[#168cff]/50'
                }`}
              >
                <p className="truncate text-xs font-semibold">{p.label}</p>
                <p className="text-[10px] text-navy-500 dark:text-ink-400">{p.sub}</p>
              </button>
            ))}
          </div>
        </Card>

        {!imgEl ? (
          <Card>
            <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-navy-200 p-8 text-center dark:border-white/15">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2699ff] to-[#0878ed] text-white shadow-lg">
                <Camera size={22} />
              </div>
              <h2 className="text-base font-semibold text-navy-900 dark:text-ink-100">
                Upload Portrait for Passport Photo &amp; KB Compressor
              </h2>
              <p className="mt-1 max-w-md text-xs text-navy-500 dark:text-ink-400">
                Auto-crops to {preset.sub} ({preset.width}×{preset.height} px) and compresses cleanly under {targetKb} KB on your device.
              </p>
              <Button
                className="mt-4"
                icon={<FileUp size={15} />}
                onClick={() => fileInputRef.current?.click()}
              >
                Choose Photo
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFile(f);
                  e.target.value = '';
                }}
              />
            </div>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Live Preview */}
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-navy-700 dark:text-ink-200">
                  Live Preview ({preset.width} × {preset.height} px)
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-navy-500 dark:text-ink-400">
                  <input
                    type="checkbox"
                    checked={showGuide}
                    onChange={(e) => setShowGuide(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#168cff]"
                  />
                  Face guide
                </label>
              </div>

              <div className="relative mx-auto flex w-fit items-center justify-center overflow-hidden rounded-xl border border-navy-200 bg-navy-100/50 p-2 dark:border-white/15 dark:bg-black/30">
                <canvas
                  ref={outputCanvasRef}
                  className="max-h-[300px] w-auto rounded-md shadow-md"
                />
                {showGuide && preset.id !== 'signature' && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-4 flex flex-col items-center justify-center"
                  >
                    <div className="h-[52%] w-[56%] rounded-full border-2 border-dashed border-[#168cff]/70" />
                    <div className="mt-1.5 h-[22%] w-[82%] rounded-t-full border-t-2 border-dashed border-[#168cff]/50" />
                  </div>
                )}
              </div>

              {/* Output size badge */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-navy-50 px-3 py-2 text-xs dark:bg-white/6">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2
                    size={15}
                    className={meetsTarget ? 'text-emerald-500' : 'text-amber-500'}
                  />
                  <span className="font-semibold">
                    {processing ? 'Compressing…' : compressedBlob ? formatBytes(compressedBlob.size) : '—'}
                  </span>
                  <span className="text-navy-500 dark:text-ink-400">
                    (target ≤ {targetKb} KB · Q{Math.round(usedQuality * 100)}%)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[11px] font-semibold text-[#168cff] hover:underline"
                >
                  Change photo
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                    e.target.value = '';
                  }}
                />
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  icon={<Download size={15} />}
                  onClick={handleDownloadSingle}
                  disabled={!compressedBlob || processing}
                >
                  Download Single JPG
                </Button>
                <Button
                  variant="outline"
                  icon={<Grid2x2 size={15} />}
                  onClick={() => void handleDownloadPrintSheet()}
                  disabled={!compressedBlob || processing}
                >
                  4×6 Sheet (8 Photos)
                </Button>
              </div>
            </Card>

            {/* Controls */}
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                  <SlidersHorizontal size={14} className="text-[#168cff]" />
                  Framing &amp; Target KB
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1.05);
                    setOffsetX(0);
                    setOffsetY(0);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-navy-500 hover:text-[#168cff] dark:text-ink-400"
                >
                  <RotateCcw size={12} /> Reset
                </button>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-medium">Target Max Size (KB)</span>
                    <span className="font-semibold text-[#168cff]">{targetKb} KB</span>
                  </div>
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {KB_PRESETS.map((kb) => (
                      <button
                        key={kb}
                        type="button"
                        onClick={() => setTargetKb(kb)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          targetKb === kb
                            ? 'bg-[#168cff] text-white'
                            : 'bg-navy-100 text-navy-600 hover:bg-navy-200 dark:bg-white/10 dark:text-ink-300'
                        }`}
                      >
                        ≤ {kb} KB
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={300}
                    step={5}
                    value={targetKb}
                    onChange={(e) => setTargetKb(Number(e.target.value))}
                    className="w-full accent-[#168cff]"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between">
                    <span className="font-medium">Zoom</span>
                    <span>{Math.round(zoom * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={2.4}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="w-full accent-[#168cff]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium">Pan Left / Right</span>
                      <span>{offsetX}%</span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={offsetX}
                      onChange={(e) => setOffsetX(Number(e.target.value))}
                      className="w-full accent-[#168cff]"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span className="font-medium">Pan Up / Down</span>
                      <span>{offsetY}%</span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={offsetY}
                      onChange={(e) => setOffsetY(Number(e.target.value))}
                      className="w-full accent-[#168cff]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="font-medium">Backdrop fill</span>
                  <div className="flex items-center gap-2">
                    {BG_SWATCHES.map((s) => (
                      <button
                        key={s.hex}
                        type="button"
                        title={s.label}
                        onClick={() => setBgColor(s.hex)}
                        className={`h-6 w-6 rounded-full border-2 ${
                          bgColor === s.hex ? 'border-[#168cff] scale-110' : 'border-navy-300'
                        }`}
                        style={{ backgroundColor: s.hex }}
                      />
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between pt-1">
                  <span className="font-medium">Subtle cutting border</span>
                  <input
                    type="checkbox"
                    checked={addBorder}
                    onChange={(e) => setAddBorder(e.target.checked)}
                    className="h-4 w-4 accent-[#168cff]"
                  />
                </label>
              </div>
            </Card>
          </div>
        )}
      </div>
    </DocumentToolLayout>
  );
}
