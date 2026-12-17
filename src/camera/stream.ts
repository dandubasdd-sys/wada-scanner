// Rear camera through getUserMedia. Inside a claude.ai artifact the camera is refused,
// and the app falls back to the phone's own camera through a file input.

export async function openCamera(): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera API not available');
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    audio: false,
  });
}

export function stopCamera(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((t) => t.stop());
}

export function torchSupported(stream: MediaStream): boolean {
  const track = stream.getVideoTracks()[0];
  const caps = track?.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
  return !!caps?.torch;
}

export async function setTorch(stream: MediaStream, on: boolean): Promise<void> {
  const track = stream.getVideoTracks()[0];
  await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
}

/** Full-resolution still where ImageCapture exists (Chrome on Android); null otherwise. */
export async function takePhoto(stream: MediaStream): Promise<Blob | null> {
  const IC = (window as unknown as { ImageCapture?: new (t: MediaStreamTrack) => { takePhoto(): Promise<Blob> } })
    .ImageCapture;
  if (!IC) return null;
  try {
    return await new IC(stream.getVideoTracks()[0]).takePhoto();
  } catch {
    return null;
  }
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
  return () => { stopped = true; };
}
