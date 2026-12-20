import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookmarkPlus,
  ChevronDown,
  Eraser,
  FlipHorizontal2,
  FlipVertical2,
  Highlighter,
  Paintbrush,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  Adjustments,
  DEFAULT_ADJUSTMENTS,
  DrawStroke,
  EditorSnapshot,
  FilterPreset,
  FrameStyle,
  HistogramData,
  TextLayer,
  ToolId,
} from '../types/editor';
import {
  ASPECT_PRESETS,
  COLOR_SWATCHES,
  FRAME_COLOR_SWATCHES,
} from '../data/presets';
import { Histogram } from './Histogram';
import { StudioSlider } from './StudioSlider';

interface RightInspectorProps {
  activeTool: ToolId;
  snapshot: EditorSnapshot;
  histogram: HistogramData;
  // Adjust
  onAdjustChange: (patch: Partial<Adjustments>) => void;
  onCommit: () => void;
  // Filters
  allPresets: FilterPreset[];
  presetThumbnails: Record<string, string>;
  onSelectPreset: (preset: FilterPreset) => void;
  onPresetIntensityChange: (intensity: number) => void;
  onSaveCustomPreset: (name: string) => void;
  onDeleteCustomPreset: (id: string) => void;
  // Crop & transform
  cropAspectId: string;
  onSelectAspect: (id: string, ratio: number | null) => void;
  onRotate: (delta: number) => void;
  onFlipH: () => void;
  onFlipV: () => void;
  onStraightenChange: (angle: number) => void;
  onResetCrop: () => void;
  onApplyCrop: () => void;
  hasActiveCrop: boolean;
  // Text
  selectedTextId: string | null;
  onSelectText: (id: string | null) => void;
  onAddText: () => void;
  onUpdateText: (id: string, patch: Partial<TextLayer>) => void;
  onDeleteText: (id: string) => void;
  // Draw
  drawTool: DrawStroke['tool'];
  drawColor: string;
  drawSize: number;
  drawOpacity: number;
  onDrawToolChange: (tool: DrawStroke['tool']) => void;
  onDrawColorChange: (color: string) => void;
  onDrawSizeChange: (size: number) => void;
  onDrawOpacityChange: (opacity: number) => void;
  onUndoStroke: () => void;
  onClearStrokes: () => void;
  // Frames
  onFrameChange: (patch: Partial<EditorSnapshot['frame']>) => void;
}

const FRAME_STYLES: { id: FrameStyle; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'border', label: 'Border' },
  { id: 'matte', label: 'Matte' },
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'cinema', label: 'Cinema' },
];

