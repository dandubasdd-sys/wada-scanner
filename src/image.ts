// Image loading, capture and compression. Everything stays on the device.

export interface LoadedImage {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  pixels: ImageData;
}

export const MAX_EDGE = 2048;

function ctx2d(c: HTMLCanvasElement) {
  return (c.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true } as CanvasRenderingContext2DSettings) ??
    c.getContext('2d'))!;
}

function fromSource(src: CanvasImageSource, w: number, h: number, maxEdge = MAX_EDGE): LoadedImage {
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = ctx2d(canvas);
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  return { canvas, width: canvas.width, height: canvas.height, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height) };
}

/** Decodes a photo with its EXIF rotation applied, into an sRGB canvas capped at 2048 px. */
export async function loadImageFile(file: Blob): Promise<LoadedImage> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    const img = fromSource(bmp, bmp.width, bmp.height);
    bmp.close?.();
    return img;
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const el = new Image();
      el.decoding = 'async';
      el.src = url;
      await el.decode();
      return fromSource(el, el.naturalWidth, el.naturalHeight);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

export function captureVideoFrame(video: HTMLVideoElement): LoadedImage {
  return fromSource(video, video.videoWidth, video.videoHeight);
}

export function toBlob(canvas: HTMLCanvasElement, type = 'image/jpeg', quality = 0.8): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode image'))), type, quality));
}

export function resized(src: HTMLCanvasElement, maxEdge: number): HTMLCanvasElement {
  const scale = Math.min(1, maxEdge / Math.max(src.width, src.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(src.width * scale));
  c.height = Math.max(1, Math.round(src.height * scale));
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/** Square crop centred on (x, y), clamped to the image. */
export function cropSquare(src: HTMLCanvasElement, x: number, y: number, side: number): HTMLCanvasElement {
  const s = Math.min(side, src.width, src.height);
  const sx = Math.max(0, Math.min(src.width - s, x - s / 2));
  const sy = Math.max(0, Math.min(src.height - s, y - s / 2));
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(s);
  c.getContext('2d')!.drawImage(src, sx, sy, s, s, 0, 0, s, s);
  return c;
}

/** Stored photo (long edge 1024, q 0.8) and thumbnail (long edge 256). */
export async function photoAndThumb(src: HTMLCanvasElement): Promise<{ photo: Blob; thumb: Blob }> {
  const [photo, thumb] = await Promise.all([toBlob(resized(src, 1024), 'image/jpeg', 0.8), toBlob(resized(src, 256), 'image/jpeg', 0.8)]);
  return { photo, thumb };
}

export function uid(): string {
  return crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
