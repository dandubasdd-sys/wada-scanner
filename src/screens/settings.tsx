import { useEffect, useRef, useState } from 'preact/hooks';
import { NEUTRAL_LABEL, type NeutralKind } from '../colour/neutral';
import { linearToLab } from '../colour/convert';
import { gainsFromReference, referenceInfo, referenceProblem } from '../colour/sample';
import { lockWhiteBalance, nextFrame, openCamera, stopCamera, unlockWhiteBalance, whiteBalanceSupport } from '../camera/stream';
import { loadImageFile } from '../image';
import { THRESHOLDS } from '../match/match';
import { copyText, inArtifact, saveFile } from '../platform';
import { freshCalibration, useApp } from '../state';
import { backupFileName, exportBackup, mergePieces, parseBackup } from '../store/backup';
import { isPersisted } from '../store/db';
import type { Strictness } from '../store/types';
import { ConfirmButton, Topbar, useFilePicker } from '../ui/kit';

const STRICT: { id: Strictness; label: string }[] = [
  { id: 'relaxed', label: 'Relaxed' },
  { id: 'standard', label: 'Standard' },
  { id: 'strict', label: 'Strict' },
];

export function SettingsScreen() {
  const app = useApp();
  const { settings, updateSettings, pieces, nav } = app;
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [pending, setPending] = useState<ReturnType<typeof parseBackup> | null>(null);
  const [backupText, setBackupText] = useState<string | null>(null);
  const calib = freshCalibration(settings);
  const t = THRESHOLDS[settings.strictness];

  useEffect(() => {
    isPersisted().then(setPersisted);
  }, [pieces.length]);

  const calibPhoto = useFilePicker(
    async (f) => {
      try {
        const image = await loadImageFile(f);
        nav.push({ name: 'sample', scan: { image, mode: 'piece', pins: [] }, purpose: 'calibrate' });
      } catch {
        app.toast('That photo could not be read.');
      }
    },
    { capture: true },
  );

  const importer = useFilePicker(
    async (f) => {
      try {
        setPending(parseBackup(await f.text()));
      } catch (e) {
        app.toast((e as Error).message);
      }
    },
    { accept: 'application/json,.json' },
  );

  const doExport = async () => {
    const text = await exportBackup(pieces, settings);
    if (await saveFile(backupFileName(), text)) {
      app.toast('Backup saved.');
      setBackupText(null);
    } else {
      setBackupText(text);
      app.toast('Saving files is blocked here. Copy the backup instead.');
    }
  };

  const ageMin = settings.calibration ? Math.round((Date.now() - settings.calibration.createdAt) / 60000) : 0;

  return (
    <main class="screen">
      {calibPhoto.input}
      {importer.input}
      <Topbar title="Settings" />

      <h2 style={{ marginTop: 0 }}>Strictness</h2>
      <div class="seg" role="group" aria-label="Strictness">
        {STRICT.map((s) => (
          <button key={s.id} aria-pressed={settings.strictness === s.id} onClick={() => updateSettings({ strictness: s.id })}>
            {s.label}
          </button>
        ))}
      </div>
      <p class="hint">
        A colour fully matches within ΔE {t.tMatch} and stops matching at ΔE {t.tOff}. Relaxed suits phone cameras.
      </p>

      <h2>Calibration</h2>
      <p class="muted">
        {calib
          ? `Calibrated ${ageMin} minute${ageMin === 1 ? '' : 's'} ago${settings.calibration?.colorTemperature ? `, white balance locked at ${Math.round(settings.calibration.colorTemperature)} K` : ''}. Used by the live camera until it is 30 minutes old.`
          : 'Not calibrated. Calibrate under the light you will scan in, by pointing at white paper.'}
      </p>
      <p class="hint">
        The most exact method is still a white reference in the photo itself: tap Mark white on the photo screen.
      </p>
      <div class="row">
        <button class="btn" onClick={() => (inArtifact() ? calibPhoto.open() : nav.push({ name: 'calibrate' }))}>
          Calibrate
        </button>
        {settings.calibration && (
          <button class="btn quiet" onClick={() => updateSettings({ calibration: null })}>
            Reset
          </button>
        )}
      </div>

      <h2>Neutrals</h2>
      <p class="muted">Neutral pieces go with anything and never lower a score.</p>
      {(Object.keys(NEUTRAL_LABEL) as NeutralKind[]).map((k) => (
        <label key={k} class="toggle">
          <span>{NEUTRAL_LABEL[k]}</span>
          <input
            type="checkbox"
            checked={settings.neutrals[k]}
            onChange={(e) => updateSettings({ neutrals: { ...settings.neutrals, [k]: (e.currentTarget as HTMLInputElement).checked } })}
          />
        </label>
      ))}

      <h2>Backup</h2>
      <p class="muted">
        {pieces.length} piece{pieces.length === 1 ? '' : 's'} in your wardrobe.{' '}
        {!app.store.durable
          ? 'This browser is not storing data, so export before you close it.'
          : persisted
            ? 'The browser has agreed to keep this data.'
            : 'The browser may clear this data if space runs low, so keep a backup.'}
      </p>
      <div class="row">
        <button class="btn" onClick={doExport}>
          Export backup
        </button>
        <button class="btn" onClick={importer.open}>
          Import backup
        </button>
      </div>
      {backupText && (
        <div class="card" style={{ marginTop: '12px' }}>
          <p class="muted">Copy this text and keep it somewhere safe. To restore it, paste it into a .json file and import it.</p>
          <button
            class="btn primary"
            onClick={async () => app.toast((await copyText(backupText)) ? 'Backup copied.' : 'Copy failed. Select the text below instead.')}
          >
            Copy backup ({Math.round(backupText.length / 1024)} KB)
          </button>
          <textarea readOnly rows={4} style={{ marginTop: '8px', fontSize: '12px' }} value={backupText.slice(0, 2000) + (backupText.length > 2000 ? '…' : '')} />
        </div>
      )}
      {pending && (
        <div class="card" style={{ marginTop: '12px' }}>
          <p>
            Backup with {pending.pieces.length} piece{pending.pieces.length === 1 ? '' : 's'}.
          </p>
          <div class="row">
            <button
              class="btn primary"
              onClick={async () => {
                await app.replaceAllPieces(mergePieces(pieces, pending.pieces));
                setPending(null);
                app.toast('Backup merged.');
              }}
            >
              Merge
            </button>
            <ConfirmButton
              label="Replace everything"
              confirmLabel="Tap again: replace all"
              onConfirm={async () => {
                await app.replaceAllPieces(pending.pieces);
                if (pending.settings) updateSettings({ ...pending.settings, calibration: null });
                setPending(null);
                app.toast('Wardrobe replaced from backup.');
              }}
            />
            <button class="btn quiet" onClick={() => setPending(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <h2>About</h2>
      <p class="muted">
        Colours and combinations from Sanzo Wada's <em>A Dictionary of Color Combinations</em> (1933–34; Seigensha edition), digitised
        as an open dataset by Dain M. Blodorn Kim and Matt DesLauriers (MIT licence). This app is MIT-licensed open source.
      </p>
      <p class="muted">
        Matching uses CIEDE2000 with lightness weighted at half, the textile convention. Phone cameras only approximate colour, so
        results are a guide. Photos never leave your phone except in a backup you export.
      </p>
    </main>
  );
}

/**
 * Live calibration. Auto white balance makes white paper look neutral whatever the light, so
 * measuring it under auto white balance teaches nothing. Where the camera allows it, sweep the
 * colour temperature to find the one that makes the paper neutral, lock it, then measure the small
 * remaining cast as gains. Without a lockable white balance, say so plainly.
 */
export function CalibrateScreen() {
  const app = useApp();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [state, setState] = useState<'starting' | 'ready' | 'measuring' | 'failed'>('starting');
  const [progress, setProgress] = useState('');
  const photo = useFilePicker(
    async (f) => app.nav.replace({ name: 'sample', scan: { image: await loadImageFile(f), mode: 'piece', pins: [] }, purpose: 'calibrate' }),
    { capture: true },
  );

  useEffect(() => {
    let s: MediaStream | null = null;
    openCamera()
      .then((x) => {
        s = x;
        setStream(x);
        setState('ready');
      })
      .catch(() => setState('failed'));
    return () => stopCamera(s);
  }, []);
  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream]);

  const read = async (video: HTMLVideoElement, frames: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' } as CanvasRenderingContext2DSettings)!;
    const sums = [0, 0, 0];
    let clipped = 0;
    for (let n = 0; n < frames; n++) {
      await nextFrame(video);
      const side = Math.min(video.videoWidth, video.videoHeight) * 0.2;
      ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, 64, 64);
      const info = referenceInfo(ctx.getImageData(0, 0, 64, 64), 32, 32, 30);
      info.mean.forEach((v, i) => (sums[i] += v / frames));
      clipped += info.clipped / frames;
    }
    return { mean: sums as [number, number, number], clipped };
  };
  const chroma = (m: [number, number, number]) => {
    const [, a, b] = linearToLab(...m);
    return Math.hypot(a, b);
  };
  const settle = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const measure = async () => {
    const video = videoRef.current;
    if (!video || !stream) return;
    setState('measuring');
    const wb = whiteBalanceSupport(stream);
    let kelvin: number | undefined;
    try {
      if (wb.lockable && wb.range) {
        const { min, max } = wb.range;
        const tryK = async (k: number) => {
          await lockWhiteBalance(stream, k);
          await settle(250);
          return chroma((await read(video, 3)).mean);
        };
        let best = min, bestC = Infinity;
        const coarse = 8;
        for (let i = 0; i < coarse; i++) {
          const k = min + ((max - min) * i) / (coarse - 1);
          setProgress(`Finding the white balance… ${Math.round(((i + 1) / 14) * 100)}%`);
          const c = await tryK(k);
          if (c < bestC) [best, bestC] = [k, c];
        }
        const span = (max - min) / (coarse - 1);
        for (let i = 0; i < 6; i++) {
          const k = Math.max(min, Math.min(max, best - span / 2 + (span * i) / 5));
          setProgress(`Finding the white balance… ${Math.round(((coarse + i + 1) / 14) * 100)}%`);
          const c = await tryK(k);
          if (c < bestC) [best, bestC] = [k, c];
        }
        kelvin = best;
        await lockWhiteBalance(stream, kelvin);
        await settle(300);
      }
      setProgress('Measuring the paper…');
      const ref = await read(video, 30);
      const problem = referenceProblem({ mean: ref.mean, clipped: ref.clipped });
      if (problem) {
        if (!kelvin) await unlockWhiteBalance(stream);
        setState('ready');
        setProgress('');
        app.toast(
          problem === 'blown'
            ? 'The paper is over-exposed. Tilt it away from the light and try again.'
            : problem === 'dark'
              ? 'Too dark. Move into better light and try again.'
              : 'That does not look like white paper. Fill the circle with plain white paper.',
        );
        return;
      }
      app.updateSettings({ calibration: { gains: gainsFromReference(ref.mean), createdAt: Date.now(), colorTemperature: kelvin } });
      app.toast(
        kelvin
          ? `Calibrated: white balance locked at ${Math.round(kelvin)} K for 30 minutes.`
          : 'Calibrated. This camera can’t lock white balance, so live readings may still drift; a white reference in a photo is more exact.',
      );
      app.nav.pop();
    } catch {
      setState('ready');
      setProgress('');
      app.toast('Calibration failed. Try again, or use a white reference in a photo.');
    }
  };

  return (
    <div class="camera">
      {photo.input}
      {state === 'failed' ? (
        <main class="screen">
          <Topbar title="Calibrate" />
          <p class="muted">The live camera is unavailable. Take a photo of white paper instead.</p>
          <button class="btn primary" onClick={photo.open}>
            Take a photo
          </button>
        </main>
      ) : (
        <>
          <div class="view">
            <video ref={videoRef} autoplay playsInline muted aria-label="Camera viewfinder" />
            <div class="reticle" style={{ width: '140px', height: '140px', margin: '-70px 0 0 -70px' }} aria-hidden="true" />
            <div class="over">
              <button class="iconbtn" aria-label="Back" onClick={() => app.nav.pop()}>
                ‹
              </button>
            </div>
          </div>
          <div class="sheet">
            <p style={{ textAlign: 'center' }}>
              {progress || 'Fill the circle with plain white paper, under the light you will scan in. Avoid glare.'}
            </p>
            <button class="btn primary wide" disabled={state !== 'ready'} onClick={measure}>
              {state === 'measuring' ? 'Calibrating…' : 'Calibrate'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
