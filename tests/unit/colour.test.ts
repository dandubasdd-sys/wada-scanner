import { describe, expect, it } from 'vitest';
import { hexToLab, labToHex, lch } from '../../src/colour/convert';
import { deltaE2000 } from '../../src/colour/deltaE';
import { classifyNeutral } from '../../src/colour/neutral';
import { gainsFromReference, samplePatch } from '../../src/colour/sample';
import { COLOURS } from '../../src/data';

describe('sRGB to Lab', () => {
  it('white, black and mid grey', () => {
    expect(hexToLab('#ffffff')[0]).toBeCloseTo(100, 1);
    expect(Math.abs(hexToLab('#ffffff')[1])).toBeLessThan(0.05);
    expect(Math.abs(hexToLab('#ffffff')[2])).toBeLessThan(0.05);
    expect(hexToLab('#000000')[0]).toBeCloseTo(0, 1);
    expect(Math.abs(hexToLab('#777777')[0] - 50)).toBeLessThan(0.05);
  });
  it('round-trips through Lab', () => {
    for (const hex of ['#f9c1ce', '#1d3b5a', '#c8442f', '#777777']) expect(labToHex(hexToLab(hex))).toBe(hex);
  });
});

// Sharma, Wu & Dalal (2005), "The CIEDE2000 color-difference formula", Table 1 test data.
const SHARMA: [number[], number[], number][] = [
  [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
  [[50, 3.1571, -77.2803], [50, 0, -82.7485], 2.8615],
  [[50, 2.8361, -74.02], [50, 0, -82.7485], 3.4412],
  [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
  [[50, -1.1848, -84.8006], [50, 0, -82.7485], 1.0],
  [[50, -0.9009, -85.5211], [50, 0, -82.7485], 1.0],
  [[50, 0, 0], [50, -1, 2], 2.3669],
  [[50, -1, 2], [50, 0, 0], 2.3669],
  [[50, 2.49, -0.001], [50, -2.49, 0.0009], 7.1792],
  [[50, 2.49, -0.001], [50, -2.49, 0.001], 7.1792],
  [[50, 2.49, -0.001], [50, -2.49, 0.0011], 7.2195],
  [[50, 2.49, -0.001], [50, -2.49, 0.0012], 7.2195],
  [[50, -0.001, 2.49], [50, 0.0009, -2.49], 4.8045],
  [[50, -0.001, 2.49], [50, 0.001, -2.49], 4.8045],
  [[50, -0.001, 2.49], [50, 0.0011, -2.49], 4.7461],
  [[50, 2.5, 0], [50, 0, -2.5], 4.3065],
  [[50, 2.5, 0], [73, 25, -18], 27.1492],
  [[50, 2.5, 0], [61, -5, 29], 22.8977],
  [[50, 2.5, 0], [56, -27, -3], 31.903],
  [[50, 2.5, 0], [58, 24, 15], 19.4535],
  [[50, 2.5, 0], [50, 3.1736, 0.5854], 1.0],
  [[50, 2.5, 0], [50, 3.2972, 0], 1.0],
  [[50, 2.5, 0], [50, 1.8634, 0.5757], 1.0],
  [[50, 2.5, 0], [50, 3.2592, 0.335], 1.0],
  [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
  [[63.0109, -31.0961, -5.8663], [62.8187, -29.7946, -4.0864], 1.263],
  [[61.2901, 3.7196, -5.3901], [61.4292, 2.248, -4.962], 1.8731],
  [[35.0831, -44.1164, 3.7933], [35.0232, -40.0716, 1.5901], 1.8645],
  [[22.7233, 20.0904, -46.694], [23.0331, 14.973, -42.5619], 2.0373],
  [[36.4612, 47.858, 18.3852], [36.2715, 50.5065, 21.2231], 1.4146],
  [[90.8027, -2.0831, 1.441], [91.1528, -1.6435, 0.0447], 1.4441],
  [[90.9257, -0.5406, -0.9208], [88.6381, -0.8985, -0.7239], 1.5381],
  [[6.7747, -0.2908, -2.4247], [5.8714, -0.0985, -2.2286], 0.6377],
  [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
];

describe('CIEDE2000', () => {
  it.each(SHARMA.map((r, i) => [i + 1, ...r] as const))('Sharma pair %i', (_i, a, b, expected) => {
    expect(deltaE2000(a as never, b as never)).toBeCloseTo(expected as number, 4);
  });
  it('is symmetric', () => {
    for (const [a, b] of SHARMA) expect(deltaE2000(a as never, b as never)).toBeCloseTo(deltaE2000(b as never, a as never), 10);
  });
  it('k_L = 2 halves the weight of a pure lightness difference', () => {
    const a: [number, number, number] = [50, 0, 0], b: [number, number, number] = [60, 0, 0];
    expect(deltaE2000(a, b, 2)).toBeCloseTo(deltaE2000(a, b, 1) / 2, 6);
  });
});

describe('neutral classifier', () => {
  it('known neutrals', () => {
    const beige = hexToLab('#d8c3a5');
    expect(beige[0]).toBeCloseTo(79.8, 0);
    expect(lch(beige).C).toBeCloseTo(18.1, 0);
    expect(classifyNeutral(beige)).toBe('beige');
    const denim = hexToLab('#4a5d7e');
    expect(denim[0]).toBeCloseTo(39.2, 0);
    expect(classifyNeutral(denim)).toBe('denim');
    expect(classifyNeutral(hexToLab('#111111'))).toBe('blackGreyWhite');
    expect(classifyNeutral(hexToLab('#f4f4f2'))).toBe('blackGreyWhite');
    expect(classifyNeutral(hexToLab('#808080'))).toBe('blackGreyWhite');
  });
  it('strong colours are not neutral', () => {
    for (const hex of ['#c8442f', '#2e8b57', '#f2c12e', '#1f4fd1']) expect(classifyNeutral(hexToLab(hex))).toBeNull();
  });
  it('respects toggles', () => {
    expect(classifyNeutral(hexToLab('#4a5d7e'), { blackGreyWhite: true, beige: true, denim: false })).toBeNull();
  });
  it('reports which Wada colours fall in a neutral band', () => {
    const hits = COLOURS.map((c) => [c.name, classifyNeutral(c.lab)] as const).filter(([, k]) => k);
    console.log(`Wada colours in a neutral band (${hits.length}/159):\n` + hits.map(([n, k]) => `  ${n}: ${k}`).join('\n'));
    expect(hits.length).toBeLessThan(40);
  });
});

describe('sampling and white balance', () => {
  const solid = (w: number, h: number, rgb: [number, number, number]) => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) data.set([...rgb, 255], i * 4);
    return { width: w, height: h, data };
  };
  it('a solid patch reads as its own colour', () => {
    const lab = samplePatch(solid(40, 40, [200, 68, 47]), 20, 20, 10)!;
    const ref = hexToLab('#c8442f');
    lab.forEach((v, i) => expect(v).toBeCloseTo(ref[i], 3));
  });
  it('trims highlights and shadows', () => {
    const px = solid(40, 40, [200, 68, 47]);
    for (let i = 0; i < 40 * 4; i++) px.data.set([255, 255, 255, 255], i * 4); // 10% highlight rows
    const lab = samplePatch(px, 20, 20, 20)!;
    expect(deltaE2000(lab, hexToLab('#c8442f'))).toBeLessThan(0.5);
  });
  it('a warm white reference gives gains that neutralise it', () => {
    const g = gainsFromReference([0.9, 0.8, 0.6]);
    const out = [0.9 * g[0], 0.8 * g[1], 0.6 * g[2]];
    expect(out[0]).toBeCloseTo(out[1], 6);
    expect(out[1]).toBeCloseTo(out[2], 6);
  });
});
