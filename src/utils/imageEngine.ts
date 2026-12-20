import {
  Adjustments,
  CropRect,
  DrawStroke,
  EditorSnapshot,
  ExportFormat,
  HistogramData,
  TextLayer,
  TransformState,
} from '../types/editor';

export interface RenderOptions {
  /** Max pixel dimension for long edge (undefined = full native resolution) */
  maxDimension?: number;
  /** Render full uncropped frame (used when Crop tool overlay is active) */
  ignoreCrop?: boolean;
  /** Bypass color adjustments/filters (used for Original comparison view) */
  originalOnly?: boolean;
  /** Bypass frame & annotations (used for clean crop/original previews) */
  skipFrame?: boolean;
  skipOverlays?: boolean;
  /** Override output canvas element to reuse memory */
  targetCanvas?: HTMLCanvasElement;
}

export interface PhotoRect {
  x: number;
  y: number;
  width: number;
  height: number;
  canvasWidth: number;
  canvasHeight: number;
}

const FONT_MAP: Record<TextLayer['fontFamily'], string> = {
  sans: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  display: '"Outfit", ui-sans-serif, system-ui, sans-serif',
  serif: '"Fraunces", ui-serif, Georgia, serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
};

const WEIGHT_MAP: Record<TextLayer['fontWeight'], string> = {
  normal: '400',
  semibold: '600',
  bold: '700',
};

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

/** Fast deterministic hash for stable film grain across slider drags */
function grainNoise(index: number): number {
  let x = (index * 374761393 + 668265263) | 0;
  x = ((x ^ (x >> 13)) * 1274126177) | 0;
  x = x ^ (x >> 16);
  return (x & 0xff) / 127.5 - 1;
}

/** Compute dimensions after 90° step rotation */
export function getRotatedBaseSize(
  srcW: number,
  srcH: number,
  rotation: number
): { width: number; height: number } {
  const r = ((rotation % 360) + 360) % 360;
  if (r === 90 || r === 270) {
    return { width: srcH, height: srcW };
  }
  return { width: srcW, height: srcH };
}

/** Minimum uniform zoom factor so straightening never leaves empty triangles */
function getStraightenScale(w: number, h: number, angleDeg: number): number {
  const rad = Math.abs((angleDeg * Math.PI) / 180);
  if (rad < 0.0001) return 1;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return Math.max(
    (w * cos + h * sin) / w,
    (w * sin + h * cos) / h
  );
}

/** Compute framed canvas size and inner photo placement */
export function computeFrameLayout(
  photoW: number,
  photoH: number,
  frame: EditorSnapshot['frame']
): PhotoRect {
  if (frame.style === 'none' || frame.width <= 0) {
    return {
      x: 0,
      y: 0,
      width: photoW,
      height: photoH,
      canvasWidth: photoW,
      canvasHeight: photoH,
    };
  }

  const base = Math.min(photoW, photoH);
  const pad = Math.round(base * (frame.width / 100));

  if (frame.style === 'border') {
    return {
      x: pad,
      y: pad,
      width: photoW,
      height: photoH,
      canvasWidth: photoW + pad * 2,
      canvasHeight: photoH + pad * 2,
    };
  }

  if (frame.style === 'matte') {
    const side = Math.round(pad * 1.15);
    const top = Math.round(pad * 1.15);
    const bottom = Math.round(pad * 1.75);
    return {
      x: side,
      y: top,
      width: photoW,
      height: photoH,
      canvasWidth: photoW + side * 2,
      canvasHeight: photoH + top + bottom,
    };
  }

  if (frame.style === 'polaroid') {
    const side = Math.max(12, Math.round(pad * 0.9));
    const top = Math.max(12, Math.round(pad * 0.9));
    const bottom = Math.max(36, Math.round(base * (0.14 + frame.width * 0.006)));
    return {
      x: side,
      y: top,
      width: photoW,
      height: photoH,
      canvasWidth: photoW + side * 2,
      canvasHeight: photoH + top + bottom,
    };
  }

  // cinema letterbox bars inside canvas height
  return {
    x: 0,
    y: 0,
    width: photoW,
    height: photoH,
    canvasWidth: photoW,
    canvasHeight: photoH,
  };
}

