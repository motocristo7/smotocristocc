/**
 * Product Photo Studio — standardized 1000×1000 px catalog image processor.
 *
 * Pipeline:
 *  1. Optional automatic background removal via border-clustered CIELAB modeling,
 *     gradient-aware edge-connected flood-fill, optional interior hole cleanup,
 *     isolated speck filtering, and soft edge feathering/de-fringing.
 *  2. Tight foreground bounding-box detection (with safe fallback).
 *  3. Proportional scaling inside an 800×800 px safe box (exact 10% margin on
 *     every side) centered on a pure white (#FFFFFF) 1000×1000 px canvas.
 *  4. Foreground-only auto brightness/contrast optimization + manual fine-tuning.
 *  5. Compression to WebP (default, with automatic JPEG fallback) or JPEG.
 */

export const STUDIO_CANVAS_SIZE = 1000;
export const STUDIO_MARGIN_RATIO = 0.1;
export const STUDIO_CONTENT_MAX_SIZE = Math.round(
  STUDIO_CANVAS_SIZE * (1 - STUDIO_MARGIN_RATIO * 2)
); // 800 px

export type StudioOutputFormat = 'image/webp' | 'image/jpeg';

export interface StudioProcessingOptions {
  /** Remove background automatically so the spare part rests on pure #FFFFFF. */
  removeBackground: boolean;
  /** Sensitivity from 10 (strict) to 85 (aggressive). Default 38. */
  bgTolerance: number;
  /** Also clear enclosed background holes (sprockets, brake discs, bearings, rings). */
  removeInteriorHoles: boolean;
  /** Soften contour edges and strip background color halos. */
  featherEdges: boolean;
  /** Apply gentle foreground-only auto-levels brightness/contrast optimization. */
  autoEnhance: boolean;
  /** Manual brightness shift (-40 to +40). Default 0. */
  brightness: number;
  /** Manual contrast shift (-40 to +50). Default 6. */
  contrast: number;
  /** Margin ratio on each side inside the 1000×1000 canvas. Default 0.1 (10%). */
  marginRatio?: number;
}

export const DEFAULT_STUDIO_OPTIONS: StudioProcessingOptions = {
  removeBackground: true,
  bgTolerance: 38,
  removeInteriorHoles: false,
  featherEdges: true,
  autoEnhance: true,
  brightness: 4,
  contrast: 8,
  marginRatio: STUDIO_MARGIN_RATIO,
};

export interface ForegroundBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
  isEmpty: boolean;
  foregroundPixels: number;
}

export interface CenteredPlacement {
  dx: number;
  dy: number;
  drawW: number;
  drawH: number;
  marginPx: number;
  maxBox: number;
}

export interface StudioRenderResult {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  bounds: ForegroundBounds;
  bgRemovedPercent: number;
  fallbackUsed: boolean;
  processingMs: number;
}

export interface StudioExportResult {
  file: File;
  blob: Blob;
  actualFormat: StudioOutputFormat;
  sizeBytes: number;
}

export interface BackgroundCluster {
  l: number;
  a: number;
  b: number;
  r: number;
  g: number;
  bl: number;
  count: number;
}

export interface BackgroundRemovalResult {
  /** RGBA byte array with removed background pixels set to alpha=0 (or feathered). */
  rgba: Uint8ClampedArray;
  /** Binary foreground mask (1 = foreground, 0 = background). */
  fgMask: Uint8Array;
  /** Total pixels classified as background (mask=0). */
  removedPixels: number;
  /** Total pixels in the image. */
  totalPixels: number;
  /** Prototypes discovered from image borders. */
  prototypes: BackgroundCluster[];
}

// ---------------------------------------------------------------------------
// Color science helpers (sRGB <-> CIELAB D65)
// ---------------------------------------------------------------------------

// Precompute sRGB -> linear lookup table for fast pixel conversion
const SRGB_TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function labF(t: number): number {
  return t > 0.008856451679 ? Math.cbrt(t) : 7.787037037 * t + 16 / 116;
}

