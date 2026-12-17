// Rear camera through getUserMedia. Inside a claude.ai artifact the camera is refused,
// and the app falls back to the phone's own camera through a file input.

type Range = { min: number; max: number; step?: number };
type ExtCaps = MediaTrackCapabilities & {
  torch?: boolean;
  whiteBalanceMode?: string[];
  colorTemperature?: Range;
};
type ExtSettings = MediaTrackSettings & { whiteBalanceMode?: string; colorTemperature?: number };

export async function openCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera API not available');
  // 4:3 matches phone sensors, so the preview frames what the still captures.
  return navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: 'environment' },
      width: { ideal: 1920 },
      height: { ideal: 1440 },
      aspectRatio: { ideal: 4 / 3 },
      frameRate: { ideal: 30 },
    },
    audio: false,
  });
}

export function stopCamera(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((t) => t.stop());
}

const track = (s: MediaStream) => s.getVideoTracks()[0];
const caps = (s: MediaStream): ExtCaps => (track(s)?.getCapabilities?.() ?? {}) as ExtCaps;

export function torchSupported(stream: MediaStream): boolean {
  return !!caps(stream).torch;
}

export async function setTorch(stream: MediaStream, on: boolean): Promise<void> {
  await track(stream).applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
}

type IC = {
  takePhoto(settings?: Record<string, unknown>): Promise<Blob>;
  getPhotoCapabilities?(): Promise<{ imageWidth?: Range; imageHeight?: Range; fillLightMode?: string[] }>;
};

/**
 * Full-resolution still where ImageCapture exists (Chrome on Android), with the flash forced off:
 * a flash in a mirror or on fabric washes colours out. Returns null where unsupported.
 */
export async function takePhoto(stream: MediaStream): Promise<Blob | null> {
  const Ctor = (window as unknown as { ImageCapture?: new (t: MediaStreamTrack) => IC }).ImageCapture;
  if (!Ctor) return null;
  try {
    const ic = new Ctor(track(stream));
    const settings: Record<string, unknown> = {};
    try {
      const pc = await ic.getPhotoCapabilities?.();
      if (pc?.fillLightMode?.includes('off')) settings.fillLightMode = 'off';
      if (pc?.imageWidth?.max && pc?.imageHeight?.max) {
        settings.imageWidth = pc.imageWidth.max;
        settings.imageHeight = pc.imageHeight.max;
      }
    } catch {
      /* capabilities unavailable: take the default still */
    }
    try {
      return await ic.takePhoto(settings);
    } catch {
      return await ic.takePhoto();
    }
  } catch {
    return null;
  }
}

export interface WhiteBalanceSupport {
  lockable: boolean;
  range?: Range;
}

/** Can this camera hold a fixed colour temperature? (Chrome on many Android phones can.) */
export function whiteBalanceSupport(stream: MediaStream): WhiteBalanceSupport {
  const c = caps(stream);
  const lockable = !!c.whiteBalanceMode?.includes('manual') && !!c.colorTemperature && c.colorTemperature.max > c.colorTemperature.min;
  return { lockable, range: lockable ? c.colorTemperature : undefined };
}

export async function lockWhiteBalance(stream: MediaStream, kelvin: number): Promise<boolean> {
  try {
    await track(stream).applyConstraints({ advanced: [{ whiteBalanceMode: 'manual', colorTemperature: kelvin } as MediaTrackConstraintSet] });
    return true;
  } catch {
    return false;
  }
}

export async function unlockWhiteBalance(stream: MediaStream): Promise<void> {
  try {
    await track(stream).applyConstraints({ advanced: [{ whiteBalanceMode: 'continuous' } as MediaTrackConstraintSet] });
  } catch {
    /* ignore */
  }
}

export function currentColourTemperature(stream: MediaStream): number | undefined {
  return (track(stream)?.getSettings?.() as ExtSettings)?.colorTemperature;
}

/** Calls fn for each new video frame (requestVideoFrameCallback), throttled to ~fps. Returns a stop function. */
export function onFrames(video: HTMLVideoElement, fn: () => void, fps = 10): () => void {
  let stopped = false;
  let last = 0;
  const minGap = (1000 / fps) * 0.75; // tolerate frame-time jitter so a 10 fps source still gives ~10 reads
  const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
  const tick = () => {
    if (stopped) return;
    const now = performance.now();
    if (now - last >= minGap && video.readyState >= 2) {
      last = now;
      fn();
    }
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick);
    else requestAnimationFrame(tick);
  };
  tick();
  return () => {
    stopped = true;
  };
}

export const nextFrame = (video: HTMLVideoElement) =>
  new Promise<void>((res) => {
    const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => res());
    else requestAnimationFrame(() => res());
  });
