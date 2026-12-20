import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { EditorSnapshot, ExportFormat } from '../types/editor';
import {
  canvasToBlob,
  formatFileSize,
  renderEditedCanvas,
} from '../utils/imageEngine';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  sourceImage: HTMLImageElement | null;
  snapshot: EditorSnapshot;
  defaultFilename: string;
  baseDimensions: { width: number; height: number };
  onExportSuccess: (message: string) => void;
}

const FORMAT_OPTIONS: { id: ExportFormat; label: string; ext: string; note: string }[] = [
  { id: 'image/jpeg', label: 'JPEG', ext: 'jpg', note: 'Best for photos & sharing' },
  { id: 'image/png', label: 'PNG', ext: 'png', note: 'Lossless with crisp text' },
  { id: 'image/webp', label: 'WebP', ext: 'webp', note: 'Compact modern web format' },
];

const SCALE_OPTIONS = [
  { id: 0.5, label: '0.5×' },
  { id: 1, label: '1×' },
  { id: 2, label: '2×' },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  sourceImage,
  snapshot,
  defaultFilename,
  baseDimensions,
  onExportSuccess,
}) => {
  const [filename, setFilename] = useState(defaultFilename);
  const [format, setFormat] = useState<ExportFormat>('image/jpeg');
  const [quality, setQuality] = useState(92);
  const [scale, setScale] = useState(1);
  const [estimatedSize, setEstimatedSize] = useState<string>('Calculating...');
  const [isExporting, setIsExporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const previewBlobRef = useRef<Blob | null>(null);

  useEffect(() => {
    if (open) {
      const cleanBase = defaultFilename.replace(/\.[^.]+$/, '');
      setFilename(`${cleanBase}-edited`);
      setCopied(false);
    }
  }, [open, defaultFilename]);

  const outW = Math.max(1, Math.round(baseDimensions.width * scale));
  const outH = Math.max(1, Math.round(baseDimensions.height * scale));
  const selectedFormat = FORMAT_OPTIONS.find((f) => f.id === format) ?? FORMAT_OPTIONS[0];

  // Re-estimate output blob size when settings change
  useEffect(() => {
    if (!open || !sourceImage) return;
    let cancelled = false;
    setEstimatedSize('Estimating...');

    const timer = window.setTimeout(async () => {
      try {
        const rendered = renderEditedCanvas(sourceImage, snapshot, {
          maxDimension: Math.max(outW, outH),
        });
        let target = rendered.canvas;
        if (target.width !== outW || target.height !== outH) {
          const scaled = document.createElement('canvas');
          scaled.width = outW;
          scaled.height = outH;
          const ctx = scaled.getContext('2d');
          if (ctx) {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(rendered.canvas, 0, 0, outW, outH);
            target = scaled;
          }
        }
        const blob = await canvasToBlob(target, format, quality / 100);
        if (!cancelled && blob) {
          previewBlobRef.current = blob;
          setEstimatedSize(formatFileSize(blob.size));
        }
      } catch {
        if (!cancelled) setEstimatedSize('Ready');
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, sourceImage, snapshot, format, quality, outW, outH]);

  if (!open) return null;

  const buildFullBlob = async (): Promise<Blob | null> => {
    if (!sourceImage) return null;
    const { canvas } = renderEditedCanvas(sourceImage, snapshot);
    let target = canvas;
    if (scale !== 1) {
      const scaled = document.createElement('canvas');
      scaled.width = Math.max(1, Math.round(canvas.width * scale));
      scaled.height = Math.max(1, Math.round(canvas.height * scale));
      const ctx = scaled.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
        target = scaled;
      }
    }
    return canvasToBlob(target, format, quality / 100);
  };

  const handleDownload = async () => {
    setIsExporting(true);
    try {
      const blob = await buildFullBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = (filename.trim() || 'photostudio-export').replace(/[^a-zA-Z0-9-_ ]/g, '');
      a.href = url;
      a.download = `${safeName}.${selectedFormat.ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onExportSuccess(`Exported ${safeName}.${selectedFormat.ext} (${formatFileSize(blob.size)})`);
      onClose();
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyClipboard = async () => {
    if (!sourceImage || !navigator.clipboard || typeof ClipboardItem === 'undefined') {
      return;
    }
    setIsExporting(true);
    try {
      const { canvas } = renderEditedCanvas(sourceImage, snapshot);
      const pngBlob = await canvasToBlob(canvas, 'image/png', 1);
      if (!pngBlob) return;
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      setCopied(true);
      onExportSuccess('Copied image to clipboard');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onExportSuccess('Clipboard copy is not available in this browser');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
    >
      <div
        className="w-full max-w-md rounded-xl bg-[#141416] border border-[#2A2A31] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#232328] flex items-center justify-between">
          <div>
            <h2 id="export-dialog-title" className="font-display text-base font-semibold text-[#F4F4F5]">
              Export Photograph
            </h2>
            <p className="text-xs text-[#8C8C96] mt-0.5 font-mono tabular-nums">
              {outW} × {outH} px · {estimatedSize}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="p-1.5 rounded-md text-[#9A9AA3] hover:text-[#F4F4F5] hover:bg-[#232328] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5">
          {/* Filename */}
          <div>
            <label htmlFor="export-filename" className="block text-xs font-medium text-[#D4D4D8] mb-1.5">
              File Name
            </label>
            <div className="flex items-center rounded-lg bg-[#0C0C0D] border border-[#2C2C33] focus-within:border-[#F2B705] overflow-hidden">
              <input
                id="export-filename"
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="flex-1 bg-transparent px-3 py-2 text-sm text-[#F4F4F5] focus:outline-none"
              />
              <span className="px-3 py-2 text-xs font-mono text-[#71717A] border-l border-[#232328] bg-[#101013]">
                .{selectedFormat.ext}
              </span>
            </div>
          </div>

          {/* Format */}
          <div>
            <span className="block text-xs font-medium text-[#D4D4D8] mb-2">Format</span>
            <div className="grid grid-cols-3 gap-2">
              {FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormat(opt.id)}
                  className={`py-2.5 px-2 rounded-lg border text-center transition-colors ${
                    format === opt.id
                      ? 'border-[#F2B705] bg-[#F2B705]/10 text-[#F2B705]'
                      : 'border-[#27272C] bg-[#0F0F11] text-[#D4D4D8] hover:border-[#3F3F46]'
                  }`}
                >
                  <span className="block text-xs font-semibold">{opt.label}</span>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-[#8C8C96]">{selectedFormat.note}</p>
          </div>

          {/* Scale */}
          <div>
            <span className="block text-xs font-medium text-[#D4D4D8] mb-2">Resolution Scale</span>
            <div className="grid grid-cols-3 gap-2">
              {SCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScale(opt.id)}
                  className={`py-2 px-2 rounded-lg border font-mono text-xs tabular-nums transition-colors ${
                    scale === opt.id
                      ? 'border-[#F2B705] bg-[#F2B705]/10 text-[#F2B705]'
                      : 'border-[#27272C] bg-[#0F0F11] text-[#D4D4D8] hover:border-[#3F3F46]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Quality slider */}
          {format !== 'image/png' && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-[#D4D4D8]">Compression Quality</span>
                <span className="font-mono text-xs tabular-nums text-[#F2B705]">{quality}%</span>
              </div>
              <div className="relative h-[22px] flex items-center">
                <div className="absolute inset-x-0 h-[2px] rounded-full bg-[#2A2A31]" />
                <div
                  className="absolute left-0 h-[2px] rounded-full bg-[#F2B705]"
                  style={{ width: `${((quality - 40) / 60) * 100}%` }}
                />
                <input
                  type="range"
                  min={40}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  aria-label="Export compression quality"
                  className="studio-range relative z-10"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-[#232328] flex items-center gap-2.5 bg-[#101012]">
          <button
            type="button"
            onClick={handleCopyClipboard}
            disabled={isExporting || !sourceImage}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[#2E2E35] text-xs font-medium text-[#E4E4E7] hover:bg-[#1E1E24] transition-colors disabled:opacity-40 whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#F2B705]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={isExporting || !sourceImage}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#F2B705] text-[#0C0C0D] text-xs font-semibold hover:bg-[#F7C734] transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            {isExporting ? 'Rendering...' : 'Download File'}
          </button>
        </div>
      </div>
    </div>
  );
};
