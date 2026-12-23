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

export type StudioMaterialPresetId = 'metal_holes' | 'dark_rubber' | 'light_plastic';

export interface StudioProcessingOptions {
  /** Remove background automatically so the spare part rests on pure #FFFFFF. */
  removeBackground: boolean;
  /** Sensitivity from 10 (strict) to 85 (aggressive). Default 36. */
  bgTolerance: number;
  /** Clear true enclosed background holes (sprockets, brake discs, brackets, rings) while keeping chrome glints. */
  removeInteriorHoles: boolean;
  /** Edge barrier precision (20..95) using Sobel gradients to protect thin metal edges and teeth. */
  edgePrecision: number;
  /** Color-unmixing halo reduction strength (0..100) to eliminate gray/tinted rims on #FFFFFF. */
  haloReduction: number;
  /** Soften contour edges and strip background color halos. */
  featherEdges: boolean;
  /** Apply gentle foreground-only auto-levels brightness/contrast optimization. */
  autoEnhance: boolean;
  /** Manual brightness shift (-40 to +40). Default 4. */
  brightness: number;
  /** Manual contrast shift (-40 to +50). Default 10. */
  contrast: number;
  /** Margin ratio on each side inside the 1000×1000 canvas. Default 0.1 (10%). */
  marginRatio?: number;
}

export const DEFAULT_STUDIO_OPTIONS: StudioProcessingOptions = {
  removeBackground: true,
  bgTolerance: 36,
  removeInteriorHoles: true,
  edgePrecision: 68,
  haloReduction: 80,
  featherEdges: true,
  autoEnhance: true,
  brightness: 4,
  contrast: 10,
  marginRatio: STUDIO_MARGIN_RATIO,
};

export interface StudioMaterialPreset {
  id: StudioMaterialPresetId;
  label: string;
  description: string;
  options: Partial<StudioProcessingOptions>;
}