export function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  const rl = SRGB_TO_LINEAR[r & 255];
  const gl = SRGB_TO_LINEAR[g & 255];
  const bl = SRGB_TO_LINEAR[b & 255];

  const x = (0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl) / 0.95047;
  const y = 0.2126729 * rl + 0.7151522 * gl + 0.072175 * bl;
  const z = (0.0193339 * rl + 0.119192 * gl + 0.9503041 * bl) / 1.08883;

  const fx = labF(x);
  const fy = labF(y);
  const fz = labF(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function deltaE(
  l1: number,
  a1: number,
  b1: number,
  l2: number,
  a2: number,
  b2: number
): number {
  const dl = l1 - l2;
  const da = a1 - a2;
  const db = b1 - b2;
  return Math.sqrt(dl * dl + da * da + db * db);
}

// ---------------------------------------------------------------------------
// Pure geometry & layout helpers
// ---------------------------------------------------------------------------

/**
 * Computes centered aspect-preserving draw coordinates inside a square studio
 * canvas of `canvasSize × canvasSize` with `marginRatio` padding on every side.
 * For 1000×1000 with 10% margin, the safe box is 800×800 centered at (100, 100).
 */
export function computeCenteredPlacement(
  srcWidth: number,
  srcHeight: number,
  canvasSize = STUDIO_CANVAS_SIZE,
  marginRatio = STUDIO_MARGIN_RATIO
): CenteredPlacement {
  const safeMargin = Math.max(0, Math.min(0.35, marginRatio));
  const marginPx = Math.round(canvasSize * safeMargin);
  const maxBox = Math.max(1, canvasSize - marginPx * 2);
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);

  const scale = Math.min(maxBox / safeW, maxBox / safeH);
  const drawW = Math.max(1, Math.round(safeW * scale));
  const drawH = Math.max(1, Math.round(safeH * scale));
  const dx = Math.round((canvasSize - drawW) / 2);
  const dy = Math.round((canvasSize - drawH) / 2);

  return { dx, dy, drawW, drawH, marginPx, maxBox };
}

/**
 * Computes the centered square crop region from a video or image frame so what
 * appears inside the square camera guide is what gets captured.
 */
export function computeSquareCrop(
  srcWidth: number,
  srcHeight: number,
  guideFraction = 1
): { sx: number; sy: number; size: number } {
  const minSide = Math.max(1, Math.min(srcWidth, srcHeight));
  const clampedFraction = Math.max(0.4, Math.min(1, guideFraction));
  const size = Math.max(1, Math.round(minSide * clampedFraction));
  const sx = Math.round((srcWidth - size) / 2);
  const sy = Math.round((srcHeight - size) / 2);
  return { sx, sy, size };
}

// ---------------------------------------------------------------------------
// Background removal engine (border clustering + gradient-aware flood-fill)
// ---------------------------------------------------------------------------

/**
 * Maps UI sensitivity slider (10..85) to a CIELAB ΔE threshold.
 */
export function toleranceToDeltaE(tolerance: number): number {
  const clamped = Math.max(5, Math.min(95, Number.isFinite(tolerance) ? tolerance : 38));
  return 6 + clamped * 0.44;
}

/**
 * Samples pixels along all 4 image edges and builds up to `maxClusters` dominant
 * CIELAB background color clusters so uneven lighting or slight gradients work cleanly.
 */
export function sampleBackgroundPrototypes(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  borderBandRatio = 0.035,
  maxClusters = 5
): BackgroundCluster[] {
  const band = Math.max(2, Math.min(18, Math.round(Math.min(width, height) * borderBandRatio)));
  const step = Math.max(1, Math.floor(Math.max(width, height) / 90));
  const clusters: BackgroundCluster[] = [];
  const mergeRadius = 11;

  const pushSample = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (rgba[idx + 3] < 40) return;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const bl = rgba[idx + 2];
    const [l, a, b] = rgbToLab(r, g, bl);

    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      const d = deltaE(l, a, b, c.l, c.a, c.b);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0 && bestDist <= mergeRadius) {
      const c = clusters[bestIdx];
      const nextCount = c.count + 1;
      c.l = (c.l * c.count + l) / nextCount;
      c.a = (c.a * c.count + a) / nextCount;
      c.b = (c.b * c.count + b) / nextCount;
      c.r = (c.r * c.count + r) / nextCount;
      c.g = (c.g * c.count + g) / nextCount;
      c.bl = (c.bl * c.count + bl) / nextCount;
      c.count = nextCount;
    } else {
      clusters.push({ l, a, b, r, g, bl, count: 1 });
    }
  };

  for (let x = 0; x < width; x += step) {
    for (let dy = 0; dy < band; dy += Math.max(1, Math.floor(band / 3))) {
      pushSample(x, dy);
      pushSample(x, height - 1 - dy);
    }
  }
  for (let y = band; y < height - band; y += step) {
    for (let dx = 0; dx < band; dx += Math.max(1, Math.floor(band / 3))) {
      pushSample(dx, y);
      pushSample(width - 1 - dx, y);
    }
  }

  clusters.sort((x, y) => y.count - x.count);
  const totalSamples = clusters.reduce((sum, c) => sum + c.count, 0);
  if (totalSamples === 0) return [];

  // Keep dominant background clusters (at least 6% of border samples, always keep top 1)
  const kept: BackgroundCluster[] = [];
  for (let i = 0; i < clusters.length && kept.length < maxClusters; i++) {
    if (i === 0 || clusters[i].count >= totalSamples * 0.06) {
      kept.push(clusters[i]);
    }
  }
  return kept;
}

