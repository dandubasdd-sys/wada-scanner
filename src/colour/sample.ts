import { LINEAR_LUT, linearToLabIn, type ColourSpace, type Lab } from './convert';

export type Gains = [number, number, number];
export const NO_GAINS: Gains = [1, 1, 1];

/** Minimal pixel source: works with ImageData and plain test buffers. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
  /** ImageData.colorSpace; photos are read in Display P3 where the browser supports it. */
  colorSpace?: ColourSpace | string;
}

/** A channel at or above this is a blown highlight: its true colour is unknown. */
export const CLIP_LEVEL = 253;

const isClipped = (d: Pixels['data'], i: number) => d[i] >= CLIP_LEVEL || d[i + 1] >= CLIP_LEVEL || d[i + 2] >= CLIP_LEVEL;

export interface ReferenceInfo {
  mean: [number, number, number]; // linear RGB of the unclipped pixels
  clipped: number; // share of pixels with a blown channel
}

/** Mean linear RGB of a disc, ignoring blown pixels where possible. Used for white references. */
export function referenceInfo(px: Pixels, cx: number, cy: number, r: number): ReferenceInfo {
  let sr = 0, sg = 0, sb = 0, n = 0, all = 0, clip = 0;
  let ar = 0, ag = 0, ab = 0;
  eachInDisc(px, cx, cy, r, (i) => {
    const R = LINEAR_LUT[px.data[i]], G = LINEAR_LUT[px.data[i + 1]], B = LINEAR_LUT[px.data[i + 2]];
    ar += R; ag += G; ab += B; all++;
    if (isClipped(px.data, i)) { clip++; return; }
    sr += R; sg += G; sb += B; n++;
  });
  if (!all) return { mean: [0, 0, 0], clipped: 0 };
  const mean: [number, number, number] = n >= all * 0.2 ? [sr / n, sg / n, sb / n] : [ar / all, ag / all, ab / all];
  return { mean, clipped: clip / all };
}

export function meanLinear(px: Pixels, cx: number, cy: number, r: number): [number, number, number] {
  return referenceInfo(px, cx, cy, r).mean;
}

/**
 * Gains that turn a white or grey reference neutral: g_c = max(R,G,B) / c.
 * Balancing to the brightest channel removes a colour cast without darkening the photo.
 * (Balancing to the mean darkened every garment by the same factor and, in tests,
 * made a warm cast worse: dE00 1.71 -> 2.18. This gives 0.0 on the same case.)
 */
export function gainsFromReference(ref: [number, number, number]): Gains {
  if (ref.some((v) => v <= 1e-4)) return NO_GAINS;
  const m = Math.max(ref[0], ref[1], ref[2]);
  const g = ref.map((v) => m / v) as Gains;
  // Guard against absurd corrections from a mis-tapped reference.
  return g.some((v) => v > 2.5) ? NO_GAINS : g;
}

export type ReferenceProblem = 'blown' | 'dark' | 'coloured' | null;

/** Why a white reference may mislead: blown out, too dark, or not actually white/grey. */
export function referenceProblem(info: ReferenceInfo): ReferenceProblem {
  if (info.clipped > 0.35) return 'blown';
  const m = (info.mean[0] + info.mean[1] + info.mean[2]) / 3;
  if (m < 0.04) return 'dark';
  const g = gainsFromReference(info.mean);
  if (g === NO_GAINS || g.some((v) => v > 2.2)) return 'coloured';
  return null;
}

export interface PatchInfo {
  lab: Lab;
  clipped: number; // share of the disc that was blown out
}

/**
 * The pin's colour: pixels in the disc -> linear -> gains -> Lab (in the image's colour space),
 * blown pixels dropped, then the brightest and darkest 10% by L* trimmed,
 * then the median of L*, a*, b* separately.
 */
export function samplePatchInfo(px: Pixels, cx: number, cy: number, r: number, gains: Gains = NO_GAINS): PatchInfo | null {
  const toLab = linearToLabIn(px.colorSpace as ColourSpace);
  const keep: number[] = [], blown: number[] = [];
  eachInDisc(px, cx, cy, r, (i) => (isClipped(px.data, i) ? blown : keep).push(i));
  const total = keep.length + blown.length;
  if (!total) return null;
  // If almost everything is blown, use it anyway and report it.
  const use = keep.length >= Math.max(8, total * 0.25) ? keep : [...keep, ...blown];
  const Ls: number[] = [], as: number[] = [], bs: number[] = [];
  for (const i of use) {
    const lab = toLab(
      Math.min(1, LINEAR_LUT[px.data[i]] * gains[0]),
      Math.min(1, LINEAR_LUT[px.data[i + 1]] * gains[1]),
      Math.min(1, LINEAR_LUT[px.data[i + 2]] * gains[2]),
    );
    Ls.push(lab[0]); as.push(lab[1]); bs.push(lab[2]);
  }
  const n = Ls.length;
  const order = Ls.map((_, i) => i).sort((x, y) => Ls[x] - Ls[y]);
  const cut = Math.floor(n * 0.1);
  const kept = n - 2 * cut >= 1 ? order.slice(cut, n - cut) : order;
  return {
    lab: [median(kept.map((i) => Ls[i])), median(kept.map((i) => as[i])), median(kept.map((i) => bs[i]))],
    clipped: blown.length / total,
  };
}

export function samplePatch(px: Pixels, cx: number, cy: number, r: number, gains: Gains = NO_GAINS): Lab | null {
  return samplePatchInfo(px, cx, cy, r, gains)?.lab ?? null;
}

export function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Calls fn with the RGBA index of each pixel inside the disc. Large discs are subsampled to ~4000 pixels. */
function eachInDisc(px: Pixels, cx: number, cy: number, r: number, fn: (i: number) => void) {
  const rr = Math.max(1, r);
  const step = Math.max(1, Math.floor(Math.sqrt((Math.PI * rr * rr) / 4000)));
  const x0 = Math.max(0, Math.floor(cx - rr)), x1 = Math.min(px.width - 1, Math.ceil(cx + rr));
  const y0 = Math.max(0, Math.floor(cy - rr)), y1 = Math.min(px.height - 1, Math.ceil(cy + rr));
  const r2 = rr * rr;
  for (let y = y0; y <= y1; y += step) {
    for (let x = x0; x <= x1; x += step) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy <= r2) fn((y * px.width + x) * 4);
    }
  }
}
