import { describe, expect, it } from 'vitest';
import { hexToRgb, linearP3ToLab, rgbToLab, srgbToLinear, linearToSrgb, type Lab } from '../../src/colour/convert';
import { deltaE2000 } from '../../src/colour/deltaE';
import { gainsFromReference, referenceInfo, referenceProblem, samplePatchInfo } from '../../src/colour/sample';

const solid = (w: number, h: number, rgb: number[], colorSpace = 'srgb') => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([rgb[0], rgb[1], rgb[2], 255], i * 4);
  return { width: w, height: h, data, colorSpace };
};

/** sRGB 8-bit -> Display P3 8-bit, through XYZ (D65). */
function srgbToP3(rgb: number[]): number[] {
  const [r, g, b] = rgb.map(srgbToLinear);
  const X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b;
  const Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const Z = 0.0193339 * r + 0.119192 * g + 0.9503041 * b;
  const p = [
    2.4934969 * X - 0.9313836 * Y - 0.4027108 * Z,
    -0.829489 * X + 1.7626641 * Y + 0.0236247 * Z,
    0.0358458 * X - 0.0761724 * Y + 0.9568845 * Z,
  ];
  return p.map(linearToSrgb);
}

describe('wide gamut (Display P3) photos', () => {
  it('a colour read from a P3 buffer gives the same Lab as from sRGB (within 8-bit rounding)', () => {
    for (const hex of ['#7c4226', '#d8a37b', '#555832', '#c8442f', '#1d3b5a', '#f9c1ce']) {
      const rgb = hexToRgb(hex);
      const fromSrgb = samplePatchInfo(solid(20, 20, rgb), 10, 10, 6)!.lab;
      const fromP3 = samplePatchInfo(solid(20, 20, srgbToP3(rgb), 'display-p3'), 10, 10, 6)!.lab;
      expect(deltaE2000(fromSrgb, fromP3)).toBeLessThan(0.6);
    }
  });
  it('P3 white is L* 100, and a vivid P3 orange keeps its chroma', () => {
    const w = linearP3ToLab(1, 1, 1);
    expect(w[0]).toBeCloseTo(100, 1);
    expect(Math.hypot(w[1], w[2])).toBeLessThan(0.05);
    const orange = samplePatchInfo(solid(20, 20, [250, 107, 13], 'display-p3'), 10, 10, 6)!.lab;
    // The same bytes misread as sRGB lose chroma: the error the old pipeline could make.
    const misread = rgbToLab([250, 107, 13]);
    expect(Math.hypot(orange[1], orange[2])).toBeGreaterThan(Math.hypot(misread[1], misread[2]));
  });
});

describe('blown highlights', () => {
  const brown = hexToRgb('#7c4226');
  const truth = rgbToLab(brown as [number, number, number]);
  const withShine = (share: number) => {
    const px = solid(40, 40, brown);
    const n = Math.round(1600 * share);
    for (let i = 0; i < n; i++) px.data.set([255, 255, 255, 255], i * 4);
    return px;
  };
  it('a disc that is 60% glare still reads the fabric, and reports the glare', () => {
    const info = samplePatchInfo(withShine(0.6), 20, 20, 30)!;
    expect(deltaE2000(info.lab, truth)).toBeLessThan(0.5);
    expect(info.clipped).toBeGreaterThan(0.4);
  });
  it('no glare reports 0', () => {
    expect(samplePatchInfo(solid(40, 40, brown), 20, 20, 10)!.clipped).toBe(0);
  });
});

describe('white reference checks', () => {
  const ref = (rgb: number[], blown = 0) => {
    const px = solid(40, 40, rgb);
    for (let i = 0; i < Math.round(1600 * blown); i++) px.data.set([255, 255, 255, 255], i * 4);
    return referenceInfo(px, 20, 20, 30);
  };
  it('accepts paper under warm light', () => expect(referenceProblem(ref([235, 222, 196]))).toBeNull());
  it('flags blown-out white', () => expect(referenceProblem(ref([250, 250, 250], 0.7))).toBe('blown'));
  it('flags a dark spot', () => expect(referenceProblem(ref([40, 40, 40]))).toBe('dark'));
  it('flags a coloured spot', () => expect(referenceProblem(ref([200, 90, 40]))).toBe('coloured'));
  it('ignores glare pixels when averaging the reference', () => {
    const a = ref([235, 222, 196], 0.3).mean, b = ref([235, 222, 196]).mean;
    a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 4));
  });
  it('correcting a warm cast with the paper brings garments back to their true colours', () => {
    const cast = [1.0, 0.88, 0.68]; // warm indoor light, per linear channel
    const apply = (hex: string) => hexToRgb(hex).map((v, i) => linearToSrgb(srgbToLinear(v) * cast[i]));
    const paper = referenceInfo(solid(20, 20, apply('#ededed')), 10, 10, 6).mean;
    const g = gainsFromReference(paper);
    const rows = ['#7c4226', '#1d3b5a', '#555832', '#b4a7d6', '#2e8b8b', '#d8a37b'].map((hex) => {
      const truth: Lab = rgbToLab(hexToRgb(hex));
      const raw = samplePatchInfo(solid(20, 20, apply(hex)), 10, 10, 6)!.lab;
      const fixed = samplePatchInfo(solid(20, 20, apply(hex)), 10, 10, 6, g)!.lab;
      return { hex, raw: deltaE2000(raw, truth), fixed: deltaE2000(fixed, truth) };
    });
    console.log('warm cast, dE00 uncorrected -> corrected:\n' + rows.map((r) => `  ${r.hex}: ${r.raw.toFixed(2)} -> ${r.fixed.toFixed(2)}`).join('\n'));
    for (const r of rows) expect(r.fixed).toBeLessThan(0.8);
    const mean = (k: 'raw' | 'fixed') => rows.reduce((t, r) => t + r[k], 0) / rows.length;
    expect(mean('raw')).toBeGreaterThan(3 * mean('fixed'));
  });
});
