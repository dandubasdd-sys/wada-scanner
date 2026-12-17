// Image loading, capture and compression. Everything stays on the device.
//
// Two copies of each photo:
//  - displayUrl: the original file (or a 0.95 JPEG of a camera frame), shown in an <img> so the
//    browser does high-quality, colour-managed scaling. A big canvas scaled down by CSS shows
//    banding and moiré on fabric.
//  - canvas / pixels: a sampling buffer of up to 3072 px, in Display P3 where supported so vivid
//    colours from wide-gamut photos are not clipped.

import type { ColourSpace } from './colour/convert';

export interface LoadedImage {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  pixels: ImageData;
  colorSpace: ColourSpace;
  displayUrl?: string;
}

export const MAX_EDGE = 3072;

let p3Support: boolean | undefined;
export function supportsP3(): boolean {
  if (p3Support === undefined) {
    try {
      const ctx = document.createElement('canvas').getContext('2d', { colorSpace: 'display-p3' } as CanvasRenderingContext2DSettings);
      p3Support = (ctx?.getContextAttributes?.() as { colorSpace?: string } | undefined)?.colorSpace === 'display-p3';
    } catch {
      p3Support = false;
    }
  }
  return p3Support;
}

/** A 2D context for reading pixels, in Display P3 where supported. */
export function readContext(c: HTMLCanvasElement | OffscreenCanvas, wide = true): { ctx: CanvasRenderingContext2D; colorSpace: ColourSpace } {
  const colorSpace: ColourSpace = wide && supportsP3() ? 'display-p3' : 'srgb';
  const ctx = (c as HTMLCanvasElement).getContext('2d', { colorSpace, willReadFrequently: true } as CanvasRenderingContext2DSettings)!;
  const actual = (ctx.getContextAttributes?.() as { colorSpace?: string } | undefined)?.colorSpace;
  return { ctx, colorSpace: actual === 'display-p3' ? 'display-p3' : 'srgb' };
}

// Object URLs for photos on screen; released when the app returns to the camera.
const liveUrls = new Set<string>();
function trackUrl(blob: Blob): string {
  const u = URL.createObjectURL(blob);
  liveUrls.add(u);
  return u;
}
export function releaseImages() {
  liveUrls.forEach((u) => URL.revokeObjectURL(u));
  liveUrls.clear();
}

function bufferFrom(src: CanvasImageSource, w: number, h: number, maxEdge = MAX_EDGE): Omit<LoadedImage, 'displayUrl'> {
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const { ctx, colorSpace } = readContext(canvas);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  return { canvas, width: canvas.width, height: canvas.height, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height), colorSpace };
}

/** Decodes a photo with its EXIF rotation applied. The original file is kept for display. */
export async function loadImageFile(file: Blob): Promise<LoadedImage> {
  let buf: Omit<LoadedImage, 'displayUrl'>;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    buf = bufferFrom(bmp, bmp.width, bmp.height);
    bmp.close?.();
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const el = new Image();
      el.decoding = 'async';
      el.src = url;
      await el.decode();
      buf = bufferFrom(el, el.naturalWidth, el.naturalHeight);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return { ...buf, displayUrl: trackUrl(file) };
}

/** A camera frame (when no still is available) or a rotated still: display copy is a 0.95 JPEG. */
export async function imageFromCanvas(src: HTMLCanvasElement): Promise<LoadedImage> {
  const buf = bufferFrom(src, src.width, src.height);
  try {
    return { ...buf, displayUrl: trackUrl(await toBlob(src, 'image/jpeg', 0.95)) };
  } catch {
    return buf;
  }
}

export function videoFrameCanvas(video: HTMLVideoElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = video.videoWidth;
  c.height = video.videoHeight;
  c.getContext('2d')!.drawImage(video, 0, 0);
  return c;
}

export function toBlob(canvas: HTMLCanvasElement, type = 'image/jpeg', quality = 0.92): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode image'))), type, quality));
}

