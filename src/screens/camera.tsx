import { useEffect, useRef, useState } from 'preact/hooks';
import { labToHex, type Lab } from '../colour/convert';
import { NO_GAINS, samplePatch } from '../colour/sample';
import { openCamera, onFrames, setTorch, stopCamera, takePhoto, torchSupported } from '../camera/stream';
import { COLOURS, COMBOS } from '../data';
import { captureVideoFrame, loadImageFile, type LoadedImage } from '../image';
import { nearestColours } from '../match/match';
import { inArtifact } from '../platform';
import { freshCalibration, useApp, type Scan } from '../state';
import type { Mode } from '../store/types';
import { Sheet, useFilePicker } from '../ui/kit';

const HOME_PLATE = COMBOS.find((c) => c.colourIds.length === 3)!.colourIds;

const MODES: { id: Mode; label: string; live: string; photo: string }[] = [
  { id: 'mirror', label: 'Mirror', live: 'Photograph yourself in a mirror, then tap each garment.', photo: 'Photograph yourself in a mirror, then tap each garment.' },
  { id: 'flat', label: 'Flat', live: 'Lay the outfit on a plain sheet, photograph it, then tap each piece.', photo: 'Lay the outfit on a plain sheet, photograph it, then tap each piece.' },
  { id: 'piece', label: 'Piece', live: 'Point the circle at one garment.', photo: 'Photograph one garment, then tap it.' },
];