function minDistanceToPrototypes(
  l: number,
  a: number,
  b: number,
  prototypes: BackgroundCluster[]
): { dist: number; cluster: BackgroundCluster } {
  let minD = Infinity;
  let best = prototypes[0];
  for (let i = 0; i < prototypes.length; i++) {
    const p = prototypes[i];
    // Slightly emphasize chromaticity (a, b) over lightness (l) so shadows on a
    // tabletop still count as background while colored parts separate sharply.
    const dl = (l - p.l) * 0.85;
    const da = (a - p.a) * 1.15;
    const db = (b - p.b) * 1.15;
    const d = Math.sqrt(dl * dl + da * da + db * db);
    if (d < minD) {
      minD = d;
      best = p;
    }
  }
  return { dist: minD, cluster: best };
}

/**
 * Removes background from raw RGBA pixels using border-connected flood-fill with
 * local gradient gating, optional enclosed-hole cleanup, speck removal, and feathering.
 */
export function removeBackgroundFromRgba(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: Pick<
    StudioProcessingOptions,
    'bgTolerance' | 'removeInteriorHoles' | 'featherEdges'
  >
): BackgroundRemovalResult {
  const totalPixels = width * height;
  const rgba = new Uint8ClampedArray(srcRgba);
  const fgMask = new Uint8Array(totalPixels);
  fgMask.fill(1);

  if (totalPixels === 0) {
    return { rgba, fgMask, removedPixels: 0, totalPixels: 0, prototypes: [] };
  }

  // Precompute CIELAB buffers for fast neighbor + prototype comparisons
  const lBuf = new Float32Array(totalPixels);
  const aBuf = new Float32Array(totalPixels);
  const bBuf = new Float32Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const o = i * 4;
    const [l, a, b] = rgbToLab(rgba[o], rgba[o + 1], rgba[o + 2]);
    lBuf[i] = l;
    aBuf[i] = a;
    bBuf[i] = b;
  }

  const prototypes = sampleBackgroundPrototypes(rgba, width, height);
  if (prototypes.length === 0) {
    return { rgba, fgMask, removedPixels: 0, totalPixels, prototypes: [] };
  }

  const baseThreshold = toleranceToDeltaE(options.bgTolerance);
  // Strict local edge jump prevents leaking across crisp white/silver object edges
  const localEdgeThreshold = Math.max(7, baseThreshold * 0.52);
  // Seeds along borders are checked with slightly looser margin to catch soft corners
  const seedThreshold = baseThreshold * 1.15;

  const isBg = new Uint8Array(totalPixels);
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const trySeed = (idx: number) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    if (rgba[idx * 4 + 3] < 24) {
      isBg[idx] = 1;
      queue[tail++] = idx;
      return;
    }
    const { dist } = minDistanceToPrototypes(lBuf[idx], aBuf[idx], bBuf[idx], prototypes);
    if (dist <= seedThreshold) {
      isBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x);
    trySeed((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(y * width);
    trySeed(y * width + (width - 1));
  }

  const checkNeighbor = (curIdx: number, nIdx: number) => {
    if (visited[nIdx]) return;
    visited[nIdx] = 1;

    if (rgba[nIdx * 4 + 3] < 24) {
      isBg[nIdx] = 1;
      queue[tail++] = nIdx;
      return;
    }

    const nl = lBuf[nIdx];
    const na = aBuf[nIdx];
    const nb = bBuf[nIdx];

    const { dist } = minDistanceToPrototypes(nl, na, nb, prototypes);
    if (dist > baseThreshold * 1.08) return;

    const localJump = deltaE(lBuf[curIdx], aBuf[curIdx], bBuf[curIdx], nl, na, nb);
    // Allow pixel into background if it's either clearly very close to a background
    // prototype OR transitions smoothly from an already-confirmed background pixel.
    if (dist <= baseThreshold * 0.62 || localJump <= localEdgeThreshold) {
      isBg[nIdx] = 1;
      queue[tail++] = nIdx;
    }
  };

  // 4-connected BFS flood-fill from image borders
  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;

    if (x > 0) checkNeighbor(idx, idx - 1);
    if (x < width - 1) checkNeighbor(idx, idx + 1);
    if (y > 0) checkNeighbor(idx, idx - width);
    if (y < height - 1) checkNeighbor(idx, idx + width);
  }

  // Optional pass: clear enclosed background holes (e.g. center hole of a sprocket,
  // bearing, brake disc, or gasket) matching the dominant border prototype tightly.
  if (options.removeInteriorHoles && prototypes.length > 0) {
    const holeThreshold = baseThreshold * 0.72;
    const primaryProtos = prototypes.slice(0, 2);
    for (let i = 0; i < totalPixels; i++) {
      if (isBg[i]) continue;
      if (rgba[i * 4 + 3] < 24) {
        isBg[i] = 1;
        continue;
      }
      const { dist } = minDistanceToPrototypes(lBuf[i], aBuf[i], bBuf[i], primaryProtos);
      if (dist <= holeThreshold) {
        isBg[i] = 1;
      }
    }
  }

  // Populate initial foreground mask
  for (let i = 0; i < totalPixels; i++) {
    fgMask[i] = isBg[i] ? 0 : 1;
  }

  // Remove tiny isolated foreground specks (dust/crumbs) via connected components
  // so stray noise on the table doesn't distort bounding-box centering.
  const minSpeckArea = Math.max(12, Math.floor(totalPixels * 0.0006));
  const compVisited = new Uint8Array(totalPixels);
  const compStack: number[] = [];
  const compPixels: number[] = [];
  const components: Array<{ area: number; pixels: number[] }> = [];
  let maxCompArea = 0;

  for (let i = 0; i < totalPixels; i++) {
    if (!fgMask[i] || compVisited[i]) continue;
    compVisited[i] = 1;
    compStack.length = 0;
    compPixels.length = 0;
    compStack.push(i);

    while (compStack.length > 0) {
      const cur = compStack.pop()!;
      compPixels.push(cur);
      const x = cur % width;
      const y = (cur - x) / width;

      if (x > 0 && fgMask[cur - 1] && !compVisited[cur - 1]) {
        compVisited[cur - 1] = 1;
        compStack.push(cur - 1);
      }
      if (x < width - 1 && fgMask[cur + 1] && !compVisited[cur + 1]) {
        compVisited[cur + 1] = 1;
        compStack.push(cur + 1);
      }
      if (y > 0 && fgMask[cur - width] && !compVisited[cur - width]) {
        compVisited[cur - width] = 1;
        compStack.push(cur - width);
      }
      if (y < height - 1 && fgMask[cur + width] && !compVisited[cur + width]) {
        compVisited[cur + width] = 1;
        compStack.push(cur + width);
      }
    }

    const area = compPixels.length;
    if (area > maxCompArea) maxCompArea = area;
    if (area < minSpeckArea) {
      for (let k = 0; k < area; k++) {
        fgMask[compPixels[k]] = 0;
        isBg[compPixels[k]] = 1;
      }
    } else if (area < totalPixels * 0.004) {
      // Track small secondary fragments so we can discard isolated dust far from the part
      components.push({ area, pixels: compPixels.slice() });
    }
  }

  // Only remove secondary small islands if there is a clear dominant subject (> 5% of frame)
  if (maxCompArea > totalPixels * 0.05) {
    for (const comp of components) {
      if (comp.area < maxCompArea * 0.008) {
        for (let k = 0; k < comp.pixels.length; k++) {
          fgMask[comp.pixels[k]] = 0;
          isBg[comp.pixels[k]] = 1;
        }
      }
    }
  }

  // Apply transparency and optional soft contour feathering / color halo removal
  let removedPixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    if (!fgMask[i]) {
      rgba[i * 4 + 3] = 0;
      removedPixels++;
    }
  }

  if (options.featherEdges) {
    const alphaCopy = new Uint8Array(totalPixels);
    for (let i = 0; i < totalPixels; i++) alphaCopy[i] = rgba[i * 4 + 3];

    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x;
        if (!fgMask[idx]) continue;

        let bgNeighbors = 0;
        if (!fgMask[idx - 1]) bgNeighbors++;
        if (!fgMask[idx + 1]) bgNeighbors++;
        if (!fgMask[idx - width]) bgNeighbors++;
        if (!fgMask[idx + width]) bgNeighbors++;
        if (!fgMask[idx - width - 1]) bgNeighbors++;
        if (!fgMask[idx - width + 1]) bgNeighbors++;
        if (!fgMask[idx + width - 1]) bgNeighbors++;
        if (!fgMask[idx + width + 1]) bgNeighbors++;

        if (bgNeighbors === 0) continue;

        const { dist } = minDistanceToPrototypes(lBuf[idx], aBuf[idx], bBuf[idx], prototypes);
        // Smooth edge alpha proportional to distance from background color & neighbor count
        const closeness = Math.max(0, 1 - dist / Math.max(12, baseThreshold * 1.45));
        const neighborFactor = bgNeighbors / 8;
        const fade = Math.min(0.82, closeness * 0.65 + neighborFactor * 0.35);
        const o = idx * 4;
        rgba[o + 3] = Math.round(alphaCopy[idx] * (1 - fade));

        // Mild neutral de-fringing so colored tabletops don't leave a tinted rim on #FFFFFF
        const r = rgba[o];
        const g = rgba[o + 1];
        const b = rgba[o + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const desat = Math.min(0.45, neighborFactor * 0.5);
        rgba[o] = Math.round(r + (luma - r) * desat);
        rgba[o + 1] = Math.round(g + (luma - g) * desat);
        rgba[o + 2] = Math.round(b + (luma - b) * desat);
      }
    }
  }

  return { rgba, fgMask, removedPixels, totalPixels, prototypes };
}