export function hasNonDefaultAdjustments(adj: Adjustments): boolean {
  return (
    adj.exposure !== 0 ||
    adj.contrast !== 0 ||
    adj.highlights !== 0 ||
    adj.shadows !== 0 ||
    adj.whites !== 0 ||
    adj.blacks !== 0 ||
    adj.temperature !== 0 ||
    adj.tint !== 0 ||
    adj.vibrance !== 0 ||
    adj.saturation !== 0 ||
    adj.fade !== 0 ||
    adj.vignette !== 0 ||
    adj.grain !== 0 ||
    adj.sepia !== 0 ||
    adj.grayscale !== 0 ||
    adj.sharpness !== 0 ||
    adj.blur !== 0
  );
}

/** Apply all pixel-level adjustments directly on an ImageData buffer */
function applyPixelAdjustments(
  imageData: ImageData,
  adj: Adjustments,
  width: number,
  height: number
): void {
  const data = imageData.data;
  const len = data.length;

  const exposureMul = Math.pow(2, adj.exposure / 66);
  const contrastFactor = Math.pow((adj.contrast + 100) / 100, 1.55);
  const highlights = adj.highlights / 100;
  const shadows = adj.shadows / 100;
  const whites = adj.whites / 100;
  const blacks = adj.blacks / 100;
  const temp = adj.temperature * 0.65;
  const tint = adj.tint * 0.55;
  const vibrance = adj.vibrance / 100;
  const sat = 1 + adj.saturation / 100;
  const fade = adj.fade / 100;
  const sepiaMix = adj.sepia / 100;
  const grayMix = adj.grayscale / 100;
  const grainAmt = (adj.grain / 100) * 34;

  const needsColorLoop =
    adj.exposure !== 0 ||
    adj.contrast !== 0 ||
    adj.highlights !== 0 ||
    adj.shadows !== 0 ||
    adj.whites !== 0 ||
    adj.blacks !== 0 ||
    adj.temperature !== 0 ||
    adj.tint !== 0 ||
    adj.vibrance !== 0 ||
    adj.saturation !== 0 ||
    adj.fade !== 0 ||
    adj.sepia !== 0 ||
    adj.grayscale !== 0 ||
    adj.grain !== 0;

  if (needsColorLoop) {
    for (let i = 0; i < len; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];

      // 1. Exposure
      if (adj.exposure !== 0) {
        r *= exposureMul;
        g *= exposureMul;
        b *= exposureMul;
      }

      // 2. White Balance (Temperature & Tint)
      if (temp !== 0 || tint !== 0) {
        r += temp + tint * 0.45;
        g -= tint * 0.55;
        b -= temp - tint * 0.45;
      }

      // 3. Luminance-masked tonal controls (Highlights, Shadows, Whites, Blacks)
      if (highlights !== 0 || shadows !== 0 || whites !== 0 || blacks !== 0) {
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const clampedLum = lum < 0 ? 0 : lum > 1 ? 1 : lum;

        let toneShift = 0;
        if (shadows !== 0) {
          const shadowMask = Math.pow(1 - clampedLum, 1.8);
          toneShift += shadows * shadowMask * 68;
        }
        if (highlights !== 0) {
          const highlightMask = Math.pow(clampedLum, 1.8);
          toneShift += highlights * highlightMask * 68;
        }
        if (blacks !== 0) {
          const blackMask = Math.pow(1 - clampedLum, 3.2);
          toneShift += blacks * blackMask * 56;
        }
        if (whites !== 0) {
          const whiteMask = Math.pow(clampedLum, 3.2);
          toneShift += whites * whiteMask * 56;
        }
        r += toneShift;
        g += toneShift;
        b += toneShift;
      }

      // 4. Contrast around mid-gray
      if (adj.contrast !== 0) {
        r = (r - 128) * contrastFactor + 128;
        g = (g - 128) * contrastFactor + 128;
        b = (b - 128) * contrastFactor + 128;
      }

      // 5. Saturation & Vibrance
      if (adj.saturation !== 0 || adj.vibrance !== 0) {
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        let satFactor = sat;
        if (adj.vibrance !== 0) {
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const currentSat = maxC > 0 ? (maxC - minC) / 255 : 0;
          satFactor *= 1 + vibrance * (1 - currentSat) * 1.15;
        }
        r = gray + (r - gray) * satFactor;
        g = gray + (g - gray) * satFactor;
        b = gray + (b - gray) * satFactor;
      }

      // 6. Grayscale mix
      if (grayMix > 0) {
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        r = r * (1 - grayMix) + gray * grayMix;
        g = g * (1 - grayMix) + gray * grayMix;
        b = b * (1 - grayMix) + gray * grayMix;
      }

      // 7. Sepia mix
      if (sepiaMix > 0) {
        const sr = 0.393 * r + 0.769 * g + 0.189 * b;
        const sg = 0.349 * r + 0.686 * g + 0.168 * b;
        const sb = 0.272 * r + 0.534 * g + 0.131 * b;
        r = r * (1 - sepiaMix) + sr * sepiaMix;
        g = g * (1 - sepiaMix) + sg * sepiaMix;
        b = b * (1 - sepiaMix) + sb * sepiaMix;
      }

      // 8. Matte Fade (lift black floor & slightly compress highlights)
      if (fade > 0) {
        const lift = fade * 34;
        const compress = 1 - fade * 0.12;
        r = r * compress + lift;
        g = g * compress + lift;
        b = b * compress + lift;
      }

      // 9. Deterministic Film Grain
      if (grainAmt > 0) {
        const n = grainNoise(i >> 2) * grainAmt;
        r += n;
        g += n;
        b += n;
      }

      data[i] = clampByte(r);
      data[i + 1] = clampByte(g);
      data[i + 2] = clampByte(b);
    }
  }

  // 10. Sharpness (3x3 unsharp mask convolution)
  if (adj.sharpness > 0) {
    const amount = (adj.sharpness / 100) * 0.85;
    const copy = new Uint8ClampedArray(data);
    const stride = width * 4;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * stride + x * 4;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          const blur =
            (copy[idx - stride + c] +
              copy[idx + stride + c] +
              copy[idx - 4 + c] +
              copy[idx + 4 + c]) *
            0.25;
          data[idx + c] = clampByte(center + (center - blur) * amount * 2.2);
        }
      }
    }
  }
}

