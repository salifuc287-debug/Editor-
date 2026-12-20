import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Columns2,
  Maximize2,
  RotateCcw,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CropRect,
  DrawPoint,
  DrawStroke,
  EditorSnapshot,
  TextLayer,
  ToolId,
} from '../types/editor';
import { PhotoRect } from '../utils/imageEngine';

interface CanvasStageProps {
  editedCanvas: HTMLCanvasElement | null;
  originalCanvas: HTMLCanvasElement | null;
  renderVersion: number;
  photoRect: PhotoRect | null;
  outputDimensions: { width: number; height: number };
  activeTool: ToolId;
  snapshot: EditorSnapshot;
  compareMode: boolean;
  onToggleCompare: () => void;
  showOriginalHold: boolean;
  zoom: number; // 0 = fit, or positive scale factor (e.g. 0.5, 1, 1.5, 2)
  onZoomChange: (zoom: number) => void;
  // Crop props
  pendingCrop: CropRect | null;
  cropAspect: number | null;
  onPendingCropChange: (crop: CropRect) => void;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
  // Text props
  selectedTextId: string | null;
  onSelectText: (id: string | null) => void;
  onMoveText: (id: string, x: number, y: number) => void;
  onCommitTextMove: () => void;
  // Draw props
  drawTool: DrawStroke['tool'];
  drawColor: string;
  drawSize: number;
  drawOpacity: number;
  onAddStroke: (stroke: DrawStroke) => void;
  // File drop & reset
  onFileDrop: (file: File) => void;
  onResetAll: () => void;
  hasChanges: boolean;
  isLoading: boolean;
  imageName: string;
}

type DragHandle =
  | 'move'
  | 'nw'
  | 'ne'
  | 'sw'
  | 'se'
  | 'n'
  | 's'
  | 'e'
  | 'w';

const MIN_CROP = 0.08;