// ---------------------------------------------------------------------------
// Bounding box detection
// ---------------------------------------------------------------------------

/**
 * Finds the tight bounding box of visible foreground pixels inside an RGBA buffer.
 */
export function findForegroundBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 30
): ForegroundBounds {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let foregroundPixels = 0;

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const a = rgba[(row + x) * 4 + 3];
      if (a >= alphaThreshold) {
        foregroundPixels++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      minX: 0,
      minY: 0,
      maxX: Math.max(0, width - 1),
      maxY: Math.max(0, height - 1),
      width,
      height,
      isEmpty: true,
      foregroundPixels: 0,
    };
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    isEmpty: false,
    foregroundPixels,
  };
}

// ---------------------------------------------------------------------------
// Brightness & contrast optimization (foreground-aware)
// ---------------------------------------------------------------------------

/**
 * Enhances brightness and contrast using foreground-only luminance percentiles
 * when `autoEnhance` is enabled, plus manual adjustments. Pure white background
 * pixels are ignored during analysis so they never skew auto-exposure.
 */
export function optimizeRgbaTone(
  rgba: Uint8ClampedArray,
  fgMask: Uint8Array | null,
  options: Pick<StudioProcessingOptions, 'autoEnhance' | 'brightness' | 'contrast'>
): void {
  const totalPixels = rgba.length / 4;
  if (totalPixels === 0) return;

  let autoGain = 1;
  let autoOffset = 0;

  if (options.autoEnhance) {
    const hist = new Uint32Array(256);
    let count = 0;
    for (let i = 0; i < totalPixels; i++) {
      if (fgMask && !fgMask[i]) continue;
      const o = i * 4;
      if (rgba[o + 3] < 40) continue;
      const luma = Math.min(
        255,
        Math.max(0, Math.round(0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2]))
      );
      hist[luma]++;
      count++;
    }

    if (count > 50) {
      const lowTarget = Math.floor(count * 0.02);
      const highTarget = Math.floor(count * 0.985);
      let acc = 0;
      let pLow = 0;
      let pHigh = 255;
      for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc >= lowTarget) {
          pLow = i;
          break;
        }
      }
      acc = 0;
      for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc >= highTarget) {
          pHigh = i;
          break;
        }
      }

      const span = pHigh - pLow;
      if (span >= 32) {
        // Gentle blend (55%) so dark rubber parts remain rich and bright chrome stays crisp
        const targetGain = Math.min(1.32, Math.max(0.95, 232 / span));
        const targetOffset = -pLow * targetGain + 10;
        autoGain = 1 + (targetGain - 1) * 0.55;
        autoOffset = Math.max(-22, Math.min(28, targetOffset * 0.55));
      }
    }
  }

  const manualBrightness = Math.max(-60, Math.min(60, options.brightness)) * 1.1;
  const manualContrast = Math.max(-60, Math.min(60, options.contrast));
  const cFactor = (259 * (manualContrast * 2.1 + 255)) / (255 * (259 - manualContrast * 2.1));

  // Build 256-entry LUT so tone processing runs in < 5ms for 1,000,000 pixels
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    let v = i * autoGain + autoOffset;
    v = cFactor * (v - 128) + 128 + manualBrightness;
    lut[i] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
  }

  for (let i = 0; i < totalPixels; i++) {
    if (fgMask && !fgMask[i]) continue;
    const o = i * 4;
    if (rgba[o + 3] === 0) continue;
    rgba[o] = lut[rgba[o]];
    rgba[o + 1] = lut[rgba[o + 1]];
    rgba[o + 2] = lut[rgba[o + 2]];
  }
}

