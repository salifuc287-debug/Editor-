import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Crop,
  Download,
  Eye,
  FolderOpen,
  Frame,
  Images,
  Redo2,
  SlidersHorizontal,
  Sparkles,
  Type,
  Undo2,
} from 'lucide-react';
import {
  Adjustments,
  CropRect,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_SNAPSHOT,
  DrawStroke,
  EditorSnapshot,
  FilterPreset,
  HistogramData,
  SamplePhoto,
  TextLayer,
  ToolId,
} from './types/editor';
import { BUILTIN_PRESETS, SAMPLE_PHOTOS } from './data/presets';
import {
  computeHistogram,
  fitCropToAspect,
  getRotatedBaseSize,
  hasNonDefaultAdjustments,
  PhotoRect,
  renderEditedCanvas,
  renderPresetThumbnail,
} from './utils/imageEngine';
import { CanvasStage } from './components/CanvasStage';
import { RightInspector } from './components/RightInspector';
import { ExportModal } from './components/ExportModal';
import { SampleModal } from './components/SampleModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

const STORAGE_PRESETS_KEY = 'photostudio_custom_presets_v1';
const MAX_HISTORY = 40;
const PREVIEW_MAX_DIM = 1360;

const TOOL_ITEMS: { id: ToolId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'adjust', label: 'Adjust', icon: SlidersHorizontal },
  { id: 'filters', label: 'Filters', icon: Sparkles },
  { id: 'crop', label: 'Crop', icon: Crop },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'draw', label: 'Draw', icon: Brush },
  { id: 'frames', label: 'Frames', icon: Frame },
];

const EMPTY_HISTOGRAM: HistogramData = {
  r: new Array(64).fill(0),
  g: new Array(64).fill(0),
  b: new Array(64).fill(0),
  l: new Array(64).fill(0),
};

function cloneSnapshot(s: EditorSnapshot): EditorSnapshot {
  return {
    adjustments: { ...s.adjustments },
    activePresetId: s.activePresetId,
    presetIntensity: s.presetIntensity,
    transform: {
      ...s.transform,
      crop: s.transform.crop ? { ...s.transform.crop } : null,
    },
    textLayers: s.textLayers.map((l) => ({ ...l })),
    drawStrokes: s.drawStrokes.map((st) => ({
      ...st,
      points: st.points.map((p) => ({ ...p })),
    })),
    frame: { ...s.frame },
  };
}

function blendAdjustments(
  presetAdj: Partial<Adjustments>,
  intensityPct: number
): Adjustments {
  const factor = Math.max(0, Math.min(1, intensityPct / 100));
  const result: Adjustments = { ...DEFAULT_ADJUSTMENTS };
  (Object.keys(presetAdj) as (keyof Adjustments)[]).forEach((key) => {
    const val = presetAdj[key];
    if (typeof val === 'number') {
      result[key] = Math.round(val * factor);
    }
  });
  return result;
}