/** Render freehand strokes on a separate layer so erasers never punch through the photo */
function renderDrawLayer(
  ctx: CanvasRenderingContext2D,
  strokes: DrawStroke[],
  photoX: number,
  photoY: number,
  photoW: number,
  photoH: number
): void {
  if (strokes.length === 0) return;
  const layer = document.createElement('canvas');
  layer.width = Math.max(1, Math.round(photoW));
  layer.height = Math.max(1, Math.round(photoH));
  const lctx = layer.getContext('2d');
  if (!lctx) return;

  const base = Math.min(photoW, photoH);
  lctx.lineCap = 'round';
  lctx.lineJoin = 'round';

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    lctx.save();
    const widthPx = Math.max(1.5, base * stroke.size);
    lctx.lineWidth = widthPx;
    if (stroke.tool === 'eraser') {
      lctx.globalCompositeOperation = 'destination-out';
      lctx.globalAlpha = 1;
      lctx.strokeStyle = '#000';
      lctx.fillStyle = '#000';
    } else {
      lctx.globalCompositeOperation = 'source-over';
      lctx.globalAlpha =
        stroke.tool === 'highlighter'
          ? (stroke.opacity / 100) * 0.42
          : stroke.opacity / 100;
      lctx.strokeStyle = stroke.color;
      lctx.fillStyle = stroke.color;
    }

    if (stroke.points.length === 1) {
      const p = stroke.points[0];
      lctx.beginPath();
      lctx.arc(p.x * photoW, p.y * photoH, widthPx / 2, 0, Math.PI * 2);
      lctx.fill();
    } else {
      lctx.beginPath();
      lctx.moveTo(stroke.points[0].x * photoW, stroke.points[0].y * photoH);
      for (let i = 1; i < stroke.points.length; i++) {
        const prev = stroke.points[i - 1];
        const curr = stroke.points[i];
        const midX = ((prev.x + curr.x) / 2) * photoW;
        const midY = ((prev.y + curr.y) / 2) * photoH;
        lctx.quadraticCurveTo(prev.x * photoW, prev.y * photoH, midX, midY);
      }
      const last = stroke.points[stroke.points.length - 1];
      lctx.lineTo(last.x * photoW, last.y * photoH);
      lctx.stroke();
    }
    lctx.restore();
  }

  ctx.drawImage(layer, photoX, photoY, photoW, photoH);
}