// ---------------------------------------------------------------------------
// Browser Canvas orchestration
// ---------------------------------------------------------------------------

/**
 * Loads an image File or Blob into a working square-friendly canvas (max 1000 px
 * on the longest side) so pixel processing stays snappy on mobile and desktop.
 */
export async function loadImageFileToWorkingCanvas(
  file: File | Blob,
  maxWorkingSide = STUDIO_CANVAS_SIZE
): Promise<HTMLCanvasElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo cargar la imagen seleccionada.'));
      el.src = objectUrl;
    });

    const srcW = Math.max(1, img.naturalWidth || img.width);
    const srcH = Math.max(1, img.naturalHeight || img.height);
    const scale = Math.min(1, maxWorkingSide / Math.max(srcW, srcH));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('No se pudo inicializar el lienzo de procesamiento.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, dstW, dstH);
    return canvas;
  } finally {
    try {
      URL.revokeObjectURL(objectUrl);
    } catch {
      // ignore
    }
  }
}

/**
 * Captures the centered square region from a live `<video>` element into a
 * working canvas matching the exact square guide displayed in the camera UI.
 */
export function captureSquareFromVideo(
  video: HTMLVideoElement,
  guideFraction = 1,
  targetSize = STUDIO_CANVAS_SIZE
): HTMLCanvasElement {
  const vw = video.videoWidth || 0;
  const vh = video.videoHeight || 0;
  if (vw <= 0 || vh <= 0) {
    throw new Error('La cámara aún no está lista. Intenta capturar nuevamente.');
  }
  const crop = computeSquareCrop(vw, vh, guideFraction);
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No se pudo capturar el fotograma de la cámara.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(video, crop.sx, crop.sy, crop.size, crop.size, 0, 0, targetSize, targetSize);
  return canvas;
}

