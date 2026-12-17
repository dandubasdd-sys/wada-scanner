// sRGB <-> CIELAB (D65). One conversion shared by camera pixels and the Wada dataset.

export type Lab = [number, number, number];
export type RGB = [number, number, number];

const XN = 0.95047, YN = 1.0, ZN = 1.08883;
const EPS = 216 / 24389, KAPPA = 24389 / 27;

/** 0..255 sRGB channel -> linear 0..1 */
export function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** linear 0..1 -> 0..255 sRGB channel (clamped) */
export function linearToSrgb(v: number): number {
  const c = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(c * 255)));
}

/** Lookup table: 8-bit sRGB -> linear, for fast pixel loops */
export const LINEAR_LUT: Float32Array = (() => {
  const t = new Float32Array(256);
  for (let i = 0; i < 256; i++) t[i] = srgbToLinear(i);
  return t;
})();

const f = (t: number) => (t > EPS ? Math.cbrt(t) : (KAPPA * t + 16) / 116);

export type ColourSpace = 'srgb' | 'display-p3';

/** XYZ (D65) -> Lab */
export function xyzToLab(X: number, Y: number, Z: number): Lab {
  const fx = f(X / XN), fy = f(Y / YN), fz = f(Z / ZN);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** linear sRGB (0..1) -> Lab */
export function linearToLab(r: number, g: number, b: number): Lab {
  return xyzToLab(
    0.4124564 * r + 0.3575761 * g + 0.1804375 * b,
    0.2126729 * r + 0.7151522 * g + 0.072175 * b,
    0.0193339 * r + 0.119192 * g + 0.9503041 * b,
  );
}

/**
 * linear Display P3 (0..1) -> Lab. Many Android phones save photos in Display P3;
 * reading them through an sRGB canvas clips vivid colours (measured: up to dE00 6.6).
 * Display P3 uses the same transfer curve as sRGB, so only the matrix differs.
 */
export function linearP3ToLab(r: number, g: number, b: number): Lab {
  return xyzToLab(
    0.4865709 * r + 0.2656677 * g + 0.1982173 * b,
    0.2289746 * r + 0.6917385 * g + 0.0792869 * b,
    0.0451134 * g + 1.0439444 * b,
  );
}

export function linearToLabIn(space: ColourSpace | undefined): (r: number, g: number, b: number) => Lab {
  return space === 'display-p3' ? linearP3ToLab : linearToLab;
}

export function rgbToLab([r, g, b]: RGB): Lab {
  return linearToLab(srgbToLinear(r), srgbToLinear(g), srgbToLinear(b));
}

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function hexToLab(hex: string): Lab {
  return rgbToLab(hexToRgb(hex));
}

/** Lab -> sRGB (clamped), for showing a measured colour on screen */
export function labToRgb([L, a, b]: Lab): RGB {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > EPS ? t ** 3 : (116 * t - 16) / KAPPA);
  const X = inv(fx) * XN, Y = (L > KAPPA * EPS ? fy ** 3 : L / KAPPA) * YN, Z = inv(fz) * ZN;
  const r = 3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z;
  const g = -0.969266 * X + 1.8760108 * Y + 0.041556 * Z;
  const bl = 0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z;
  return [linearToSrgb(r), linearToSrgb(g), linearToSrgb(bl)];
}

export function rgbToHex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

export function labToHex(lab: Lab): string {
  return rgbToHex(labToRgb(lab));
}

/** Chroma C* and hue angle h (degrees, 0..360) */
export function lch([, a, b]: Lab): { C: number; h: number } {
  const C = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { C, h };
}
