import { LINEAR_LUT, linearToLab, type Lab } from './convert';

export type Gains = [number, number, number];
export const NO_GAINS: Gains = [1, 1, 1];

/** Minimal pixel source: works with ImageData and plain test buffers. */
export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

/** Mean linear RGB of a disc. Used for white references. */
export function meanLinear(px: Pixels, cx: number, cy: number, r: number): [number, number, number] {
  let sr = 0, sg = 0, sb = 0, n = 0;
  eachInDisc(px, cx, cy, r, (i) => {
    sr += LINEAR_LUT[px.data[i]];
    sg += LINEAR_LUT[px.data[i + 1]];
    sb += LINEAR_LUT[px.data[i + 2]];
    n++;
  });
  return n ? [sr / n, sg / n, sb / n] : [0, 0, 0];
}

/** Gains that turn a white or grey reference neutral: g_c = mean(R,G,B) / c */
export function gainsFromReference(ref: [number, number, number]): Gains {
  const m = (ref[0] + ref[1] + ref[2]) / 3;
  if (ref.some((v) => v <= 1e-4)) return NO_GAINS;
  const g = ref.map((v) => m / v) as Gains;
  // Guard against absurd corrections from a mis-tapped reference.
  return g.some((v) => v < 0.4 || v > 2.5) ? NO_GAINS : g;
}

/**
 * The pin's colour: pixels in the disc -> linear -> gains -> Lab,
 * drop the brightest and darkest 10% by L*, then the median of L*, a*, b* separately.
 */
export function samplePatch(px: Pixels, cx: number, cy: number, r: number, gains: Gains = NO_GAINS): Lab | null {
  const Ls: number[] = [], as: number[] = [], bs: number[] = [];
  eachInDisc(px, cx, cy, r, (i) => {
    const lab = linearToLab(
      Math.min(1, LINEAR_LUT[px.data[i]] * gains[0]),
      Math.min(1, LINEAR_LUT[px.data[i + 1]] * gains[1]),
      Math.min(1, LINEAR_LUT[px.data[i + 2]] * gains[2]),
    );
    Ls.push(lab[0]); as.push(lab[1]); bs.push(lab[2]);
  });
  const n = Ls.length;
  if (!n) return null;
  const order = Ls.map((_, i) => i).sort((x, y) => Ls[x] - Ls[y]);
  const cut = Math.floor(n * 0.1);
  const keep = n - 2 * cut >= 1 ? order.slice(cut, n - cut) : order;
  return [median(keep.map((i) => Ls[i])), median(keep.map((i) => as[i])), median(keep.map((i) => bs[i]))];
}

export function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Calls fn with the RGBA index of each pixel inside the disc. Large discs are subsampled to ~4000 pixels. */
function eachInDisc(px: Pixels, cx: number, cy: number, r: number, fn: (i: number) => void) {
  const rr = Math.max(1, r);
  const step = Math.max(1, Math.floor((Math.PI * rr * rr) / 4000) ** 0.5 | 0);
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