/**
 * Processes a working source canvas into a standardized 1000×1000 px pure-white
 * studio image with automatic background removal, tight centering with 10% margin,
 * and brightness/contrast optimization.
 */
export function renderStudioPhotoCanvas(
  sourceCanvas: HTMLCanvasElement,
  options: StudioProcessingOptions
): StudioRenderResult {
  const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;

  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) {
    throw new Error('No se pudo leer los píxeles de la foto.');
  }
  const srcImageData = srcCtx.getImageData(0, 0, srcW, srcH);

  let processedRgba: Uint8ClampedArray;
  let fgMask: Uint8Array | null = null;
  let bgRemovedPercent = 0;
  let fallbackUsed = false;

  if (options.removeBackground) {
    const removal = removeBackgroundFromRgba(srcImageData.data, srcW, srcH, {
      bgTolerance: options.bgTolerance,
      removeInteriorHoles: options.removeInteriorHoles,
      featherEdges: options.featherEdges,
    });
    const boundsCheck = findForegroundBounds(removal.rgba, srcW, srcH, 30);
    const minValidFg = removal.totalPixels * 0.008;

    // Guard against over-removal (e.g. extreme tolerance erasing the entire part)
    if (boundsCheck.isEmpty || boundsCheck.foregroundPixels < minValidFg) {
      processedRgba = new Uint8ClampedArray(srcImageData.data);
      fgMask = null;
      bgRemovedPercent = 0;
      fallbackUsed = true;
    } else {
      processedRgba = removal.rgba;
      fgMask = removal.fgMask;
      bgRemovedPercent = Math.round((removal.removedPixels / Math.max(1, removal.totalPixels)) * 100);
    }
  } else {
    processedRgba = new Uint8ClampedArray(srcImageData.data);
  }

  // Tone optimization on the foreground only
  optimizeRgbaTone(processedRgba, fgMask, {
    autoEnhance: options.autoEnhance,
    brightness: options.brightness,
    contrast: options.contrast,
  });

  // Paint processed image to an offscreen cutout canvas
  const cutoutCanvas = document.createElement('canvas');
  cutoutCanvas.width = srcW;
  cutoutCanvas.height = srcH;
  const cutoutCtx = cutoutCanvas.getContext('2d');
  if (!cutoutCtx) {
    throw new Error('No se pudo generar el recorte de la imagen.');
  }
  const outImageData = cutoutCtx.createImageData(srcW, srcH);
  outImageData.data.set(processedRgba);
  cutoutCtx.putImageData(outImageData, 0, 0);

  // Determine tight bounds for centering
  const bounds =
    options.removeBackground && !fallbackUsed
      ? findForegroundBounds(processedRgba, srcW, srcH, 28)
      : findForegroundBounds(processedRgba, srcW, srcH, 10);

  const cropX = bounds.isEmpty ? 0 : bounds.minX;
  const cropY = bounds.isEmpty ? 0 : bounds.minY;
  const cropW = bounds.isEmpty ? srcW : bounds.width;
  const cropH = bounds.isEmpty ? srcH : bounds.height;

  // Render onto standardized 1000×1000 px pure white (#FFFFFF) canvas with 10% margin
  const studioCanvas = document.createElement('canvas');
  studioCanvas.width = STUDIO_CANVAS_SIZE;
  studioCanvas.height = STUDIO_CANVAS_SIZE;
  const studioCtx = studioCanvas.getContext('2d');
  if (!studioCtx) {
    throw new Error('No se pudo crear el lienzo estándar de 1000×1000.');
  }

  studioCtx.fillStyle = '#FFFFFF';
  studioCtx.fillRect(0, 0, STUDIO_CANVAS_SIZE, STUDIO_CANVAS_SIZE);

  const placement = computeCenteredPlacement(
    cropW,
    cropH,
    STUDIO_CANVAS_SIZE,
    options.marginRatio ?? STUDIO_MARGIN_RATIO
  );

  studioCtx.imageSmoothingEnabled = true;
  studioCtx.imageSmoothingQuality = 'high';
  studioCtx.drawImage(
    cutoutCanvas,
    cropX,
    cropY,
    cropW,
    cropH,
    placement.dx,
    placement.dy,
    placement.drawW,
    placement.drawH
  );

  const endMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    canvas: studioCanvas,
    width: STUDIO_CANVAS_SIZE,
    height: STUDIO_CANVAS_SIZE,
    bounds,
    bgRemovedPercent,
    fallbackUsed,
    processingMs: Math.max(1, Math.round(endMs - startMs)),
  };
}