/** Render crisp text overlays relative to inner photo dimensions */
function renderTextLayers(
  ctx: CanvasRenderingContext2D,
  layers: TextLayer[],
  photoX: number,
  photoY: number,
  photoW: number,
  photoH: number
): void {
  if (layers.length === 0) return;
  const base = Math.min(photoW, photoH);

  for (const layer of layers) {
    if (!layer.text.trim()) continue;
    ctx.save();
    const fontSizePx = Math.max(12, Math.round(base * (layer.fontSize / 100)));
    ctx.font = `${WEIGHT_MAP[layer.fontWeight]} ${fontSizePx}px ${FONT_MAP[layer.fontFamily]}`;
    ctx.textAlign = layer.align;
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = layer.opacity / 100;

    const lines = layer.text.split('\n');
    const lineHeight = fontSizePx * 1.24;
    const totalHeight = lines.length * lineHeight;
    const anchorX = photoX + layer.x * photoW;
    const anchorY = photoY + layer.y * photoH;

    if (layer.background) {
      let maxW = 0;
      for (const line of lines) {
        const m = ctx.measureText(line).width;
        if (m > maxW) maxW = m;
      }
      const padX = fontSizePx * 0.45;
      const padY = fontSizePx * 0.25;
      let bgX = anchorX - maxW / 2 - padX;
      if (layer.align === 'left') bgX = anchorX - padX;
      if (layer.align === 'right') bgX = anchorX - maxW - padX;
      const bgY = anchorY - totalHeight / 2 - padY;

      ctx.fillStyle = layer.backgroundColor;
      const r = Math.min(10, fontSizePx * 0.22);
      ctx.beginPath();
      ctx.roundRect(bgX, bgY, maxW + padX * 2, totalHeight + padY * 2, r);
      ctx.fill();
    }

    if (layer.shadow && !layer.background) {
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = Math.max(4, fontSizePx * 0.22);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.max(2, fontSizePx * 0.06);
    }

    ctx.fillStyle = layer.color;
    lines.forEach((line, idx) => {
      const ly = anchorY - totalHeight / 2 + lineHeight * (idx + 0.5);
      ctx.fillText(line, anchorX, ly);
    });
    ctx.restore();
  }
}