export const STUDIO_MATERIAL_PRESETS: StudioMaterialPreset[] = [
  {
    id: 'metal_holes',
    label: 'Metálicas / Huecos',
    description: 'Coronas, discos, soportes y piezas con perforaciones',
    options: {
      removeBackground: true,
      bgTolerance: 36,
      removeInteriorHoles: true,
      edgePrecision: 68,
      haloReduction: 80,
      featherEdges: true,
      autoEnhance: true,
      brightness: 4,
      contrast: 10,
    },
  },
  {
    id: 'dark_rubber',
    label: 'Oscuras / Caucho',
    description: 'Cauchos, gomas, forros y piezas negras sin halo gris',
    options: {
      removeBackground: true,
      bgTolerance: 42,
      removeInteriorHoles: true,
      edgePrecision: 58,
      haloReduction: 88,
      featherEdges: true,
      autoEnhance: true,
      brightness: 6,
      contrast: 12,
    },
  },
  {
    id: 'light_plastic',
    label: 'Claras / Plástico',
    description: 'Tapas blancas, plateadas o empaques claros',
    options: {
      removeBackground: true,
      bgTolerance: 24,
      removeInteriorHoles: false,
      edgePrecision: 82,
      haloReduction: 65,
      featherEdges: true,
      autoEnhance: true,
      brightness: 2,
      contrast: 6,
    },
  },
];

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
  holesCleanedCount: number;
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
  /** RGBA byte array with removed background pixels set to alpha=0 (or feathered/unmixed). */
  rgba: Uint8ClampedArray;
  /** Binary foreground mask (1 = foreground, 0 = background). */
  fgMask: Uint8Array;
  /** Total pixels classified as background (mask=0). */
  removedPixels: number;
  /** Number of true enclosed background holes cleaned (sprockets, discs, brackets). */
  holesCleanedCount: number;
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
 * Removes background from raw RGBA pixels using:
 *  - Border-clustered CIELAB background modeling
 *  - Sobel edge-magnitude barrier (protects thin sprocket teeth, brackets & bright metal rims)
 *  - Gradient-aware edge-connected flood-fill
 *  - Connected-component uniform enclosed-hole cleanup (punches true holes while keeping chrome glints)
 *  - Dust/speck removal
 *  - Two-ring RGB foreground-color unmixing & anti-aliasing (eliminates gray/tinted halos on #FFFFFF)
 */
export function removeBackgroundFromRgba(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: Pick<
    StudioProcessingOptions,
    'bgTolerance' | 'removeInteriorHoles' | 'featherEdges'
  > & {
    edgePrecision?: number;
    haloReduction?: number;
  }
): BackgroundRemovalResult {
  const totalPixels = width * height;
  const rgba = new Uint8ClampedArray(srcRgba);
  const fgMask = new Uint8Array(totalPixels);
  fgMask.fill(1);

  if (totalPixels === 0) {
    return {
      rgba,
      fgMask,
      removedPixels: 0,
      holesCleanedCount: 0,
      totalPixels: 0,
      prototypes: [],
    };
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

  // Precompute Sobel gradient magnitude on luminance + scaled chroma for sharp metallic edge barriers
  const gradBuf = new Float32Array(totalPixels);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      const gxl =
        -lBuf[idx - width - 1] +
        lBuf[idx - width + 1] -
        2 * lBuf[idx - 1] +
        2 * lBuf[idx + 1] -
        lBuf[idx + width - 1] +
        lBuf[idx + width + 1];
      const gyl =
        -lBuf[idx - width - 1] -
        2 * lBuf[idx - width] -
        lBuf[idx - width + 1] +
        lBuf[idx + width - 1] +
        2 * lBuf[idx + width] +
        lBuf[idx + width + 1];
      const gxa = aBuf[idx + 1] - aBuf[idx - 1];
      const gya = aBuf[idx + width] - aBuf[idx - width];
      const gxb = bBuf[idx + 1] - bBuf[idx - 1];
      const gyb = bBuf[idx + width] - bBuf[idx - width];
      // Normalize Sobel 3x3 factor (~1/4) + chroma edge weight
      const lMag = Math.sqrt(gxl * gxl + gyl * gyl) * 0.25;
      const cMag = Math.sqrt(gxa * gxa + gya * gya + gxb * gxb + gyb * gyb) * 1.1;
      gradBuf[idx] = lMag + cMag;
    }
  }

  const prototypes = sampleBackgroundPrototypes(rgba, width, height);
  if (prototypes.length === 0) {
    return {
      rgba,
      fgMask,
      removedPixels: 0,
      holesCleanedCount: 0,
      totalPixels,
      prototypes: [],
    };
  }

  const edgePrecision = Math.max(20, Math.min(95, options.edgePrecision ?? 68));
  const haloReduction = Math.max(0, Math.min(100, options.haloReduction ?? 80)) / 100;

  const baseThreshold = toleranceToDeltaE(options.bgTolerance);
  // Strict local edge jump prevents leaking across crisp white/silver object edges
  const localEdgeThreshold = Math.max(6, baseThreshold * (0.72 - edgePrecision * 0.004));
  // Sobel edge barrier strength (higher edgePrecision -> lower barrier threshold -> sharper stop on metal teeth)
  const edgeBarrier = Math.max(7.5, 29 - edgePrecision * 0.22);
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
    const onStrongEdge = gradBuf[nIdx] >= edgeBarrier;

    // Never cross a sharp metallic edge unless the pixel itself matches the background
    // prototype extremely closely (avoids eating into steel teeth or chrome faces).
    if (onStrongEdge && dist > baseThreshold * 0.42) return;

    if (dist <= baseThreshold * 0.56 || (localJump <= localEdgeThreshold && !onStrongEdge)) {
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

  // Smart enclosed-hole detection for sprockets, brake discs, brackets, bearings & rings.
  // Evaluates each enclosed background-like region as a connected component:
  // real holes show the flat tabletop/wall color (low internal variance + close chroma/L match),
  // whereas metallic specular highlights & labels have strong variance or brightness shifts.
  let holesCleanedCount = 0;
  if (options.removeInteriorHoles && prototypes.length > 0) {
    const holeDistThreshold = Math.min(14, Math.max(7, baseThreshold * 0.62));
    const maxHoleBrighterL = 5.0; // Reject bright chrome/specular glints above background luminance
    const holeProtoLimit = Math.min(3, prototypes.length);
    const primaryProtos = prototypes.slice(0, holeProtoLimit);
    const candidateMask = new Uint8Array(totalPixels);

    for (let i = 0; i < totalPixels; i++) {
      if (isBg[i]) continue;
      if (rgba[i * 4 + 3] < 24) {
        isBg[i] = 1;
        continue;
      }
      const { dist, cluster } = minDistanceToPrototypes(lBuf[i], aBuf[i], bBuf[i], primaryProtos);
      const brighterL = lBuf[i] - cluster.l;
      if (dist <= holeDistThreshold && brighterL <= maxHoleBrighterL + 1.5) {
        candidateMask[i] = 1;
      }
    }

    const minHoleArea = Math.max(8, Math.floor(totalPixels * 0.00012));
    const maxHoleVarianceL = 11.5; // Flat background surface showing through a real hole
    const holeVisited = new Uint8Array(totalPixels);
    const holeStack: number[] = [];
    const holePixels: number[] = [];

    for (let i = 0; i < totalPixels; i++) {
      if (!candidateMask[i] || holeVisited[i]) continue;
      holeVisited[i] = 1;
      holeStack.length = 0;
      holePixels.length = 0;
      holeStack.push(i);

      let sumL = 0;
      let sumL2 = 0;
      let sumA = 0;
      let sumB = 0;
      let touchesBorder = false;
      let coreMatches = 0;

      while (holeStack.length > 0) {
        const cur = holeStack.pop()!;
        holePixels.push(cur);
        const l = lBuf[cur];
        const a = aBuf[cur];
        const b = bBuf[cur];
        sumL += l;
        sumL2 += l * l;
        sumA += a;
        sumB += b;

        const { dist, cluster } = minDistanceToPrototypes(l, a, b, primaryProtos);
        if (dist <= holeDistThreshold * 0.78 && l - cluster.l <= maxHoleBrighterL) {
          coreMatches++;
        }

        const x = cur % width;
        const y = (cur - x) / width;
        if (x === 0 || x === width - 1 || y === 0 || y === height - 1) {
          touchesBorder = true;
        }

        if (x > 0 && candidateMask[cur - 1] && !holeVisited[cur - 1]) {
          holeVisited[cur - 1] = 1;
          holeStack.push(cur - 1);
        }
        if (x < width - 1 && candidateMask[cur + 1] && !holeVisited[cur + 1]) {
          holeVisited[cur + 1] = 1;
          holeStack.push(cur + 1);
        }
        if (y > 0 && candidateMask[cur - width] && !holeVisited[cur - width]) {
          holeVisited[cur - width] = 1;
          holeStack.push(cur - width);
        }
        if (y < height - 1 && candidateMask[cur + width] && !holeVisited[cur + width]) {
          holeVisited[cur + width] = 1;
          holeStack.push(cur + width);
        }
      }

      const area = holePixels.length;
      if (touchesBorder || area < minHoleArea) continue;

      const meanL = sumL / area;
      const meanA = sumA / area;
      const meanB = sumB / area;
      const varianceL = Math.max(0, sumL2 / area - meanL * meanL);
      const stdDevL = Math.sqrt(varianceL);
      const meanMatch = minDistanceToPrototypes(meanL, meanA, meanB, primaryProtos);
      const meanBrighterL = meanL - meanMatch.cluster.l;

      // Verify chroma (a, b) consistency and ensure the region isn't a brighter specular glint
      const chromaDiff = Math.sqrt(
        Math.pow(meanA - meanMatch.cluster.a, 2) +
          Math.pow(meanB - meanMatch.cluster.b, 2)
      );
      const isTrueUniformHole =
        meanMatch.dist <= holeDistThreshold * 0.88 &&
        meanBrighterL <= maxHoleBrighterL &&
        chromaDiff <= Math.max(6.5, holeDistThreshold * 0.45) &&
        stdDevL <= maxHoleVarianceL &&
        coreMatches >= area * 0.45;

      if (isTrueUniformHole) {
        for (let k = 0; k < area; k++) {
          isBg[holePixels[k]] = 1;
        }
        holesCleanedCount++;
      }
    }
  }

  // Populate initial foreground mask
  for (let i = 0; i < totalPixels; i++) {
    fgMask[i] = isBg[i] ? 0 : 1;
  }

  // Remove tiny isolated foreground specks (dust/crumbs) via connected components
  // so stray noise on the table doesn't distort bounding-box centering.
  const minSpeckArea = Math.max(12, Math.floor(totalPixels * 0.00055));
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

  // Build solid interior indicator (foreground pixels NOT touching background)
  // so anti-halo color unmixing pulls true metal/rubber colors from inside the part.
  const isSolidInterior = new Uint8Array(totalPixels);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      if (
        fgMask[idx] &&
        fgMask[idx - 1] &&
        fgMask[idx + 1] &&
        fgMask[idx - width] &&
        fgMask[idx + width]
      ) {
        isSolidInterior[idx] = 1;
      }
    }
  }

  // Trim weak single-pixel gray overhang fringes that cling to outer/hole contours
  if (haloReduction > 0.25) {
    const trimList: number[] = [];
    const fringeDistLimit = baseThreshold * (0.95 + haloReduction * 0.25);
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x;
        if (!fgMask[idx] || isSolidInterior[idx]) continue;

        let bgNeighbors = 0;
        if (!fgMask[idx - 1]) bgNeighbors++;
        if (!fgMask[idx + 1]) bgNeighbors++;
        if (!fgMask[idx - width]) bgNeighbors++;
        if (!fgMask[idx + width]) bgNeighbors++;
        if (!fgMask[idx - width - 1]) bgNeighbors++;
        if (!fgMask[idx - width + 1]) bgNeighbors++;
        if (!fgMask[idx + width - 1]) bgNeighbors++;
        if (!fgMask[idx + width + 1]) bgNeighbors++;

        if (bgNeighbors >= 5) {
          const { dist } = minDistanceToPrototypes(lBuf[idx], aBuf[idx], bBuf[idx], prototypes);
          if (dist <= fringeDistLimit) {
            trimList.push(idx);
          }
        }
      }
    }
    for (let k = 0; k < trimList.length; k++) {
      const idx = trimList[k];
      fgMask[idx] = 0;
      isBg[idx] = 1;
    }
  }

  // Apply transparency to background pixels
  let removedPixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    if (!fgMask[i]) {
      rgba[i * 4 + 3] = 0;
      removedPixels++;
    }
  }

  // Anti-halo color unmixing + smooth contour alpha matting (removes gray/tabletop halos on #FFFFFF)
  if (options.featherEdges || haloReduction > 0) {
    const origCopy = new Uint8ClampedArray(rgba);

    // Mark contour band: ring 1 (touches bg) and ring 2 (touches ring 1) for true 2-ring anti-halo unmixing
    const isHaloRing = new Uint8Array(totalPixels);
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const idx = row + x;
        if (!fgMask[idx]) continue;
        if (
          !fgMask[idx - 1] ||
          !fgMask[idx + 1] ||
          !fgMask[idx - width] ||
          !fgMask[idx + width] ||
          !fgMask[idx - width - 1] ||
          !fgMask[idx - width + 1] ||
          !fgMask[idx + width - 1] ||
          !fgMask[idx + width + 1]
        ) {
          isHaloRing[idx] = 1;
        }
      }
    }
    if (haloReduction > 0.25) {
      for (let y = 1; y < height - 1; y++) {
        const row = y * width;
        for (let x = 1; x < width - 1; x++) {
          const idx = row + x;
          if (!fgMask[idx] || isHaloRing[idx]) continue;
          if (
            isHaloRing[idx - 1] === 1 ||
            isHaloRing[idx + 1] === 1 ||
            isHaloRing[idx - width] === 1 ||
            isHaloRing[idx + width] === 1
          ) {
            isHaloRing[idx] = 2;
          }
        }
      }
    }

    for (let y = 2; y < height - 2; y++) {
      const row = y * width;
      for (let x = 2; x < width - 2; x++) {
        const idx = row + x;
        const ring = isHaloRing[idx];
        if (!fgMask[idx] || ring === 0) continue;

        let bgNeighbors = 0;
        if (!fgMask[idx - 1]) bgNeighbors++;
        if (!fgMask[idx + 1]) bgNeighbors++;
        if (!fgMask[idx - width]) bgNeighbors++;
        if (!fgMask[idx + width]) bgNeighbors++;
        if (!fgMask[idx - width - 1]) bgNeighbors++;
        if (!fgMask[idx - width + 1]) bgNeighbors++;
        if (!fgMask[idx + width - 1]) bgNeighbors++;
        if (!fgMask[idx + width + 1]) bgNeighbors++;

        const o = idx * 4;
        const pR = origCopy[o];
        const pG = origCopy[o + 1];
        const pB = origCopy[o + 2];
        const { dist, cluster } = minDistanceToPrototypes(
          lBuf[idx],
          aBuf[idx],
          bBuf[idx],
          prototypes
        );

        // Average nearby deep interior foreground color in 7x7 window, preferring
        // pixels completely outside the contour halo band.
        let sumDeepR = 0;
        let sumDeepG = 0;
        let sumDeepB = 0;
        let deepCount = 0;
        let sumFgR = 0;
        let sumFgG = 0;
        let sumFgB = 0;
        let fgCount = 0;
        const minDeepDelta = Math.max(baseThreshold * 1.45, 32);
        for (let dy = -3; dy <= 3; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          const rOff = ny * width;
          for (let dx = -3; dx <= 3; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width || (dx === 0 && dy === 0)) continue;
            const nIdx = rOff + nx;
            if (isSolidInterior[nIdx]) {
              const no = nIdx * 4;
              const nr = origCopy[no];
              const ng = origCopy[no + 1];
              const nb = origCopy[no + 2];
              sumFgR += nr;
              sumFgG += ng;
              sumFgB += nb;
              fgCount++;
              const nDist = deltaE(lBuf[nIdx], aBuf[nIdx], bBuf[nIdx], cluster.l, cluster.a, cluster.b);
              if (isHaloRing[nIdx] === 0 && nDist > minDeepDelta) {
                sumDeepR += nr;
                sumDeepG += ng;
                sumDeepB += nb;
                deepCount++;
              }
            }
          }
        }
        if (deepCount > 0) {
          sumFgR = sumDeepR;
          sumFgG = sumDeepG;
          sumFgB = sumDeepB;
          fgCount = deepCount;
        }

        let estAlpha = 1;
        if (fgCount > 0) {
          const fgR = sumFgR / fgCount;
          const fgG = sumFgG / fgCount;
          const fgB = sumFgB / fgCount;

          // Project observed edge pixel onto the Bg -> Fg line segment for true alpha estimate
          const vR = fgR - cluster.r;
          const vG = fgG - cluster.g;
          const vB = fgB - cluster.bl;
          const vLen2 = vR * vR + vG * vG + vB * vB;
          if (vLen2 > 45) {
            const wR = pR - cluster.r;
            const wG = pG - cluster.g;
            const wB = pB - cluster.bl;
            const proj = (wR * vR + wG * vG + wB * vB) / vLen2;
            estAlpha = Math.max(0.08, Math.min(1, proj));
          }

          // Decontaminate edge RGB by pulling away from background color toward true interior color
          if (haloReduction > 0 && estAlpha < 0.98) {
            const pull = Math.min(1, (1 - estAlpha * 0.25) * haloReduction * 1.15);
            rgba[o] = Math.round(pR + (fgR - pR) * pull);
            rgba[o + 1] = Math.round(pG + (fgG - pG) * pull);
            rgba[o + 2] = Math.round(pB + (fgB - pB) * pull);
          }
        }

        if (options.featherEdges) {
          const closeness = Math.max(0, 1 - dist / Math.max(12, baseThreshold * 1.38));
          const neighborFactor = bgNeighbors / 8;
          const alphaFromDist = Math.max(0.1, 1 - Math.min(0.88, closeness * 0.72 + neighborFactor * 0.28));
          const blendedAlpha =
            fgCount > 0
              ? Math.min(alphaFromDist, estAlpha * 0.85 + 0.15)
              : alphaFromDist;
          rgba[o + 3] = Math.round(origCopy[o + 3] * blendedAlpha);
        }
      }
    }
  }

  return {
    rgba,
    fgMask,
    removedPixels,
    holesCleanedCount,
    totalPixels,
    prototypes,
  };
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
  let holesCleanedCount = 0;
  let fallbackUsed = false;

  if (options.removeBackground) {
    const removal = removeBackgroundFromRgba(srcImageData.data, srcW, srcH, {
      bgTolerance: options.bgTolerance,
      removeInteriorHoles: options.removeInteriorHoles,
      edgePrecision: options.edgePrecision,
      haloReduction: options.haloReduction,
      featherEdges: options.featherEdges,
    });
    const boundsCheck = findForegroundBounds(removal.rgba, srcW, srcH, 30);
    const minValidFg = removal.totalPixels * 0.008;

    // Guard against over-removal (e.g. extreme tolerance erasing the entire part)
    if (boundsCheck.isEmpty || boundsCheck.foregroundPixels < minValidFg) {
      processedRgba = new Uint8ClampedArray(srcImageData.data);
      fgMask = null;
      bgRemovedPercent = 0;
      holesCleanedCount = 0;
      fallbackUsed = true;
    } else {
      processedRgba = removal.rgba;
      fgMask = removal.fgMask;
      bgRemovedPercent = Math.round((removal.removedPixels / Math.max(1, removal.totalPixels)) * 100);
      holesCleanedCount = removal.holesCleanedCount;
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
    holesCleanedCount,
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