/**
 * Compresses the standardized 1000×1000 studio canvas into a WebP or JPEG File.
 * Automatically falls back to JPEG if the browser does not support WebP encoding.
 */
export async function exportStudioCanvasToFile(
  canvas: HTMLCanvasElement,
  filenameBase = 'repuesto_estudio',
  format: StudioOutputFormat = 'image/webp',
  quality = 0.88
): Promise<StudioExportResult> {
  const safeBase =
    filenameBase
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'repuesto_estudio';

  const encode = (mime: StudioOutputFormat, q: number): Promise<Blob | null> =>
    new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), mime, q);
    });

  let blob = await encode(format, quality);
  let actualFormat: StudioOutputFormat = format;

  if (!blob || (format === 'image/webp' && blob.type !== 'image/webp')) {
    blob = await encode('image/jpeg', Math.min(0.92, quality));
    actualFormat = 'image/jpeg';
  }

  if (!blob) {
    throw new Error('No se pudo comprimir la foto procesada.');
  }

  const ext = actualFormat === 'image/webp' ? 'webp' : 'jpg';
  const file = new File([blob], `${safeBase}_1000x1000.${ext}`, {
    type: actualFormat,
    lastModified: Date.now(),
  });

  return {
    file,
    blob,
    actualFormat,
    sizeBytes: blob.size,
  };
}