/** Main PhotoStudio rendering pipeline */
export function renderEditedCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  snapshot: EditorSnapshot,
  options: RenderOptions = {}
): { canvas: HTMLCanvasElement; photoRect: PhotoRect } {
  const srcW =
    source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const srcH =
    source instanceof HTMLImageElement ? source.naturalHeight : source.height;

  const transform: TransformState = snapshot.transform;
  const baseRot = getRotatedBaseSize(srcW, srcH, transform.rotation);

  // Determine crop rect in normalized rotated-base coordinates
  const crop: CropRect =
    options.ignoreCrop || !transform.crop
      ? { x: 0, y: 0, width: 1, height: 1 }
      : transform.crop;

  const unscaledPhotoW = Math.max(1, Math.round(baseRot.width * crop.width));
  const unscaledPhotoH = Math.max(1, Math.round(baseRot.height * crop.height));

  // Scale down for interactive preview if maxDimension specified
  let scale = 1;
  if (options.maxDimension && Math.max(unscaledPhotoW, unscaledPhotoH) > options.maxDimension) {
    scale = options.maxDimension / Math.max(unscaledPhotoW, unscaledPhotoH);
  }

  const photoW = Math.max(1, Math.round(unscaledPhotoW * scale));
  const photoH = Math.max(1, Math.round(unscaledPhotoH * scale));

  // 1. Render transformed photo into intermediate working buffer
  const workCanvas = document.createElement('canvas');
  workCanvas.width = photoW;
  workCanvas.height = photoH;
  const wctx = workCanvas.getContext('2d', { willReadFrequently: true });
  if (!wctx) {
    const fallback = options.targetCanvas ?? document.createElement('canvas');
    fallback.width = 1;
    fallback.height = 1;
    return {
      canvas: fallback,
      photoRect: { x: 0, y: 0, width: 1, height: 1, canvasWidth: 1, canvasHeight: 1 },
    };
  }

  wctx.save();
  // Soft blur using native canvas filter before pixel grading
  if (!options.originalOnly && snapshot.adjustments.blur > 0) {
    const blurPx = (snapshot.adjustments.blur / 100) * Math.max(6, Math.min(photoW, photoH) * 0.025);
    wctx.filter = `blur(${blurPx.toFixed(2)}px)`;
  }

  // Translate to rotated/full base coordinates offset by crop origin
  const fullScaledW = baseRot.width * scale;
  const fullScaledH = baseRot.height * scale;
  const straightenScale = getStraightenScale(fullScaledW, fullScaledH, transform.straighten);

  wctx.translate(
    -crop.x * fullScaledW + fullScaledW / 2,
    -crop.y * fullScaledH + fullScaledH / 2
  );
  wctx.rotate(((transform.rotation + transform.straighten) * Math.PI) / 180);
  wctx.scale(
    (transform.flipH ? -1 : 1) * straightenScale,
    (transform.flipV ? -1 : 1) * straightenScale
  );

  const drawW = srcW * scale;
  const drawH = srcH * scale;
  wctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
  wctx.restore();

  // 2. Apply real pixel adjustments
  if (!options.originalOnly && hasNonDefaultAdjustments(snapshot.adjustments)) {
    const imgData = wctx.getImageData(0, 0, photoW, photoH);
    applyPixelAdjustments(imgData, snapshot.adjustments, photoW, photoH);
    wctx.putImageData(imgData, 0, 0);

    // Vignette radial overlay
    if (snapshot.adjustments.vignette !== 0) {
      const v = snapshot.adjustments.vignette / 100;
      const cx = photoW / 2;
      const cy = photoH / 2;
      const outerR = Math.hypot(cx, cy);
      const innerR = outerR * 0.34;
      const grad = wctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
      if (v > 0) {
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.88, v * 0.85)})`);
      } else {
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(1, `rgba(255,255,255,${Math.min(0.75, Math.abs(v) * 0.65)})`);
      }
      wctx.fillStyle = grad;
      wctx.fillRect(0, 0, photoW, photoH);
    }
  }

  // 3. Compose frame + photo + draw strokes + text layers onto final canvas
  const useFrame = !options.skipFrame && !options.ignoreCrop && !options.originalOnly;
  const frameRect = useFrame
    ? computeFrameLayout(photoW, photoH, snapshot.frame)
    : { x: 0, y: 0, width: photoW, height: photoH, canvasWidth: photoW, canvasHeight: photoH };

  const outCanvas = options.targetCanvas ?? document.createElement('canvas');
  outCanvas.width = frameRect.canvasWidth;
  outCanvas.height = frameRect.canvasHeight;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) {
    return { canvas: outCanvas, photoRect: frameRect };
  }

  // Draw frame background
  if (useFrame && snapshot.frame.style !== 'none' && snapshot.frame.style !== 'cinema') {
    ctx.fillStyle = snapshot.frame.color;
    ctx.fillRect(0, 0, frameRect.canvasWidth, frameRect.canvasHeight);
  } else {
    ctx.clearRect(0, 0, frameRect.canvasWidth, frameRect.canvasHeight);
  }

  // Draw graded photo
  ctx.drawImage(workCanvas, frameRect.x, frameRect.y, frameRect.width, frameRect.height);

  // Subtle hairline around photo inside light/dark matte frames
  if (useFrame && (snapshot.frame.style === 'matte' || snapshot.frame.style === 'polaroid')) {
    ctx.strokeStyle =
      snapshot.frame.color.toLowerCase() === '#050505' ||
      snapshot.frame.color.toLowerCase() === '#141416' ||
      snapshot.frame.color.toLowerCase() === '#2c2a27'
        ? 'rgba(255,255,255,0.14)'
        : 'rgba(0,0,0,0.08)';
    ctx.lineWidth = Math.max(1, Math.round(Math.min(photoW, photoH) * 0.002));
    ctx.strokeRect(frameRect.x, frameRect.y, frameRect.width, frameRect.height);
  }

  // Draw Polaroid caption
  if (useFrame && snapshot.frame.style === 'polaroid' && snapshot.frame.caption.trim()) {
    const bottomSpace = frameRect.canvasHeight - (frameRect.y + frameRect.height);
    const captionSize = Math.max(12, Math.round(bottomSpace * 0.34));
    ctx.save();
    ctx.font = `500 ${captionSize}px "Fraunces", Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const isDark = ['#050505', '#141416', '#2c2a27'].includes(
      snapshot.frame.color.toLowerCase()
    );
    ctx.fillStyle = isDark ? 'rgba(244,244,245,0.86)' : 'rgba(24,24,27,0.82)';
    ctx.fillText(
      snapshot.frame.caption,
      frameRect.canvasWidth / 2,
      frameRect.y + frameRect.height + bottomSpace * 0.5
    );
    ctx.restore();
  }

  // Cinema bars
  if (useFrame && snapshot.frame.style === 'cinema' && snapshot.frame.width > 0) {
    const barH = Math.round(frameRect.height * (snapshot.frame.width / 100) * 0.9);
    ctx.fillStyle = snapshot.frame.color === '#F4F4F1' || snapshot.frame.color === '#FFFFFF'
      ? '#050505'
      : snapshot.frame.color;
    ctx.fillRect(0, 0, frameRect.canvasWidth, barH);
    ctx.fillRect(0, frameRect.canvasHeight - barH, frameRect.canvasWidth, barH);
  }

  // 4. Overlays (Brush Strokes + Text)
  if (!options.skipOverlays && !options.originalOnly) {
    renderDrawLayer(
      ctx,
      snapshot.drawStrokes,
      frameRect.x,
      frameRect.y,
      frameRect.width,
      frameRect.height
    );
    renderTextLayers(
      ctx,
      snapshot.textLayers,
      frameRect.x,
      frameRect.y,
      frameRect.width,
      frameRect.height
    );
  }

  return { canvas: outCanvas, photoRect: frameRect };
}