export function CameraScreen() {
  const app = useApp();
  const { settings, updateSettings, nav } = app;
  const mode = settings.lastMode;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<'starting' | 'live' | 'unavailable'>(inArtifact() ? 'unavailable' : 'starting');
  const [torch, setTorchOn] = useState(false);
  const [live, setLive] = useState<{ lab: Lab; colourId: number; dE: number; reads: number } | null>(null);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const calib = freshCalibration(settings);

  // Start the rear camera; stop it when hidden or when leaving this screen.
  useEffect(() => {
    if (inArtifact()) return;
    let s: MediaStream | null = null;
    let cancelled = false;
    const start = async () => {
      try {
        s = await openCamera();
        if (cancelled) return stopCamera(s);
        setStream(s);
        setStatus('live');
      } catch {
        setStatus('unavailable');
      }
    };
    const onVis = () => {
      if (document.hidden) {
        stopCamera(s);
        s = null;
        setStream(null);
      } else if (!s) start();
    };
    start();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      stopCamera(s);
    };
  }, []);

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream]);

  // Piece mode: read the centre reticle about 10 times a second.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream || mode !== 'piece') {
      setLive(null);
      return;
    }
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' } as CanvasRenderingContext2DSettings)!;
    const gains = calib ?? NO_GAINS;
    return onFrames(video, () => {
      const side = Math.min(video.videoWidth, video.videoHeight) * 0.08;
      if (!side) return;
      ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, 64, 64);
      const lab = samplePatch(ctx.getImageData(0, 0, 64, 64), 32, 32, 30, gains);
      if (!lab) return;
      const [n] = nearestColours(lab, 1);
      setLive((prev) => ({ lab, colourId: n.colourId, dE: n.deltaE, reads: (prev?.reads ?? 0) + 1 }));
    });
  }, [stream, mode, calib?.join()]);

  const openScan = (image: LoadedImage) => {
    if (mode === 'piece') {
      const scan: Scan = { image, mode, pins: [], fallbackGains: calib };
      nav.push({ name: 'sample', scan, purpose: 'piece' });
    } else nav.push({ name: 'sample', scan: { image, mode, pins: [] }, purpose: 'outfit' });
  };

  const fromFile = async (f: File) => {
    setBusy(true);
    try {
      openScan(await loadImageFile(f));
    } catch {
      app.toast('That photo could not be read.');
    } finally {
      setBusy(false);
    }
  };
  const shoot = useFilePicker(fromFile, { capture: true });
  const gallery = useFilePicker(fromFile);

  const onShutter = async () => {
    if (status !== 'live' || !stream || !videoRef.current) return shoot.open();
    setBusy(true);
    try {
      if (mode === 'piece' && live) {
        nav.push({ name: 'colour', colourId: live.colourId, measured: live.lab, image: captureVideoFrame(videoRef.current) });
        return;
      }
      const blob = await takePhoto(stream);
      openScan(blob ? await loadImageFile(blob) : captureVideoFrame(videoRef.current));
    } finally {
      setBusy(false);
    }
  };

  const m = MODES.find((x) => x.id === mode)!;
  const canTorch = !!stream && torchSupported(stream);

  return (
    <div class="camera">
      {shoot.input}
      {gallery.input}
      {status === 'unavailable' ? (
        <div class="nocam">
          <div>
            <div class="plateart" aria-hidden="true">
              {HOME_PLATE.map((id) => (
                <div key={id} style={{ background: COLOURS[id].hex }} />
              ))}
            </div>
            <h1 style={{ fontSize: '34px' }}>Wada Scanner</h1>
            <p class="muted" style={{ maxWidth: '30ch', margin: '8px auto 0' }}>
              {inArtifact()
                ? 'Tap the red button: your phone camera opens, then you tap each garment in the photo.'
                : 'The live camera is unavailable, so the red button opens your phone camera instead.'}
            </p>
          </div>
          <div class="over" style={{ position: 'absolute' }}>
            <button class="iconbtn" aria-label="Menu" onClick={() => setMenu(true)}>
              ≡
            </button>
          </div>
        </div>
      ) : (
        <div class="view">
          <video ref={videoRef} autoplay playsInline muted aria-label="Camera viewfinder" />
          <div class="over">
            <button class="iconbtn" aria-label="Menu" onClick={() => setMenu(true)}>
              ≡
            </button>
            {canTorch && (
              <button
                class="iconbtn"
                aria-label={torch ? 'Turn torch off' : 'Turn torch on'}
                aria-pressed={torch}
                onClick={async () => {
                  try {
                    await setTorch(stream!, !torch);
                    setTorchOn(!torch);
                  } catch {
                    app.toast('The torch is not available.');
                  }
                }}
              >
                {torch ? '◉' : '○'}
              </button>
            )}
          </div>
          {mode === 'piece' && (
            <>
              <div class="reticle" aria-hidden="true" />
              {live && (
                <div class="livechip" aria-live="polite" data-reads={live.reads}>
                  <span class="sw" style={{ background: COLOURS[live.colourId].hex }} />
                  <span>
                    <span class="nm">{COLOURS[live.colourId].name}</span>{' '}
                    <span class="muted">ΔE {live.dE.toFixed(1)}</span>
                    <span class="sr">, measured {labToHex(live.lab)}</span>
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      )}
      <div class="sheet">
        <div class="seg" role="group" aria-label="Scan mode">
          {MODES.map((x) => (
            <button key={x.id} aria-pressed={x.id === mode} onClick={() => updateSettings({ lastMode: x.id })}>
              {x.label}
            </button>
          ))}
        </div>
        <p class="hint" style={{ textAlign: 'center', minHeight: '40px' }}>
          {status === 'live' ? m.live : m.photo}
          {mode === 'piece' && calib && ' Calibrated.'}
        </p>
        <div class="controls">
          <button class="btn quiet" onClick={gallery.open}>
            Gallery
          </button>
          <button class="shutter" aria-label={mode === 'piece' && status === 'live' ? 'Capture colour' : 'Take photo'} onClick={onShutter} disabled={busy} />
          <button class="btn quiet" onClick={() => nav.push({ name: 'wardrobe' })}>
            Wardrobe
          </button>
        </div>
      </div>
      {busy && <div class="toast">Reading photo…</div>}
      {menu && (
        <Sheet label="Menu" onClose={() => setMenu(false)}>
          {(
            [
              ['Browse the book', 'browse'],
              ['Wardrobe', 'wardrobe'],
              ['Settings', 'settings'],
            ] as const
          ).map(([label, name]) => (
            <button
              key={name}
              class="menu-item"
              onClick={() => {
                setMenu(false);
                nav.push({ name });
              }}
            >
              {label}
            </button>
          ))}
        </Sheet>
      )}
    </div>
  );
}