/** High-quality downscale: halve repeatedly, then one final step. */
export function resized(src: HTMLCanvasElement, maxEdge: number): HTMLCanvasElement {
  let cur = src;
  const target = Math.min(1, maxEdge / Math.max(src.width, src.height));
  const tw = Math.max(1, Math.round(src.width * target)), th = Math.max(1, Math.round(src.height * target));
  const wide = supportsP3();
  const make = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', (wide ? { colorSpace: 'display-p3' } : {}) as CanvasRenderingContext2DSettings)!;
    ctx.imageSmoothingQuality = 'high';
    return { c, ctx };
  };
  while (cur.width / 2 >= tw && cur.height / 2 >= th) {
    const { c, ctx } = make(Math.round(cur.width / 2), Math.round(cur.height / 2));
    ctx.drawImage(cur, 0, 0, c.width, c.height);
    cur = c;
  }
  if (cur.width === tw && cur.height === th) return cur === src ? copy(src) : cur;
  const { c, ctx } = make(tw, th);
  ctx.drawImage(cur, 0, 0, tw, th);
  return c;
}

function copy(src: HTMLCanvasElement) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d', (supportsP3() ? { colorSpace: 'display-p3' } : {}) as CanvasRenderingContext2DSettings)!.drawImage(src, 0, 0);
  return c;
}

export function rotated(src: HTMLCanvasElement, deg: 0 | 90 | 180 | 270): HTMLCanvasElement {
  if (!deg) return src;
  const c = document.createElement('canvas');
  const swap = deg === 90 || deg === 270;
  c.width = swap ? src.height : src.width;
  c.height = swap ? src.width : src.height;
  const ctx = c.getContext('2d', (supportsP3() ? { colorSpace: 'display-p3' } : {}) as CanvasRenderingContext2DSettings)!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

/** Square crop centred on (x, y), clamped to the image. */
export function cropSquare(src: HTMLCanvasElement, x: number, y: number, side: number): HTMLCanvasElement {
  const s = Math.min(side, src.width, src.height);
  const sx = Math.max(0, Math.min(src.width - s, x - s / 2));
  const sy = Math.max(0, Math.min(src.height - s, y - s / 2));
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(s);
  c.getContext('2d', (supportsP3() ? { colorSpace: 'display-p3' } : {}) as CanvasRenderingContext2DSettings)!.drawImage(src, sx, sy, s, s, 0, 0, s, s);
  return c;
}

/** Stored photo (long edge 1600, q 0.92) and thumbnail (long edge 480, sharp on 3x screens). */
export async function photoAndThumb(src: HTMLCanvasElement): Promise<{ photo: Blob; thumb: Blob }> {
  const [photo, thumb] = await Promise.all([toBlob(resized(src, 1600), 'image/jpeg', 0.92), toBlob(resized(src, 480), 'image/jpeg', 0.85)]);
  return { photo, thumb };
}

/** Tiny grey thumbnail, centre-cropped to the given aspect ratio, for orientation checks. */
function greyThumb(src: CanvasImageSource, sw: number, sh: number, aspect: number, W = 24): Float32Array {
  const H = Math.max(1, Math.round(W * aspect));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  // cover-crop
  const srcAspect = sh / sw;
  let cw = sw, ch = sh;
  if (srcAspect > aspect) ch = sw * aspect;
  else cw = sh / aspect;
  ctx.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const out = new Float32Array(W * H);
  let mean = 0;
  for (let i = 0; i < out.length; i++) mean += out[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  mean /= out.length;
  let sd = 0;
  for (let i = 0; i < out.length; i++) sd += (out[i] - mean) ** 2;
  sd = Math.sqrt(sd / out.length) || 1;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mean) / sd;
  return out;
}

/**
 * Some phones return ImageCapture stills in sensor orientation, without EXIF rotation.
 * Compare the still with the live frame and rotate it to match what the user saw.
 */
export function rotationToMatch(still: HTMLCanvasElement, frame: HTMLCanvasElement): 0 | 90 | 270 {
  const stillLandscape = still.width > still.height, frameLandscape = frame.width > frame.height;
  if (stillLandscape === frameLandscape || still.width === still.height) return 0;
  const aspect = frame.height / frame.width;
  const ref = greyThumb(frame, frame.width, frame.height, aspect);
  let best: 90 | 270 = 90, bestErr = Infinity;
  for (const deg of [90, 270] as const) {
    const r = rotated(still, deg);
    const t = greyThumb(r, r.width, r.height, aspect);
    let err = 0;
    for (let i = 0; i < t.length; i++) err += (t[i] - ref[i]) ** 2;
    if (err < bestErr) {
      bestErr = err;
      best = deg;
    }
  }
  return best;
}

export function uid(): string {
  return crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
