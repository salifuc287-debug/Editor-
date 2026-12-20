export type ToolId = 'adjust' | 'filters' | 'crop' | 'text' | 'draw' | 'frames';

export interface Adjustments {
  // Light
  exposure: number;    // -100 to 100
  contrast: number;    // -100 to 100
  highlights: number;  // -100 to 100
  shadows: number;     // -100 to 100
  whites: number;      // -100 to 100
  blacks: number;      // -100 to 100
  // Color
  temperature: number; // -100 to 100 (cool to warm)
  tint: number;        // -100 to 100 (green to magenta)
  vibrance: number;    // -100 to 100
  saturation: number;  // -100 to 100
  // Effects
  fade: number;        // 0 to 100
  vignette: number;    // -100 to 100 (positive = darken edges, negative = brighten edges)
  grain: number;       // 0 to 100
  sepia: number;       // 0 to 100
  grayscale: number;   // 0 to 100
  // Detail
  sharpness: number;   // 0 to 100
  blur: number;        // 0 to 100
}

export interface CropRect {
  x: number; // normalized 0..1 relative to rotated/flipped frame
  y: number;
  width: number;
  height: number;
}

export interface TransformState {
  rotation: number;    // 0, 90, 180, 270
  straighten: number;  // -45 to 45 degrees
  flipH: boolean;
  flipV: boolean;
  crop: CropRect | null; // null means full image
}

export interface TextLayer {
  id: string;
  text: string;
  x: number; // normalized 0..1 of output photo area
  y: number; // normalized 0..1
  fontSize: number; // relative to min(width, height) percentage (e.g. 4..20)
  fontFamily: 'sans' | 'display' | 'serif' | 'mono';
  fontWeight: 'normal' | 'semibold' | 'bold';
  color: string;
  opacity: number; // 0..100
  align: 'left' | 'center' | 'right';
  shadow: boolean;
  background: boolean;
  backgroundColor: string;
}

export interface DrawPoint {
  x: number; // normalized 0..1 of photo area
  y: number;
}

export interface DrawStroke {
  id: string;
  tool: 'brush' | 'highlighter' | 'eraser';
  color: string;
  size: number; // relative to min(w, h) * 0.001..0.05
  opacity: number; // 10..100
  points: DrawPoint[];
}

export type FrameStyle = 'none' | 'border' | 'matte' | 'polaroid' | 'cinema';

export interface FrameSettings {
  style: FrameStyle;
  width: number; // 0..20 percentage
  color: string;
  caption: string;
}

export interface FilterPreset {
  id: string;
  name: string;
  category: 'color' | 'bw' | 'film' | 'custom';
  adjustments: Partial<Adjustments>;
}

export interface EditorSnapshot {
  adjustments: Adjustments;
  activePresetId: string | null;
  presetIntensity: number; // 0..100
  transform: TransformState;
  textLayers: TextLayer[];
  drawStrokes: DrawStroke[];
  frame: FrameSettings;
}

export interface SamplePhoto {
  id: string;
  title: string;
  category: string;
  meta: string;
  src: string;
  aspect: '4:3' | '3:4' | '16:9' | '1:1';
}

export type ExportFormat = 'image/jpeg' | 'image/png' | 'image/webp';

export interface HistogramData {
  r: number[];
  g: number[];
  b: number[];
  l: number[];
}

export const DEFAULT_ADJUSTMENTS: Adjustments = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  temperature: 0,
  tint: 0,
  vibrance: 0,
  saturation: 0,
  fade: 0,
  vignette: 0,
  grain: 0,
  sepia: 0,
  grayscale: 0,
  sharpness: 0,
  blur: 0,
};

export const DEFAULT_TRANSFORM: TransformState = {
  rotation: 0,
  straighten: 0,
  flipH: false,
  flipV: false,
  crop: null,
};

export const DEFAULT_FRAME: FrameSettings = {
  style: 'none',
  width: 6,
  color: '#F4F4F1',
  caption: '',
};

export const DEFAULT_SNAPSHOT: EditorSnapshot = {
  adjustments: { ...DEFAULT_ADJUSTMENTS },
  activePresetId: null,
  presetIntensity: 100,
  transform: { ...DEFAULT_TRANSFORM },
  textLayers: [],
  drawStrokes: [],
  frame: { ...DEFAULT_FRAME },
};