/** Generate a small preset thumbnail data URL */
export function renderPresetThumbnail(
  source: HTMLImageElement | HTMLCanvasElement,
  adjustments: Adjustments
): string {
  const thumbCanvas = document.createElement('canvas');
  const snapshot: EditorSnapshot = {
    adjustments,
    activePresetId: null,
    presetIntensity: 100,
    transform: { rotation: 0, straighten: 0, flipH: false, flipV: false, crop: null },
    textLayers: [],
    drawStrokes: [],
    frame: { style: 'none', width: 0, color: '#000', caption: '' },
  };
  renderEditedCanvas(source, snapshot, {
    maxDimension: 140,
    skipFrame: true,
    skipOverlays: true,
    targetCanvas: thumbCanvas,
  });
  return thumbCanvas.toDataURL('image/jpeg', 0.72);
}

/** Compute 64-bin RGB + Luminance histogram from rendered canvas */
export function computeHistogram(canvas: HTMLCanvasElement): HistogramData {
  const bins = 64;
  const r = new Array<number>(bins).fill(0);
  const g = new Array<number>(bins).fill(0);
  const b = new Array<number>(bins).fill(0);
  const l = new Array<number>(bins).fill(0);

  const sampleSize = 180;
  const tmp = document.createElement('canvas');
  tmp.width = sampleSize;
  tmp.height = Math.max(1, Math.round((canvas.height / Math.max(1, canvas.width)) * sampleSize));
  const ctx = tmp.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { r, g, b, l };

  ctx.drawImage(canvas, 0, 0, tmp.width, tmp.height);
  const data = ctx.getImageData(0, 0, tmp.width, tmp.height).data;
  const factor = bins / 256;

  for (let i = 0; i < data.length; i += 4) {
    const rv = data[i];
    const gv = data[i + 1];
    const bv = data[i + 2];
    const lv = 0.299 * rv + 0.587 * gv + 0.114 * bv;
    r[Math.min(bins - 1, Math.floor(rv * factor))]++;
    g[Math.min(bins - 1, Math.floor(gv * factor))]++;
    b[Math.min(bins - 1, Math.floor(bv * factor))]++;
    l[Math.min(bins - 1, Math.floor(lv * factor))]++;
  }

  let maxVal = 1;
  for (let i = 0; i < bins; i++) {
    maxVal = Math.max(maxVal, r[i], g[i], b[i], l[i]);
  }
  for (let i = 0; i < bins; i++) {
    r[i] /= maxVal;
    g[i] /= maxVal;
    b[i] /= maxVal;
    l[i] /= maxVal;
  }

  return { r, g, b, l };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob),
      format,
      format === 'image/png' ? undefined : quality
    );
  });
}

/** Compute crop rectangle centered for a target aspect ratio */
export function fitCropToAspect(
  baseW: number,
  baseH: number,
  targetRatio: number | null
): CropRect {
  if (!targetRatio) {
    return { x: 0.05, y: 0.05, width: 0.9, height: 0.9 };
  }
  const baseRatio = baseW / baseH;
  let w = 1;
  let h = 1;
  if (targetRatio > baseRatio) {
    h = baseRatio / targetRatio;
  } else {
    w = targetRatio / baseRatio;
  }
  // Slightly inset so handles are immediately visible and inviting
  const inset = 0.96;
  w *= inset;
  h *= inset;
  return {
    x: (1 - w) / 2,
    y: (1 - h) / 2,
    width: w,
    height: h,
  };
}