export const CanvasStage: React.FC<CanvasStageProps> = ({
  editedCanvas,
  originalCanvas,
  renderVersion,
  photoRect,
  outputDimensions,
  activeTool,
  snapshot,
  compareMode,
  onToggleCompare,
  showOriginalHold,
  zoom,
  onZoomChange,
  pendingCrop,
  cropAspect,
  onPendingCropChange,
  onApplyCrop,
  onCancelCrop,
  selectedTextId,
  onSelectText,
  onMoveText,
  onCommitTextMove,
  drawTool,
  drawColor,
  drawSize,
  drawOpacity,
  onAddStroke,
  onFileDrop,
  onResetAll,
  hasChanges,
  isLoading,
  imageName,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const liveStrokeCanvasRef = useRef<HTMLCanvasElement>(null);

  const [containerSize, setContainerSize] = useState({ width: 900, height: 600 });
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [splitPct, setSplitPct] = useState(50);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);

  const cropDragRef = useRef<{
    handle: DragHandle;
    startX: number;
    startY: number;
    startCrop: CropRect;
    stageW: number;
    stageH: number;
  } | null>(null);

  const textDragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const drawPointsRef = useRef<DrawPoint[]>([]);
  const isDrawingRef = useRef(false);

  // Measure available stage space
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        setContainerSize({ width, height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Draw the rendered edited (or original) canvas onto the display canvas
  useEffect(() => {
    const dest = displayCanvasRef.current;
    const src = showOriginalHold && originalCanvas ? originalCanvas : editedCanvas;
    if (!dest || !src) return;
    dest.width = src.width;
    dest.height = src.height;
    const ctx = dest.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, dest.width, dest.height);
    ctx.drawImage(src, 0, 0);
  }, [editedCanvas, originalCanvas, showOriginalHold, renderVersion]);

  // Compute displayed CSS dimensions preserving aspect ratio
  const padX = 56;
  const padY = 88;
  const canvasW = editedCanvas?.width ?? 1;
  const canvasH = editedCanvas?.height ?? 1;
  const fitScale = Math.min(
    Math.max(100, containerSize.width - padX) / canvasW,
    Math.max(100, containerSize.height - padY) / canvasH,
    1
  );
  const activeScale = zoom === 0 ? fitScale : fitScale * zoom;
  const displayW = Math.max(1, Math.round(canvasW * activeScale));
  const displayH = Math.max(1, Math.round(canvasH * activeScale));

  const effectiveZoomPct = Math.round(
    (displayW / Math.max(1, outputDimensions.width)) * 100
  );

  // Compute normalized inner photo rect inside the displayed box
  const innerPhotoStyle = photoRect
    ? {
        left: `${(photoRect.x / photoRect.canvasWidth) * 100}%`,
        top: `${(photoRect.y / photoRect.canvasHeight) * 100}%`,
        width: `${(photoRect.width / photoRect.canvasWidth) * 100}%`,
        height: `${(photoRect.height / photoRect.canvasHeight) * 100}%`,
      }
    : { left: '0%', top: '0%', width: '100%', height: '100%' };

  // --- Split comparison dragging ---
  useEffect(() => {
    if (!isDraggingSplit) return;
    const handleMove = (e: PointerEvent) => {
      const rect = displayCanvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      setSplitPct(Math.max(2, Math.min(98, pct)));
    };
    const handleUp = () => setIsDraggingSplit(false);
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [isDraggingSplit]);

  // --- Crop dragging ---
  const startCropDrag = (e: React.PointerEvent, handle: DragHandle) => {
    e.preventDefault();
    e.stopPropagation();
    if (!pendingCrop) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    cropDragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startCrop: { ...pendingCrop },
      stageW: displayW,
      stageH: displayH,
    };
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = cropDragRef.current;
      if (!drag) return;
      const dx = (e.clientX - drag.startX) / Math.max(1, drag.stageW);
      const dy = (e.clientY - drag.startY) / Math.max(1, drag.stageH);
      const s = drag.startCrop;
      let { x, y, width, height } = s;

      if (drag.handle === 'move') {
        x = Math.max(0, Math.min(1 - width, s.x + dx));
        y = Math.max(0, Math.min(1 - height, s.y + dy));
        onPendingCropChange({ x, y, width, height });
        return;
      }

      let left = s.x;
      let right = s.x + s.width;
      let top = s.y;
      let bottom = s.y + s.height;

      if (drag.handle.includes('w')) left = Math.max(0, Math.min(right - MIN_CROP, left + dx));
      if (drag.handle.includes('e')) right = Math.min(1, Math.max(left + MIN_CROP, right + dx));
      if (drag.handle.includes('n')) top = Math.max(0, Math.min(bottom - MIN_CROP, top + dy));
      if (drag.handle.includes('s')) bottom = Math.min(1, Math.max(top + MIN_CROP, bottom + dy));

      width = right - left;
      height = bottom - top;

      // Apply locked aspect ratio if selected
      if (cropAspect && drag.stageH > 0) {
        const imgAspect = drag.stageW / drag.stageH;
        const normalizedTarget = cropAspect / imgAspect;
        // Adjust height to match width unless only dragging vertically
        if (drag.handle === 'n' || drag.handle === 's') {
          const targetW = height * normalizedTarget;
          const cx = (left + right) / 2;
          left = cx - targetW / 2;
          right = cx + targetW / 2;
          if (left < 0) {
            left = 0;
            right = Math.min(1, targetW);
          }
          if (right > 1) {
            right = 1;
            left = Math.max(0, 1 - targetW);
          }
          width = right - left;
          height = width / normalizedTarget;
        } else {
          const targetH = width / normalizedTarget;
          if (drag.handle.includes('n')) {
            top = bottom - targetH;
          } else {
            bottom = top + targetH;
          }
          if (top < 0) {
            top = 0;
            height = bottom;
            width = height * normalizedTarget;
          }
          if (bottom > 1) {
            bottom = 1;
            height = 1 - top;
            width = height * normalizedTarget;
          }
        }
        // Final clamp within [0,1]
        if (left + width > 1) left = 1 - width;
        if (top + height > 1) top = 1 - height;
        if (left < 0) left = 0;
        if (top < 0) top = 0;
      }

      onPendingCropChange({
        x: Math.max(0, left),
        y: Math.max(0, top),
        width: Math.max(MIN_CROP, Math.min(1 - left, width)),
        height: Math.max(MIN_CROP, Math.min(1 - top, height)),
      });
    };

    const onUp = () => {
      cropDragRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [cropAspect, onPendingCropChange]);

  // --- Text Layer Dragging ---
  const startTextDrag = (e: React.PointerEvent, layer: TextLayer) => {
    e.preventDefault();
    e.stopPropagation();
    onSelectText(layer.id);
    textDragRef.current = {
      id: layer.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: layer.x,
      origY: layer.y,
    };
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = textDragRef.current;
      if (!drag || !photoRect) return;
      const pW = displayW * (photoRect.width / photoRect.canvasWidth);
      const pH = displayH * (photoRect.height / photoRect.canvasHeight);
      const nx = Math.max(0.03, Math.min(0.97, drag.origX + (e.clientX - drag.startX) / Math.max(1, pW)));
      const ny = Math.max(0.03, Math.min(0.97, drag.origY + (e.clientY - drag.startY) / Math.max(1, pH)));
      onMoveText(drag.id, nx, ny);
    };
    const onUp = () => {
      if (textDragRef.current) {
        textDragRef.current = null;
        onCommitTextMove();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [displayW, displayH, photoRect, onMoveText, onCommitTextMove]);

  // --- Freehand Drawing ---
  const drawLiveStroke = useCallback(() => {
    const c = liveStrokeCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    const pts = drawPointsRef.current;
    if (pts.length === 0) return;

    const base = Math.min(c.width, c.height);
    const widthPx = Math.max(1.5, base * drawSize);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = widthPx;
    if (drawTool === 'eraser') {
      ctx.strokeStyle = 'rgba(242, 183, 5, 0.7)';
      ctx.setLineDash([4, 4]);
    } else {
      ctx.strokeStyle = drawColor;
      ctx.fillStyle = drawColor;
      ctx.globalAlpha =
        drawTool === 'highlighter' ? (drawOpacity / 100) * 0.42 : drawOpacity / 100;
    }

    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x * c.width, pts[0].y * c.height, widthPx / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(pts[0].x * c.width, pts[0].y * c.height);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curr = pts[i];
        ctx.quadraticCurveTo(
          prev.x * c.width,
          prev.y * c.height,
          ((prev.x + curr.x) / 2) * c.width,
          ((prev.y + curr.y) / 2) * c.height
        );
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x * c.width, last.y * c.height);
      ctx.stroke();
    }
    ctx.restore();
  }, [drawColor, drawOpacity, drawSize, drawTool]);

  const getNormalizedDrawPoint = (e: React.PointerEvent<HTMLCanvasElement>): DrawPoint | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleDrawDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool !== 'draw') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedDrawPoint(e);
    if (!pt) return;
    isDrawingRef.current = true;
    drawPointsRef.current = [pt];
    drawLiveStroke();
  };

  const handleDrawMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const pt = getNormalizedDrawPoint(e);
    if (!pt) return;
    drawPointsRef.current.push(pt);
    drawLiveStroke();
  };

  const handleDrawUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const pts = [...drawPointsRef.current];
    drawPointsRef.current = [];
    drawLiveStroke();
    if (pts.length > 0) {
      onAddStroke({
        id: `stroke_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tool: drawTool,
        color: drawColor,
        size: drawSize,
        opacity: drawOpacity,
        points: pts,
      });
    }
  };

  // Drag-and-drop file handlers
  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.types.includes('Files')) {
      setIsDraggingFile(true);
    }
  };
  const onDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDraggingFile(false);
    }
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onFileDrop(file);
    }
  };

  const originalDataUrl =
    compareMode && originalCanvas && activeTool !== 'crop'
      ? originalCanvas
      : null;

  return (
    <main
      ref={containerRef}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className="relative flex-1 min-w-0 min-h-0 flex flex-col items-center justify-center bg-[#09090B] overflow-hidden select-none"
    >
      {/* Subtle radial darkroom vignette backdrop */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at center, rgba(24,24,27,0.5) 0%, rgba(9,9,11,1) 78%)',
        }}
      />

      {/* Scrollable zoom stage when zoomed > fit */}
      <div className="relative z-10 w-full h-full overflow-auto studio-scroll flex items-center justify-center p-6 pb-20">
        {isLoading ? (
          <div className="flex flex-col items-center gap-3 text-[#9A9AA3]">
            <div className="w-7 h-7 rounded-full border-2 border-[#2A2A31] border-t-[#F2B705] animate-spin" />
            <span className="text-xs">Loading image...</span>
          </div>
        ) : editedCanvas ? (
          <div
            className="relative shadow-[0_24px_64px_rgba(0,0,0,0.72)] ring-1 ring-white/10 studio-checkerboard shrink-0"
            style={{ width: displayW, height: displayH }}
          >
            {/* Primary rendered canvas */}
            <canvas
              ref={displayCanvasRef}
              className="block w-full h-full"
            />

            {/* Before/After Split Comparison Overlay */}
            {originalDataUrl && compareMode && activeTool !== 'crop' && (
              <SplitOriginalOverlay
                source={originalDataUrl}
                renderVersion={renderVersion}
                splitPct={splitPct}
                onStartDrag={() => setIsDraggingSplit(true)}
              />
            )}

            {/* Quick Hold-to-compare Original indicator */}
            {showOriginalHold && (
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded bg-black/75 text-[#F4F4F5] text-xs font-medium backdrop-blur-sm border border-white/10 pointer-events-none">
                Original
              </div>
            )}

            {/* Interactive Crop Box Overlay */}
            {activeTool === 'crop' && pendingCrop && (
              <div className="absolute inset-0 z-20">
                {/* Dimmed outside regions */}
                <div
                  className="absolute bg-black/62 pointer-events-none"
                  style={{ left: 0, top: 0, right: 0, height: `${pendingCrop.y * 100}%` }}
                />
                <div
                  className="absolute bg-black/62 pointer-events-none"
                  style={{
                    left: 0,
                    top: `${(pendingCrop.y + pendingCrop.height) * 100}%`,
                    right: 0,
                    bottom: 0,
                  }}
                />
                <div
                  className="absolute bg-black/62 pointer-events-none"
                  style={{
                    left: 0,
                    top: `${pendingCrop.y * 100}%`,
                    width: `${pendingCrop.x * 100}%`,
                    height: `${pendingCrop.height * 100}%`,
                  }}
                />
                <div
                  className="absolute bg-black/62 pointer-events-none"
                  style={{
                    left: `${(pendingCrop.x + pendingCrop.width) * 100}%`,
                    top: `${pendingCrop.y * 100}%`,
                    right: 0,
                    height: `${pendingCrop.height * 100}%`,
                  }}
                />

                {/* Active crop box */}
                <div
                  onPointerDown={(e) => startCropDrag(e, 'move')}
                  className="absolute border border-[#F2B705] cursor-move touch-none"
                  style={{
                    left: `${pendingCrop.x * 100}%`,
                    top: `${pendingCrop.y * 100}%`,
                    width: `${pendingCrop.width * 100}%`,
                    height: `${pendingCrop.height * 100}%`,
                  }}
                >
                  {/* Rule of thirds grid */}
                  <div className="pointer-events-none absolute inset-0">
                    <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/30" />
                    <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/30" />
                    <div className="absolute top-1/3 left-0 right-0 h-px bg-white/30" />
                    <div className="absolute top-2/3 left-0 right-0 h-px bg-white/30" />
                  </div>

                  {/* Corner Handles */}
                  {(
                    [
                      ['nw', '-top-1.5 -left-1.5 cursor-nwse-resize'],
                      ['ne', '-top-1.5 -right-1.5 cursor-nesw-resize'],
                      ['sw', '-bottom-1.5 -left-1.5 cursor-nesw-resize'],
                      ['se', '-bottom-1.5 -right-1.5 cursor-nwse-resize'],
                    ] as [DragHandle, string][]
                  ).map(([h, cls]) => (
                    <div
                      key={h}
                      onPointerDown={(e) => startCropDrag(e, h)}
                      className={`absolute w-4 h-4 flex items-center justify-center touch-none ${cls}`}
                    >
                      <span className="w-2.5 h-2.5 rounded-[2px] bg-[#F2B705] shadow-md" />
                    </div>
                  ))}

                  {/* Edge Handles */}
                  {(
                    [
                      ['n', '-top-1.5 left-1/2 -translate-x-1/2 w-6 h-3 cursor-ns-resize'],
                      ['s', '-bottom-1.5 left-1/2 -translate-x-1/2 w-6 h-3 cursor-ns-resize'],
                      ['w', 'top-1/2 -left-1.5 -translate-y-1/2 h-6 w-3 cursor-ew-resize'],
                      ['e', 'top-1/2 -right-1.5 -translate-y-1/2 h-6 w-3 cursor-ew-resize'],
                    ] as [DragHandle, string][]
                  ).map(([h, cls]) => (
                    <div
                      key={h}
                      onPointerDown={(e) => startCropDrag(e, h)}
                      className={`absolute flex items-center justify-center touch-none ${cls}`}
                    >
                      <span className="block w-full h-full max-w-[18px] max-h-[3px] min-w-[3px] min-h-[3px] rounded-full bg-white/90" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Interactive Text Positioning Handles */}
            {activeTool === 'text' && (
              <div className="absolute z-20" style={innerPhotoStyle}>
                {snapshot.textLayers.map((layer) => {
                  const isSelected = layer.id === selectedTextId;
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      onPointerDown={(e) => startTextDrag(e, layer)}
                      style={{
                        left: `${layer.x * 100}%`,
                        top: `${layer.y * 100}%`,
                        transform:
                          layer.align === 'left'
                            ? 'translate(0%, -50%)'
                            : layer.align === 'right'
                            ? 'translate(-100%, -50%)'
                            : 'translate(-50%, -50%)',
                      }}
                      title="Drag to move text"
                      className={`absolute cursor-grab active:cursor-grabbing px-3 py-1.5 rounded border text-transparent transition-colors touch-none ${
                        isSelected
                          ? 'border-[#F2B705] bg-[#F2B705]/10'
                          : 'border-white/30 hover:border-white/70 bg-transparent'
                      }`}
                    >
                      <span className="sr-only">Move {layer.text}</span>
                      <span className="block min-w-[60px] min-h-[24px]" />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Interactive Freehand Drawing Overlay */}
            {activeTool === 'draw' && (
              <canvas
                ref={liveStrokeCanvasRef}
                width={Math.max(1, Math.round(photoRect?.width ?? displayW))}
                height={Math.max(1, Math.round(photoRect?.height ?? displayH))}
                onPointerDown={handleDrawDown}
                onPointerMove={handleDrawMove}
                onPointerUp={handleDrawUp}
                onPointerCancel={handleDrawUp}
                style={innerPhotoStyle}
                className="absolute z-20 cursor-crosshair touch-none"
              />
            )}
          </div>
        ) : (
          <div className="text-center text-[#9A9AA3] max-w-xs">
            <p className="text-sm mb-2">Drop a photograph here to start editing</p>
            <p className="text-xs text-[#71717A]">Supports JPG, PNG, WebP, and AVIF</p>
          </div>
        )}
      </div>

      {/* Floating Crop Action Bar */}
      {activeTool === 'crop' && pendingCrop && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#141416]/95 border border-[#2A2A31] backdrop-blur-md shadow-xl">
          <span className="text-xs text-[#A1A1AA] pr-1 hidden sm:inline whitespace-nowrap">
            Drag frame edges to crop
          </span>
          <button
            type="button"
            onClick={onCancelCrop}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium text-[#D4D4D8] hover:bg-[#232328] transition-colors whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            Cancel
          </button>
          <button
            type="button"
            onClick={onApplyCrop}
            className="inline-flex items-center gap-1 px-3 py-1 rounded text-xs font-semibold bg-[#F2B705] text-[#0C0C0D] hover:bg-[#F7C734] transition-colors whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            Apply
          </button>
        </div>
      )}

      {/* Drag & Drop File Overlay */}
      {isDraggingFile && (
        <div className="absolute inset-4 z-40 rounded-xl border-2 border-dashed border-[#F2B705] bg-[#0C0C0D]/88 backdrop-blur-sm flex flex-col items-center justify-center gap-2 pointer-events-none">
          <Upload className="w-8 h-8 text-[#F2B705]" />
          <p className="text-sm font-medium text-[#F4F4F5]">Drop image to open in PhotoStudio</p>
          <p className="text-xs text-[#9A9AA3]">JPG, PNG, or WebP</p>
        </div>
      )}

      {/* Subtle Bottom Viewport Toolbar */}
      <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2 py-1 rounded-lg bg-[#141416]/92 border border-[#27272C] backdrop-blur-md shadow-lg max-w-[calc(100%-24px)]">
        <span className="hidden md:inline-block max-w-[140px] truncate text-xs text-[#A1A1AA] px-2">
          {imageName}
        </span>
        <span className="hidden md:inline-block h-3.5 w-px bg-[#27272C]" />
        <span className="font-mono text-[11px] tabular-nums text-[#9A9AA3] px-2 whitespace-nowrap">
          {outputDimensions.width} × {outputDimensions.height}
        </span>

        <span className="h-3.5 w-px bg-[#27272C]" />

        <button
          type="button"
          onClick={() => onZoomChange(Math.max(0.4, Number(((zoom === 0 ? 1 : zoom) - 0.25).toFixed(2))))}
          aria-label="Zoom out"
          title="Zoom out"
          className="p-1.5 rounded text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#232328] transition-colors"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(0)}
          title="Fit to screen"
          className="font-mono text-[11px] tabular-nums px-1.5 py-1 rounded text-[#D4D4D8] hover:bg-[#232328] transition-colors min-w-[44px] text-center whitespace-nowrap"
        >
          {zoom === 0 ? 'Fit' : `${effectiveZoomPct}%`}
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(Math.min(3, Number(((zoom === 0 ? 1 : zoom) + 0.25).toFixed(2))))}
          aria-label="Zoom in"
          title="Zoom in"
          className="p-1.5 rounded text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#232328] transition-colors"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onZoomChange(0)}
          aria-label="Fit to viewport"
          title="Fit to viewport"
          className="hidden sm:inline-flex p-1.5 rounded text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#232328] transition-colors"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <span className="h-3.5 w-px bg-[#27272C]" />

        <button
          type="button"
          onClick={onToggleCompare}
          disabled={activeTool === 'crop'}
          title="Toggle split before/after comparison"
          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-40 ${
            compareMode && activeTool !== 'crop'
              ? 'bg-[#F2B705]/15 text-[#F2B705]'
              : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#232328]'
          }`}
        >
          <Columns2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Split</span>
        </button>

        <button
          type="button"
          onClick={onResetAll}
          disabled={!hasChanges}
          title="Reset all edits"
          className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#232328] transition-colors disabled:opacity-35 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      </div>
    </main>
  );
};