function loadCustomPresets(): FilterPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [imageName, setImageName] = useState(SAMPLE_PHOTOS[0].title);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(SAMPLE_PHOTOS[0].id);
  const [isLoading, setIsLoading] = useState(true);

  const [activeTool, setActiveTool] = useState<ToolId>('adjust');
  const [snapshot, setSnapshot] = useState<EditorSnapshot>(() => cloneSnapshot(DEFAULT_SNAPSHOT));

  // History stack for undo/redo
  const [history, setHistory] = useState<EditorSnapshot[]>(() => [cloneSnapshot(DEFAULT_SNAPSHOT)]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  // Custom presets persisted in localStorage
  const [customPresets, setCustomPresets] = useState<FilterPreset[]>(() => loadCustomPresets());
  const allPresets = useMemo(
    () => [...BUILTIN_PRESETS, ...customPresets],
    [customPresets]
  );
  const [presetThumbnails, setPresetThumbnails] = useState<Record<string, string>>({});

  // Rendered canvas metadata
  const [renderVersion, setRenderVersion] = useState(0);
  const [photoRect, setPhotoRect] = useState<PhotoRect | null>(null);
  const [histogram, setHistogram] = useState<HistogramData>(EMPTY_HISTOGRAM);

  // Viewport controls
  const [zoom, setZoom] = useState(0); // 0 = fit
  const [compareMode, setCompareMode] = useState(false);
  const [showOriginalHold, setShowOriginalHold] = useState(false);

  // Crop editing state
  const [pendingCrop, setPendingCrop] = useState<CropRect | null>(null);
  const [cropAspectId, setCropAspectId] = useState('free');
  const [cropAspectRatio, setCropAspectRatio] = useState<number | null>(null);

  // Text selection
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);

  // Draw brush state
  const [drawTool, setDrawTool] = useState<DrawStroke['tool']>('brush');
  const [drawColor, setDrawColor] = useState('#F2B705');
  const [drawSize, setDrawSize] = useState(0.012);
  const [drawOpacity, setDrawOpacity] = useState(100);

  // Modals & toast
  const [exportOpen, setExportOpen] = useState(false);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Persist custom presets
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PRESETS_KEY, JSON.stringify(customPresets));
    } catch {
      // Ignore storage quota errors
    }
  }, [customPresets]);

  // History commit helper
  const commitSnapshot = useCallback((next?: EditorSnapshot) => {
    const snap = cloneSnapshot(next ?? snapshotRef.current);
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIndex + 1);
      sliced.push(snap);
      if (sliced.length > MAX_HISTORY) sliced.shift();
      setHistoryIndex(sliced.length - 1);
      return sliced;
    });
  }, [historyIndex]);

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    const nextIdx = historyIndex - 1;
    const restored = cloneSnapshot(history[nextIdx]);
    setHistoryIndex(nextIdx);
    setSnapshot(restored);
    if (activeTool === 'crop') {
      setPendingCrop(restored.transform.crop ?? { x: 0, y: 0, width: 1, height: 1 });
    }
  }, [history, historyIndex, activeTool]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    const restored = cloneSnapshot(history[nextIdx]);
    setHistoryIndex(nextIdx);
    setSnapshot(restored);
    if (activeTool === 'crop') {
      setPendingCrop(restored.transform.crop ?? { x: 0, y: 0, width: 1, height: 1 });
    }
  }, [history, historyIndex, activeTool]);

  // Load an image from URL
  const loadImageUrl = useCallback((url: string, title: string, sampleId: string | null) => {
    setIsLoading(true);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setSourceImage(img);
      setImageName(title);
      setActiveSampleId(sampleId);
      const reset = cloneSnapshot(DEFAULT_SNAPSHOT);
      setSnapshot(reset);
      setHistory([cloneSnapshot(DEFAULT_SNAPSHOT)]);
      setHistoryIndex(0);
      setZoom(0);
      setCompareMode(false);
      setPendingCrop(null);
      setSelectedTextId(null);
      setCropAspectId('free');
      setCropAspectRatio(null);
      setIsLoading(false);
    };
    img.onerror = () => {
      setIsLoading(false);
      showToast('Could not load that image. Try another file.');
    };
    img.src = url;
  }, [showToast]);

  // Load initial sample on mount
  useEffect(() => {
    loadImageUrl(SAMPLE_PHOTOS[0].src, SAMPLE_PHOTOS[0].title, SAMPLE_PHOTOS[0].id);
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, [loadImageUrl]);

  // Handle user file upload
  const handleFileLoad = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (JPG, PNG, WebP).');
      return;
    }
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    loadImageUrl(url, file.name.replace(/\.[^.]+$/, ''), null);
    showToast(`Opened ${file.name}`);
  }, [loadImageUrl, showToast]);

  // Compute native output dimensions for HUD & Export
  const outputDimensions = useMemo(() => {
    if (!sourceImage) return { width: 0, height: 0 };
    const rot = getRotatedBaseSize(
      sourceImage.naturalWidth,
      sourceImage.naturalHeight,
      snapshot.transform.rotation
    );
    const crop = snapshot.transform.crop;
    const pW = crop ? Math.round(rot.width * crop.width) : rot.width;
    const pH = crop ? Math.round(rot.height * crop.height) : rot.height;
    if (snapshot.frame.style === 'none' || snapshot.frame.style === 'cinema' || snapshot.frame.width <= 0) {
      return { width: Math.max(1, pW), height: Math.max(1, pH) };
    }
    const base = Math.min(pW, pH);
    const pad = Math.round(base * (snapshot.frame.width / 100));
    if (snapshot.frame.style === 'border') {
      return { width: pW + pad * 2, height: pH + pad * 2 };
    }
    if (snapshot.frame.style === 'matte') {
      const side = Math.round(pad * 1.15);
      return { width: pW + side * 2, height: pH + side + Math.round(pad * 1.75) };
    }
    const side = Math.max(12, Math.round(pad * 0.9));
    const bottom = Math.max(36, Math.round(base * (0.14 + snapshot.frame.width * 0.006)));
    return { width: pW + side * 2, height: pH + side + bottom };
  }, [sourceImage, snapshot.transform, snapshot.frame]);

  // Render working edited + original preview canvases on snapshot change
  useEffect(() => {
    if (!sourceImage) return;
    let raf = 0;
    raf = requestAnimationFrame(() => {
      if (!editedCanvasRef.current) editedCanvasRef.current = document.createElement('canvas');
      if (!originalCanvasRef.current) originalCanvasRef.current = document.createElement('canvas');

      const ignoreCrop = activeTool === 'crop';
      const editedResult = renderEditedCanvas(sourceImage, snapshot, {
        maxDimension: PREVIEW_MAX_DIM,
        ignoreCrop,
        targetCanvas: editedCanvasRef.current,
      });

      renderEditedCanvas(sourceImage, snapshot, {
        maxDimension: PREVIEW_MAX_DIM,
        ignoreCrop,
        originalOnly: true,
        skipFrame: true,
        skipOverlays: true,
        targetCanvas: originalCanvasRef.current,
      });

      setPhotoRect(editedResult.photoRect);
      setHistogram(computeHistogram(editedResult.canvas));
      setRenderVersion((v) => v + 1);
    });
    return () => cancelAnimationFrame(raf);
  }, [sourceImage, snapshot, activeTool]);

  // Generate real preset thumbnail previews when image or preset list changes
  useEffect(() => {
    if (!sourceImage) return;
    const timer = window.setTimeout(() => {
      const next: Record<string, string> = {};
      for (const preset of allPresets) {
        next[preset.id] = renderPresetThumbnail(
          sourceImage,
          blendAdjustments(preset.adjustments, 100)
        );
      }
      setPresetThumbnails(next);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [sourceImage, allPresets]);

  // Sync pending crop rectangle when switching into Crop tool
  const handleSelectTool = (tool: ToolId) => {
    if (tool === 'crop' && sourceImage) {
      setPendingCrop(
        snapshot.transform.crop
          ? { ...snapshot.transform.crop }
          : { x: 0.04, y: 0.04, width: 0.92, height: 0.92 }
      );
      setCompareMode(false);
    } else if (activeTool === 'crop') {
      setPendingCrop(null);
    }
    setActiveTool(tool);
  };

  // --- Handlers ---
  const handleAdjustChange = useCallback((patch: Partial<Adjustments>) => {
    setSnapshot((prev) => ({
      ...prev,
      adjustments: { ...prev.adjustments, ...patch },
    }));
  }, []);

  const handleSelectPreset = useCallback((preset: FilterPreset) => {
    const next: EditorSnapshot = {
      ...snapshotRef.current,
      activePresetId: preset.id === 'original' ? null : preset.id,
      presetIntensity: 100,
      adjustments: blendAdjustments(preset.adjustments, 100),
    };
    setSnapshot(next);
    commitSnapshot(next);
  }, [commitSnapshot]);

  const handlePresetIntensityChange = useCallback((intensity: number) => {
    setSnapshot((prev) => {
      const preset = allPresets.find((p) => p.id === prev.activePresetId);
      if (!preset) return prev;
      return {
        ...prev,
        presetIntensity: intensity,
        adjustments: blendAdjustments(preset.adjustments, intensity),
      };
    });
  }, [allPresets]);

  const handleSaveCustomPreset = useCallback((name: string) => {
    const newPreset: FilterPreset = {
      id: `custom_${Date.now()}`,
      name,
      category: 'custom',
      adjustments: { ...snapshotRef.current.adjustments },
    };
    setCustomPresets((prev) => [...prev, newPreset]);
    setSnapshot((prev) => ({
      ...prev,
      activePresetId: newPreset.id,
      presetIntensity: 100,
    }));
    showToast(`Saved preset "${name}"`);
  }, [showToast]);

  const handleDeleteCustomPreset = useCallback((id: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== id));
    setSnapshot((prev) =>
      prev.activePresetId === id
        ? { ...prev, activePresetId: null, presetIntensity: 100 }
        : prev
    );
    showToast('Deleted custom preset');
  }, [showToast]);

  const handleSelectAspect = useCallback((id: string, ratio: number | null) => {
    setCropAspectId(id);
    setCropAspectRatio(ratio);
    if (!sourceImage) return;
    const base = getRotatedBaseSize(
      sourceImage.naturalWidth,
      sourceImage.naturalHeight,
      snapshotRef.current.transform.rotation
    );
    setPendingCrop(fitCropToAspect(base.width, base.height, ratio));
  }, [sourceImage]);

  const handleApplyCrop = useCallback(() => {
    if (!pendingCrop) return;
    const next: EditorSnapshot = {
      ...snapshotRef.current,
      transform: { ...snapshotRef.current.transform, crop: { ...pendingCrop } },
    };
    setSnapshot(next);
    commitSnapshot(next);
    setActiveTool('adjust');
    setPendingCrop(null);
    showToast('Crop applied');
  }, [pendingCrop, commitSnapshot, showToast]);

  const handleCancelCrop = useCallback(() => {
    setPendingCrop(null);
    setActiveTool('adjust');
  }, []);

  const handleRotate = useCallback((delta: number) => {
    const nextRot = (snapshotRef.current.transform.rotation + delta + 360) % 360;
    const next: EditorSnapshot = {
      ...snapshotRef.current,
      transform: { ...snapshotRef.current.transform, rotation: nextRot, crop: null },
    };
    setSnapshot(next);
    commitSnapshot(next);
    setPendingCrop({ x: 0.04, y: 0.04, width: 0.92, height: 0.92 });
  }, [commitSnapshot]);

  const handleFlipH = useCallback(() => {
    const next: EditorSnapshot = {
      ...snapshotRef.current,
      transform: { ...snapshotRef.current.transform, flipH: !snapshotRef.current.transform.flipH },
    };
    setSnapshot(next);
    commitSnapshot(next);
  }, [commitSnapshot]);

  const handleFlipV = useCallback(() => {
    const next: EditorSnapshot = {
      ...snapshotRef.current,
      transform: { ...snapshotRef.current.transform, flipV: !snapshotRef.current.transform.flipV },
    };
    setSnapshot(next);
    commitSnapshot(next);
  }, [commitSnapshot]);

  const handleStraightenChange = useCallback((angle: number) => {
    setSnapshot((prev) => ({
      ...prev,
      transform: { ...prev.transform, straighten: angle },
    }));
  }, []);

  const handleResetCrop = useCallback(() => {
    const next: EditorSnapshot = {
      ...snapshotRef.current,
      transform: {
        rotation: 0,
        straighten: 0,
        flipH: false,
        flipV: false,
        crop: null,
      },
    };
    setSnapshot(next);
    commitSnapshot(next);
    setPendingCrop({ x: 0, y: 0, width: 1, height: 1 });
    setCropAspectId('free');
    setCropAspectRatio(null);
    showToast('Transform reset');
  }, [commitSnapshot, showToast]);

  const handleAddText = useCallback(() => {
    const id = `txt_${Date.now()}`;
    const newLayer: TextLayer = {
      id,
      text: 'Studio Title',
      x: 0.5,
      y: 0.5,
      fontSize: 8,
      fontFamily: 'display',
      fontWeight: 'semibold',
      color: '#F4F4F5',
      opacity: 100,
      align: 'center',
      shadow: true,
      background: false,
      backgroundColor: 'rgba(12,12,13,0.72)',
    };
    const next: EditorSnapshot = {
      ...snapshotRef.current,
      textLayers: [...snapshotRef.current.textLayers, newLayer],
    };
    setSnapshot(next);
    setSelectedTextId(id);
    commitSnapshot(next);
  }, [commitSnapshot]);

  const handleUpdateText = useCallback((id: string, patch: Partial<TextLayer>) => {
    setSnapshot((prev) => ({
      ...prev,
      textLayers: prev.textLayers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  }, []);

  const handleMoveText = useCallback((id: string, x: number, y: number) => {
    setSnapshot((prev) => ({
      ...prev,
      textLayers: prev.textLayers.map((l) => (l.id === id ? { ...l, x, y } : l)),
    }));
  }, []);

  const handleDeleteText = useCallback((id: string) => {
    const next: EditorSnapshot = {
      ...snapshotRef.current,
      textLayers: snapshotRef.current.textLayers.filter((l) => l.id !== id),
    };
    setSnapshot(next);
    if (selectedTextId === id) setSelectedTextId(null);
    commitSnapshot(next);
  }, [selectedTextId, commitSnapshot]);

  const handleAddStroke = useCallback((stroke: DrawStroke) => {
    const next: EditorSnapshot = {
      ...snapshotRef.current,
      drawStrokes: [...snapshotRef.current.drawStrokes, stroke],
    };
    setSnapshot(next);
    commitSnapshot(next);
  }, [commitSnapshot]);

  const handleUndoStroke = useCallback(() => {
    if (snapshotRef.current.drawStrokes.length === 0) return;
    const next: EditorSnapshot = {
      ...snapshotRef.current,
      drawStrokes: snapshotRef.current.drawStrokes.slice(0, -1),
    };
    setSnapshot(next);
    commitSnapshot(next);
  }, [commitSnapshot]);

  const handleClearStrokes = useCallback(() => {
    const next: EditorSnapshot = { ...snapshotRef.current, drawStrokes: [] };
    setSnapshot(next);
    commitSnapshot(next);
  }, [commitSnapshot]);

  const handleFrameChange = useCallback((patch: Partial<EditorSnapshot['frame']>) => {
    setSnapshot((prev) => ({
      ...prev,
      frame: { ...prev.frame, ...patch },
    }));
  }, []);

  const handleResetAll = useCallback(() => {
    const reset = cloneSnapshot(DEFAULT_SNAPSHOT);
    setSnapshot(reset);
    commitSnapshot(reset);
    setSelectedTextId(null);
    setPendingCrop(null);
    setCompareMode(false);
    showToast('All edits reset');
  }, [commitSnapshot, showToast]);

  const handleSelectSample = useCallback((sample: SamplePhoto) => {
    loadImageUrl(sample.src, sample.title, sample.id);
  }, [loadImageUrl]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (inInput) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        if (inInput) return;
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key === 'Escape') {
        if (exportOpen) setExportOpen(false);
        else if (samplesOpen) setSamplesOpen(false);
        else if (activeTool === 'crop') handleCancelCrop();
        return;
      }
      if (inInput) return;
      if (e.key === '\\') {
        setShowOriginalHold(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === '\\') setShowOriginalHold(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleUndo, handleRedo, exportOpen, samplesOpen, activeTool, handleCancelCrop]);

  const hasChanges =
    hasNonDefaultAdjustments(snapshot.adjustments) ||
    snapshot.transform.rotation !== 0 ||
    snapshot.transform.straighten !== 0 ||
    snapshot.transform.flipH ||
    snapshot.transform.flipV ||
    snapshot.transform.crop !== null ||
    snapshot.textLayers.length > 0 ||
    snapshot.drawStrokes.length > 0 ||
    snapshot.frame.style !== 'none';

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#0C0C0D] text-[#F4F4F5] overflow-hidden">
      {/* Hidden File Picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFileLoad(file);
          e.target.value = '';
        }}
      />

      {/* Top Navigation Bar — Clean 3-Zone Studio Contract */}
      <header className="h-14 shrink-0 px-4 lg:px-5 border-b border-[#232328] bg-[#111113] flex items-center justify-between gap-4 z-30">
        {/* Zone 1: Brand Wordmark */}
        <span className="font-display text-lg font-semibold tracking-tight text-[#F4F4F5] whitespace-nowrap shrink-0">
          PhotoStudio
        </span>

        {/* Zone 2: Essential Workspace Actions */}
        <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-[#1E1E24] transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#F2B705]" />
            <span className="hidden sm:inline">Open</span>
          </button>

          <button
            type="button"
            onClick={() => setSamplesOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-[#1E1E24] transition-colors whitespace-nowrap shrink-0"
          >
            <Images className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Samples</span>
          </button>

          <span className="h-4 w-px bg-[#27272C] mx-0.5 hidden sm:block" />

          <button
            type="button"
            onClick={handleUndo}
            disabled={historyIndex <= 0}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1E1E24] disabled:opacity-30 transition-colors shrink-0"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={historyIndex >= history.length - 1}
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            className="p-1.5 rounded-md text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1E1E24] disabled:opacity-30 transition-colors shrink-0"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onPointerDown={() => setShowOriginalHold(true)}
            onPointerUp={() => setShowOriginalHold(false)}
            onPointerLeave={() => setShowOriginalHold(false)}
            title="Hold to view original (\)"
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              showOriginalHold
                ? 'bg-[#232328] text-[#F2B705]'
                : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1E1E24]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Hold Original
          </button>
        </div>

        {/* Zone 3: Install & Primary Export Action */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            disabled={!sourceImage}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F2B705] hover:bg-[#F7C734] text-[#0C0C0D] text-xs font-semibold transition-colors disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Tool Rail (Left vertical on desktop, compact horizontal strip on mobile) */}
        <nav
          aria-label="Editing tools"
          className="shrink-0 bg-[#111113] border-b lg:border-b-0 lg:border-r border-[#232328] flex lg:flex-col items-center justify-start lg:w-[72px] p-1.5 lg:py-3 gap-1 overflow-x-auto lg:overflow-x-visible"
        >
          {TOOL_ITEMS.map(({ id, label, icon: Icon }) => {
            const isActive = activeTool === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectTool(id)}
                className={`flex flex-col items-center justify-center gap-1 min-w-[58px] lg:w-full py-2 lg:py-2.5 px-1 rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#1F1D15] text-[#F2B705]'
                    : 'text-[#8C8C96] hover:text-[#F4F4F5] hover:bg-[#1B1B1F]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="text-[11px] font-medium leading-none">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Center Canvas Stage */}
        <CanvasStage
          editedCanvas={editedCanvasRef.current}
          originalCanvas={originalCanvasRef.current}
          renderVersion={renderVersion}
          photoRect={photoRect}
          outputDimensions={outputDimensions}
          activeTool={activeTool}
          snapshot={snapshot}
          compareMode={compareMode}
          onToggleCompare={() => setCompareMode((v) => !v)}
          showOriginalHold={showOriginalHold}
          zoom={zoom}
          onZoomChange={setZoom}
          pendingCrop={pendingCrop}
          cropAspect={cropAspectRatio}
          onPendingCropChange={setPendingCrop}
          onApplyCrop={handleApplyCrop}
          onCancelCrop={handleCancelCrop}
          selectedTextId={selectedTextId}
          onSelectText={setSelectedTextId}
          onMoveText={handleMoveText}
          onCommitTextMove={() => commitSnapshot()}
          drawTool={drawTool}
          drawColor={drawColor}
          drawSize={drawSize}
          drawOpacity={drawOpacity}
          onAddStroke={handleAddStroke}
          onFileDrop={handleFileLoad}
          onResetAll={handleResetAll}
          hasChanges={hasChanges}
          isLoading={isLoading}
          imageName={imageName}
        />

        {/* Right Inspector Panel */}
        <RightInspector
          activeTool={activeTool}
          snapshot={snapshot}
          histogram={histogram}
          onAdjustChange={handleAdjustChange}
          onCommit={() => commitSnapshot()}
          allPresets={allPresets}
          presetThumbnails={presetThumbnails}
          onSelectPreset={handleSelectPreset}
          onPresetIntensityChange={handlePresetIntensityChange}
          onSaveCustomPreset={handleSaveCustomPreset}
          onDeleteCustomPreset={handleDeleteCustomPreset}
          cropAspectId={cropAspectId}
          onSelectAspect={handleSelectAspect}
          onRotate={handleRotate}
          onFlipH={handleFlipH}
          onFlipV={handleFlipV}
          onStraightenChange={handleStraightenChange}
          onResetCrop={handleResetCrop}
          onApplyCrop={handleApplyCrop}
          hasActiveCrop={snapshot.transform.crop !== null}
          selectedTextId={selectedTextId}
          onSelectText={setSelectedTextId}
          onAddText={handleAddText}
          onUpdateText={handleUpdateText}
          onDeleteText={handleDeleteText}
          drawTool={drawTool}
          drawColor={drawColor}
          drawSize={drawSize}
          drawOpacity={drawOpacity}
          onDrawToolChange={setDrawTool}
          onDrawColorChange={setDrawColor}
          onDrawSizeChange={setDrawSize}
          onDrawOpacityChange={setDrawOpacity}
          onUndoStroke={handleUndoStroke}
          onClearStrokes={handleClearStrokes}
          onFrameChange={handleFrameChange}
        />
      </div>

      {/* Modals */}
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        sourceImage={sourceImage}
        snapshot={snapshot}
        defaultFilename={imageName}
        baseDimensions={outputDimensions}
        onExportSuccess={showToast}
      />

      <SampleModal
        open={samplesOpen}
        onClose={() => setSamplesOpen(false)}
        activeSampleId={activeSampleId}
        onSelectSample={handleSelectSample}
        onTriggerUpload={() => fileInputRef.current?.click()}
      />

      {/* Offline Connectivity Indicator */}
      <OfflineIndicator />

      {/* Ephemeral Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#1A1A1E] border border-[#2F2F37] text-xs font-medium text-[#F4F4F5] shadow-2xl pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