export const RightInspector: React.FC<RightInspectorProps> = ({
  activeTool,
  snapshot,
  histogram,
  onAdjustChange,
  onCommit,
  allPresets,
  presetThumbnails,
  onSelectPreset,
  onPresetIntensityChange,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  cropAspectId,
  onSelectAspect,
  onRotate,
  onFlipH,
  onFlipV,
  onStraightenChange,
  onResetCrop,
  onApplyCrop,
  hasActiveCrop,
  selectedTextId,
  onSelectText,
  onAddText,
  onUpdateText,
  onDeleteText,
  drawTool,
  drawColor,
  drawSize,
  drawOpacity,
  onDrawToolChange,
  onDrawColorChange,
  onDrawSizeChange,
  onDrawOpacityChange,
  onUndoStroke,
  onClearStrokes,
  onFrameChange,
}) => {
  const [openSections, setOpenSections] = useState({
    light: true,
    color: true,
    effects: false,
    detail: false,
  });
  const [presetCategory, setPresetCategory] = useState<'all' | 'color' | 'film' | 'bw' | 'custom'>('all');
  const [newPresetName, setNewPresetName] = useState('');
  const [showSavePreset, setShowSavePreset] = useState(false);

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const adj = snapshot.adjustments;
  const selectedLayer = snapshot.textLayers.find((l) => l.id === selectedTextId) ?? null;

  const filteredPresets =
    presetCategory === 'all'
      ? allPresets
      : allPresets.filter((p) => p.category === presetCategory);

  const handleSavePresetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    onSaveCustomPreset(trimmed);
    setNewPresetName('');
    setShowSavePreset(false);
  };

  return (
    <aside className="w-full lg:w-[316px] shrink-0 bg-[#141416] border-t lg:border-t-0 lg:border-l border-[#25252A] flex flex-col min-h-0 max-h-[42vh] lg:max-h-none">
      {/* Panel Header */}
      <div className="px-4 py-3 border-b border-[#232328] flex items-center justify-between shrink-0">
        <h2 className="font-display text-sm font-semibold tracking-tight text-[#F4F4F5] capitalize">
          {activeTool === 'adjust'
            ? 'Adjustments'
            : activeTool === 'filters'
            ? 'Film & Presets'
            : activeTool === 'crop'
            ? 'Crop & Rotate'
            : activeTool === 'text'
            ? 'Text Overlays'
            : activeTool === 'draw'
            ? 'Brush & Markup'
            : 'Studio Frames'}
        </h2>
        {activeTool === 'adjust' && (
          <button
            type="button"
            onClick={() => {
              onAdjustChange({ ...DEFAULT_ADJUSTMENTS });
              onCommit();
            }}
            className="text-[11px] font-medium text-[#9A9AA3] hover:text-[#F2B705] transition-colors whitespace-nowrap"
          >
            Reset all
          </button>
        )}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-4 space-y-4">
        {/* Live Histogram visible on Adjust & Filters */}
        {(activeTool === 'adjust' || activeTool === 'filters') && (
          <Histogram data={histogram} />
        )}

        {/* ADJUST TOOL */}
        {activeTool === 'adjust' && (
          <div className="divide-y divide-[#232328]">
            {/* Light */}
            <AccordionSection
              title="Light"
              open={openSections.light}
              onToggle={() => toggleSection('light')}
              onReset={() => {
                onAdjustChange({
                  exposure: 0,
                  contrast: 0,
                  highlights: 0,
                  shadows: 0,
                  whites: 0,
                  blacks: 0,
                });
                onCommit();
              }}
            >
              <StudioSlider label="Exposure" value={adj.exposure} min={-100} max={100} onChange={(v) => onAdjustChange({ exposure: v })} onCommit={onCommit} />
              <StudioSlider label="Contrast" value={adj.contrast} min={-100} max={100} onChange={(v) => onAdjustChange({ contrast: v })} onCommit={onCommit} />
              <StudioSlider label="Highlights" value={adj.highlights} min={-100} max={100} onChange={(v) => onAdjustChange({ highlights: v })} onCommit={onCommit} />
              <StudioSlider label="Shadows" value={adj.shadows} min={-100} max={100} onChange={(v) => onAdjustChange({ shadows: v })} onCommit={onCommit} />
              <StudioSlider label="Whites" value={adj.whites} min={-100} max={100} onChange={(v) => onAdjustChange({ whites: v })} onCommit={onCommit} />
              <StudioSlider label="Blacks" value={adj.blacks} min={-100} max={100} onChange={(v) => onAdjustChange({ blacks: v })} onCommit={onCommit} />
            </AccordionSection>

            {/* Color */}
            <AccordionSection
              title="Color"
              open={openSections.color}
              onToggle={() => toggleSection('color')}
              onReset={() => {
                onAdjustChange({ temperature: 0, tint: 0, vibrance: 0, saturation: 0 });
                onCommit();
              }}
            >
              <StudioSlider
                label="Temperature"
                value={adj.temperature}
                min={-100}
                max={100}
                trackGradient="linear-gradient(90deg, #3B82F6 0%, #52525B 50%, #F59E0B 100%)"
                onChange={(v) => onAdjustChange({ temperature: v })}
                onCommit={onCommit}
              />
              <StudioSlider
                label="Tint"
                value={adj.tint}
                min={-100}
                max={100}
                trackGradient="linear-gradient(90deg, #22C55E 0%, #52525B 50%, #D946EF 100%)"
                onChange={(v) => onAdjustChange({ tint: v })}
                onCommit={onCommit}
              />
              <StudioSlider label="Vibrance" value={adj.vibrance} min={-100} max={100} onChange={(v) => onAdjustChange({ vibrance: v })} onCommit={onCommit} />
              <StudioSlider label="Saturation" value={adj.saturation} min={-100} max={100} onChange={(v) => onAdjustChange({ saturation: v })} onCommit={onCommit} />
            </AccordionSection>

            {/* Effects */}
            <AccordionSection
              title="Effects & Tone"
              open={openSections.effects}
              onToggle={() => toggleSection('effects')}
              onReset={() => {
                onAdjustChange({ fade: 0, vignette: 0, grain: 0, sepia: 0, grayscale: 0 });
                onCommit();
              }}
            >
              <StudioSlider label="Fade" value={adj.fade} min={0} max={100} bipolar={false} onChange={(v) => onAdjustChange({ fade: v })} onCommit={onCommit} />
              <StudioSlider label="Vignette" value={adj.vignette} min={-100} max={100} onChange={(v) => onAdjustChange({ vignette: v })} onCommit={onCommit} />
              <StudioSlider label="Film Grain" value={adj.grain} min={0} max={100} bipolar={false} onChange={(v) => onAdjustChange({ grain: v })} onCommit={onCommit} />
              <StudioSlider label="Black & White" value={adj.grayscale} min={0} max={100} bipolar={false} onChange={(v) => onAdjustChange({ grayscale: v })} onCommit={onCommit} />
              <StudioSlider label="Sepia Tone" value={adj.sepia} min={0} max={100} bipolar={false} onChange={(v) => onAdjustChange({ sepia: v })} onCommit={onCommit} />
            </AccordionSection>

            {/* Detail */}
            <AccordionSection
              title="Detail"
              open={openSections.detail}
              onToggle={() => toggleSection('detail')}
              onReset={() => {
                onAdjustChange({ sharpness: 0, blur: 0 });
                onCommit();
              }}
            >
              <StudioSlider label="Sharpness" value={adj.sharpness} min={0} max={100} bipolar={false} onChange={(v) => onAdjustChange({ sharpness: v })} onCommit={onCommit} />
              <StudioSlider label="Soft Blur" value={adj.blur} min={0} max={100} bipolar={false} onChange={(v) => onAdjustChange({ blur: v })} onCommit={onCommit} />
            </AccordionSection>
          </div>
        )}

        {/* FILTERS TOOL */}
        {activeTool === 'filters' && (
          <div className="space-y-4">
            {/* Intensity Slider when preset selected */}
            {snapshot.activePresetId && snapshot.activePresetId !== 'original' && (
              <div className="pb-3 border-b border-[#232328]">
                <StudioSlider
                  label="Intensity"
                  value={snapshot.presetIntensity}
                  min={0}
                  max={100}
                  defaultValue={100}
                  bipolar={false}
                  suffix="%"
                  onChange={onPresetIntensityChange}
                  onCommit={onCommit}
                />
              </div>
            )}

            {/* Category filter tabs */}
            <div className="flex items-center gap-1 p-1 bg-[#0F0F11] rounded-lg border border-[#232328]">
              {(['all', 'film', 'color', 'bw', 'custom'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPresetCategory(cat)}
                  className={`flex-1 py-1 text-[11px] font-medium rounded-md transition-colors capitalize whitespace-nowrap ${
                    presetCategory === cat
                      ? 'bg-[#232328] text-[#F4F4F5]'
                      : 'text-[#8C8C96] hover:text-[#D4D4D8]'
                  }`}
                >
                  {cat === 'bw' ? 'B&W' : cat}
                </button>
              ))}
            </div>

            {/* Preset Thumbnail Grid */}
            {filteredPresets.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#71717A]">
                No custom presets saved yet. Adjust your photo and save one below.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {filteredPresets.map((preset) => {
                  const isActive = snapshot.activePresetId === preset.id;
                  const thumb = presetThumbnails[preset.id];
                  return (
                    <div key={preset.id} className="relative group">
                      <button
                        type="button"
                        onClick={() => onSelectPreset(preset)}
                        className={`w-full text-left rounded-md overflow-hidden border transition-all ${
                          isActive
                            ? 'border-[#F2B705] ring-1 ring-[#F2B705]/40'
                            : 'border-[#27272C] hover:border-[#3F3F46]'
                        }`}
                      >
                        <div className="aspect-[4/3] w-full bg-[#1C1C20] overflow-hidden">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={preset.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-[#1C1C20]" />
                          )}
                        </div>
                        <div
                          className={`px-1.5 py-1 text-[10px] truncate ${
                            isActive
                              ? 'bg-[#1D1B14] text-[#F2B705] font-medium'
                              : 'bg-[#0F0F11] text-[#D4D4D8]'
                          }`}
                        >
                          {preset.name}
                        </div>
                      </button>
                      {preset.category === 'custom' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteCustomPreset(preset.id);
                          }}
                          aria-label={`Delete preset ${preset.name}`}
                          title="Delete custom preset"
                          className="absolute top-1 right-1 p-1 rounded bg-black/75 text-[#D4D4D8] hover:text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Save Custom Preset */}
            <div className="pt-3 border-t border-[#232328]">
              {!showSavePreset ? (
                <button
                  type="button"
                  onClick={() => setShowSavePreset(true)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-[#2C2C33] bg-[#1A1A1E] hover:bg-[#232328] text-xs font-medium text-[#E4E4E7] transition-colors"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-[#F2B705]" />
                  Save Current Look as Preset
                </button>
              ) : (
                <form onSubmit={handleSavePresetSubmit} className="space-y-2">
                  <input
                    type="text"
                    value={newPresetName}
                    onChange={(e) => setNewPresetName(e.target.value)}
                    placeholder="Preset name (e.g. Dusk Warmth)"
                    maxLength={24}
                    autoFocus
                    className="w-full px-3 py-2 rounded-md bg-[#0C0C0D] border border-[#2E2E35] focus:border-[#F2B705] focus:outline-none text-xs text-[#F4F4F5] placeholder-[#71717A]"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="flex-1 py-1.5 rounded-md bg-[#F2B705] text-[#0C0C0D] text-xs font-semibold hover:bg-[#F7C734] transition-colors"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSavePreset(false)}
                      className="px-3 py-1.5 rounded-md border border-[#2E2E35] text-xs text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* CROP TOOL */}
        {activeTool === 'crop' && (
          <div className="space-y-5">
            <div>
              <h3 className="text-xs font-medium text-[#D4D4D8] mb-2.5">Aspect Ratio</h3>
              <div className="grid grid-cols-4 gap-1.5">
                {ASPECT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectAspect(preset.id, preset.ratio)}
                    className={`py-2 px-1 rounded-md border text-xs font-mono tabular-nums transition-colors whitespace-nowrap ${
                      cropAspectId === preset.id
                        ? 'border-[#F2B705] bg-[#F2B705]/12 text-[#F2B705]'
                        : 'border-[#27272C] bg-[#0F0F11] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#3F3F46]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[#232328]">
              <h3 className="text-xs font-medium text-[#D4D4D8] mb-2.5">Orientation</h3>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => onRotate(-90)}
                  title="Rotate 90° left"
                  className="flex flex-col items-center gap-1 py-2.5 rounded-md border border-[#27272C] bg-[#0F0F11] hover:bg-[#1C1C20] text-[#D4D4D8] transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span className="text-[10px] text-[#9A9AA3]">-90°</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRotate(90)}
                  title="Rotate 90° right"
                  className="flex flex-col items-center gap-1 py-2.5 rounded-md border border-[#27272C] bg-[#0F0F11] hover:bg-[#1C1C20] text-[#D4D4D8] transition-colors"
                >
                  <RotateCw className="w-4 h-4" />
                  <span className="text-[10px] text-[#9A9AA3]">+90°</span>
                </button>
                <button
                  type="button"
                  onClick={onFlipH}
                  title="Flip horizontal"
                  className={`flex flex-col items-center gap-1 py-2.5 rounded-md border transition-colors ${
                    snapshot.transform.flipH
                      ? 'border-[#F2B705] bg-[#F2B705]/12 text-[#F2B705]'
                      : 'border-[#27272C] bg-[#0F0F11] hover:bg-[#1C1C20] text-[#D4D4D8]'
                  }`}
                >
                  <FlipHorizontal2 className="w-4 h-4" />
                  <span className="text-[10px]">Flip H</span>
                </button>
                <button
                  type="button"
                  onClick={onFlipV}
                  title="Flip vertical"
                  className={`flex flex-col items-center gap-1 py-2.5 rounded-md border transition-colors ${
                    snapshot.transform.flipV
                      ? 'border-[#F2B705] bg-[#F2B705]/12 text-[#F2B705]'
                      : 'border-[#27272C] bg-[#0F0F11] hover:bg-[#1C1C20] text-[#D4D4D8]'
                  }`}
                >
                  <FlipVertical2 className="w-4 h-4" />
                  <span className="text-[10px]">Flip V</span>
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-[#232328]">
              <StudioSlider
                label="Straighten"
                value={snapshot.transform.straighten}
                min={-30}
                max={30}
                step={0.5}
                suffix="°"
                onChange={onStraightenChange}
                onCommit={onCommit}
              />
            </div>

            <div className="pt-4 border-t border-[#232328] flex gap-2">
              <button
                type="button"
                onClick={onApplyCrop}
                className="flex-1 py-2 px-3 rounded-lg bg-[#F2B705] text-[#0C0C0D] text-xs font-semibold hover:bg-[#F7C734] transition-colors"
              >
                Apply Crop
              </button>
              <button
                type="button"
                onClick={onResetCrop}
                disabled={!hasActiveCrop && snapshot.transform.rotation === 0 && !snapshot.transform.flipH && !snapshot.transform.flipV && snapshot.transform.straighten === 0}
                className="py-2 px-3 rounded-lg border border-[#2E2E35] text-xs font-medium text-[#D4D4D8] hover:bg-[#1F1F24] disabled:opacity-40 transition-colors"
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {/* TEXT TOOL */}
        {activeTool === 'text' && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={onAddText}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-[#F2B705] text-[#0C0C0D] text-xs font-semibold hover:bg-[#F7C734] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add Text Layer
            </button>

            {snapshot.textLayers.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-[11px] font-medium text-[#9A9AA3]">Layers</h3>
                {snapshot.textLayers.map((layer) => (
                  <div
                    key={layer.id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border transition-colors ${
                      layer.id === selectedTextId
                        ? 'border-[#F2B705] bg-[#1D1B14]'
                        : 'border-[#27272C] bg-[#0F0F11] hover:border-[#3F3F46]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectText(layer.id)}
                      className="flex-1 min-w-0 text-left text-xs text-[#F4F4F5] truncate"
                    >
                      {layer.text.trim() || 'Empty text'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteText(layer.id)}
                      aria-label="Delete text layer"
                      className="p-1 text-[#71717A] hover:text-rose-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {selectedLayer ? (
              <div className="pt-4 border-t border-[#232328] space-y-4">
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1.5">Content</label>
                  <textarea
                    rows={2}
                    value={selectedLayer.text}
                    onChange={(e) => onUpdateText(selectedLayer.id, { text: e.target.value })}
                    onBlur={onCommit}
                    className="w-full px-3 py-2 rounded-md bg-[#0C0C0D] border border-[#2E2E35] focus:border-[#F2B705] focus:outline-none text-sm text-[#F4F4F5] resize-none"
                  />
                  <p className="mt-1 text-[11px] text-[#71717A]">
                    Drag the outline on the photo to reposition.
                  </p>
                </div>

                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1.5">Typeface</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        ['sans', 'DM Sans'],
                        ['display', 'Outfit'],
                        ['serif', 'Fraunces'],
                        ['mono', 'Mono'],
                      ] as [TextLayer['fontFamily'], string][]
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onUpdateText(selectedLayer.id, { fontFamily: id });
                          onCommit();
                        }}
                        className={`py-1.5 px-2 rounded-md border text-xs transition-colors ${
                          selectedLayer.fontFamily === id
                            ? 'border-[#F2B705] bg-[#F2B705]/12 text-[#F2B705]'
                            : 'border-[#27272C] bg-[#0F0F11] text-[#D4D4D8]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <StudioSlider
                  label="Size"
                  value={selectedLayer.fontSize}
                  min={2}
                  max={22}
                  defaultValue={7}
                  bipolar={false}
                  onChange={(v) => onUpdateText(selectedLayer.id, { fontSize: v })}
                  onCommit={onCommit}
                />

                <StudioSlider
                  label="Opacity"
                  value={selectedLayer.opacity}
                  min={15}
                  max={100}
                  defaultValue={100}
                  bipolar={false}
                  suffix="%"
                  onChange={(v) => onUpdateText(selectedLayer.id, { opacity: v })}
                  onCommit={onCommit}
                />

                {/* Alignment */}
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#A1A1AA]">Align</span>
                  <div className="flex items-center gap-1 p-0.5 bg-[#0F0F11] rounded-md border border-[#232328]">
                    {(
                      [
                        ['left', AlignLeft],
                        ['center', AlignCenter],
                        ['right', AlignRight],
                      ] as const
                    ).map(([align, Icon]) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() => {
                          onUpdateText(selectedLayer.id, { align });
                          onCommit();
                        }}
                        aria-label={`Align ${align}`}
                        className={`p-1.5 rounded transition-colors ${
                          selectedLayer.align === align
                            ? 'bg-[#232328] text-[#F2B705]'
                            : 'text-[#8C8C96] hover:text-[#F4F4F5]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Color swatches */}
                <div>
                  <span className="block text-xs text-[#A1A1AA] mb-2">Color</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {COLOR_SWATCHES.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => {
                          onUpdateText(selectedLayer.id, { color: swatch });
                          onCommit();
                        }}
                        aria-label={`Select color ${swatch}`}
                        style={{ backgroundColor: swatch }}
                        className={`w-6 h-6 rounded-full border transition-transform ${
                          selectedLayer.color.toUpperCase() === swatch.toUpperCase()
                            ? 'border-[#F2B705] scale-110 ring-2 ring-[#F2B705]/40'
                            : 'border-white/20 hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* Style toggles */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateText(selectedLayer.id, { shadow: !selectedLayer.shadow });
                      onCommit();
                    }}
                    className={`flex-1 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                      selectedLayer.shadow
                        ? 'border-[#F2B705] bg-[#F2B705]/12 text-[#F2B705]'
                        : 'border-[#27272C] bg-[#0F0F11] text-[#A1A1AA]'
                    }`}
                  >
                    Drop Shadow
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateText(selectedLayer.id, { background: !selectedLayer.background });
                      onCommit();
                    }}
                    className={`flex-1 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                      selectedLayer.background
                        ? 'border-[#F2B705] bg-[#F2B705]/12 text-[#F2B705]'
                        : 'border-[#27272C] bg-[#0F0F11] text-[#A1A1AA]'
                    }`}
                  >
                    Backdrop Box
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#71717A] leading-relaxed">
                Add a title, watermark, or caption. Drag directly on the canvas to position it anywhere inside the frame.
              </p>
            )}
          </div>
        )}

        {/* DRAW TOOL */}
        {activeTool === 'draw' && (
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0F0F11] rounded-lg border border-[#232328]">
              {(
                [
                  ['brush', 'Brush', Paintbrush],
                  ['highlighter', 'Marker', Highlighter],
                  ['eraser', 'Eraser', Eraser],
                ] as const
              ).map(([tool, label, Icon]) => (
                <button
                  key={tool}
                  type="button"
                  onClick={() => onDrawToolChange(tool)}
                  className={`flex flex-col items-center gap-1 py-2 rounded-md text-[11px] font-medium transition-colors ${
                    drawTool === tool
                      ? 'bg-[#232328] text-[#F2B705]'
                      : 'text-[#9A9AA3] hover:text-[#F4F4F5]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <StudioSlider
                label="Brush Size"
                value={Math.round(drawSize * 1000)}
                min={2}
                max={60}
                defaultValue={12}
                bipolar={false}
                onChange={(v) => onDrawSizeChange(v / 1000)}
              />
              {drawTool !== 'eraser' && (
                <StudioSlider
                  label="Opacity"
                  value={drawOpacity}
                  min={15}
                  max={100}
                  defaultValue={100}
                  bipolar={false}
                  suffix="%"
                  onChange={onDrawOpacityChange}
                />
              )}
            </div>

            {drawTool !== 'eraser' && (
              <div>
                <span className="block text-xs text-[#A1A1AA] mb-2">Ink Color</span>
                <div className="flex items-center gap-2 flex-wrap">
                  {COLOR_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() => onDrawColorChange(swatch)}
                      aria-label={`Brush color ${swatch}`}
                      style={{ backgroundColor: swatch }}
                      className={`w-6 h-6 rounded-full border transition-transform ${
                        drawColor.toUpperCase() === swatch.toUpperCase()
                          ? 'border-[#F2B705] scale-110 ring-2 ring-[#F2B705]/40'
                          : 'border-white/20 hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-[#232328] flex gap-2">
              <button
                type="button"
                onClick={onUndoStroke}
                disabled={snapshot.drawStrokes.length === 0}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-[#2E2E35] text-xs font-medium text-[#D4D4D8] hover:bg-[#1F1F24] disabled:opacity-40 transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
                Undo Stroke
              </button>
              <button
                type="button"
                onClick={onClearStrokes}
                disabled={snapshot.drawStrokes.length === 0}
                className="py-2 px-3 rounded-lg border border-[#2E2E35] text-xs font-medium text-[#D4D4D8] hover:text-rose-400 hover:border-rose-500/40 disabled:opacity-40 transition-colors"
              >
                Clear
              </button>
            </div>
            <p className="text-[11px] text-[#71717A]">
              Draw directly over the photograph. The eraser removes ink strokes without affecting the image.
            </p>
          </div>
        )}

        {/* FRAMES TOOL */}
        {activeTool === 'frames' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-2">
              {FRAME_STYLES.map((f) => {
                const isActive = snapshot.frame.style === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      onFrameChange({
                        style: f.id,
                        color: f.id === 'cinema' ? '#050505' : snapshot.frame.color,
                      });
                      onCommit();
                    }}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      isActive
                        ? 'border-[#F2B705] bg-[#F2B705]/10'
                        : 'border-[#27272C] bg-[#0F0F11] hover:border-[#3F3F46]'
                    }`}
                  >
                    <FramePreviewMini style={f.id} />
                    <span
                      className={`block mt-2 text-xs font-medium ${
                        isActive ? 'text-[#F2B705]' : 'text-[#D4D4D8]'
                      }`}
                    >
                      {f.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {snapshot.frame.style !== 'none' && (
              <>
                <StudioSlider
                  label={snapshot.frame.style === 'cinema' ? 'Bar Height' : 'Frame Width'}
                  value={snapshot.frame.width}
                  min={2}
                  max={18}
                  defaultValue={6}
                  bipolar={false}
                  suffix="%"
                  onChange={(v) => onFrameChange({ width: v })}
                  onCommit={onCommit}
                />

                <div>
                  <span className="block text-xs text-[#A1A1AA] mb-2">Frame Color</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {FRAME_COLOR_SWATCHES.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => {
                          onFrameChange({ color: swatch });
                          onCommit();
                        }}
                        aria-label={`Frame color ${swatch}`}
                        style={{ backgroundColor: swatch }}
                        className={`w-7 h-7 rounded-md border transition-transform ${
                          snapshot.frame.color.toUpperCase() === swatch.toUpperCase()
                            ? 'border-[#F2B705] scale-110 ring-2 ring-[#F2B705]/40'
                            : 'border-white/20 hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {snapshot.frame.style === 'polaroid' && (
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1.5">
                      Print Caption
                    </label>
                    <input
                      type="text"
                      value={snapshot.frame.caption}
                      onChange={(e) => onFrameChange({ caption: e.target.value })}
                      onBlur={onCommit}
                      placeholder="Write a date or note..."
                      maxLength={42}
                      className="w-full px-3 py-2 rounded-md bg-[#0C0C0D] border border-[#2E2E35] focus:border-[#F2B705] focus:outline-none text-xs text-[#F4F4F5] placeholder-[#71717A]"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

interface AccordionSectionProps {
  title: string;
  open: boolean;
  onToggle: () => void;
  onReset: () => void;
  children: React.ReactNode;
}

const AccordionSection: React.FC<AccordionSectionProps> = ({
  title,
  open,
  onToggle,
  onReset,
  children,
}) => (
  <div className="py-2.5 first:pt-1">
    <div className="flex items-center justify-between mb-1">
      <button
        type="button"
        onClick={onToggle}
        className="flex-1 flex items-center gap-1.5 text-left text-xs font-medium text-[#E4E4E7] hover:text-[#F4F4F5] transition-colors py-0.5"
      >
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#71717A] transition-transform duration-150 ${
            open ? 'rotate-0' : '-rotate-90'
          }`}
        />
        {title}
      </button>
      {open && (
        <button
          type="button"
          onClick={onReset}
          className="text-[10px] text-[#71717A] hover:text-[#F2B705] transition-colors px-1"
        >
          Reset
        </button>
      )}
    </div>
    {open && <div className="space-y-1 pt-1">{children}</div>}
  </div>
);

const FramePreviewMini: React.FC<{ style: FrameStyle }> = ({ style }) => {
  if (style === 'none') {
    return <div className="w-full h-9 rounded-sm bg-[#27272C]" />;
  }
  if (style === 'border') {
    return (
      <div className="w-full h-9 rounded-sm bg-[#E7E5DF] p-1.5 flex">
        <div className="w-full h-full bg-[#27272C]" />
      </div>
    );
  }
  if (style === 'matte') {
    return (
      <div className="w-full h-9 rounded-sm bg-[#F4F4F1] px-2 pt-1.5 pb-2.5 flex">
        <div className="w-full h-full bg-[#27272C]" />
      </div>
    );
  }
  if (style === 'polaroid') {
    return (
      <div className="w-full h-9 rounded-sm bg-[#F4F4F1] px-2 pt-1 pb-3 flex flex-col">
        <div className="w-full flex-1 bg-[#27272C]" />
      </div>
    );
  }
  return (
    <div className="w-full h-9 rounded-sm bg-[#27272C] flex flex-col justify-between overflow-hidden">
      <div className="h-1.5 bg-[#050505]" />
      <div className="h-1.5 bg-[#050505]" />
    </div>
  );
};