interface SplitOriginalOverlayProps {
  source: HTMLCanvasElement;
  renderVersion: number;
  splitPct: number;
  onStartDrag: () => void;
}

const SplitOriginalOverlay: React.FC<SplitOriginalOverlayProps> = ({
  source,
  renderVersion,
  splitPct,
  onStartDrag,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.width = source.width;
    c.height = source.height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(source, 0, 0);
  }, [source, renderVersion]);

  return (
    <div className="absolute inset-0 z-10 pointer-events-none">
      <canvas
        ref={ref}
        className="block w-full h-full"
        style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
      />
      <div
        className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/70 text-[11px] font-medium text-[#F4F4F5]"
        style={{ opacity: splitPct > 12 ? 1 : 0 }}
      >
        Original
      </div>
      <div
        className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-black/70 text-[11px] font-medium text-[#F2B705]"
        style={{ opacity: splitPct < 88 ? 1 : 0 }}
      >
        Edited
      </div>
      {/* Draggable vertical handle */}
      <div
        onPointerDown={(e) => {
          e.preventDefault();
          onStartDrag();
        }}
        style={{ left: `${splitPct}%` }}
        className="absolute top-0 bottom-0 -translate-x-1/2 w-6 cursor-ew-resize pointer-events-auto flex items-center justify-center touch-none"
      >
        <div className="w-[1.5px] h-full bg-[#F2B705]/90 shadow-[0_0_8px_rgba(0,0,0,0.8)]" />
        <div className="absolute w-7 h-7 rounded-full bg-[#141416] border border-[#F2B705] shadow-lg flex items-center justify-center gap-0.5">
          <span className="w-[2px] h-2.5 bg-[#F2B705] rounded-full" />
          <span className="w-[2px] h-2.5 bg-[#F2B705] rounded-full" />
        </div>
      </div>
    </div>
  );
};
