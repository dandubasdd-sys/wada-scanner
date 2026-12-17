import { useMemo, useState } from 'preact/hooks';
import { labToHex } from '../colour/convert';
import { classifyNeutral, NEUTRAL_LABEL } from '../colour/neutral';
import { gainsFromReference, type ReferenceProblem } from '../colour/sample';
import { COLOURS } from '../data';
import { nearestColours } from '../match/match';
import { isNeutral, pinRadius, resample, samplePin, useApp, whiteInfo, whiteProblem, type Scan, type ScanPin } from '../state';
import { GARMENT_LABEL, GARMENT_TYPES, SAMPLE_LABEL, type SampleSize } from '../store/types';
import { fmtDE, Topbar } from '../ui/kit';
import { Stage } from '../ui/stage';

const MAX_PINS = 6;

export const WHITE_PROBLEM_TEXT: Record<Exclude<ReferenceProblem, null>, string> = {
  blown: 'That white is over-exposed, so it can’t correct colours well. Tap a white in shade, or a light grey.',
  dark: 'That spot is too dark to use as white. Tap something brighter.',
  coloured: 'That spot doesn’t look white or grey. Tap plain white paper, a wall or a sheet.',
};

export function SampleScreen({ scan: initial, purpose }: { scan: Scan; purpose: 'outfit' | 'piece' | 'calibrate' }) {
  const app = useApp();
  const { settings, nav } = app;
  const [scan, setScan] = useState<Scan>(() => {
    const s: Scan = { ...initial, sampleSize: initial.sampleSize ?? settings.sampleSize };
    if (purpose === 'piece' && !s.pins.length) {
      const x = s.image.width / 2, y = s.image.height / 2;
      const info = samplePin(s, x, y);
      return info ? { ...s, pins: [{ id: 1, x, y, lab: info.lab, clipped: info.clipped }] } : s;
    }
    return s;
  });
  const [selected, setSelected] = useState<number | undefined>();
  const [whiteMode, setWhiteMode] = useState(purpose === 'calibrate');

  const nearest = useMemo(() => new Map(scan.pins.map((p) => [p.id, nearestColours(p.lab, 1)[0]])), [scan.pins]);
  const problem = whiteProblem(scan);

  const setWhite = (x: number, y: number) => setScan((s) => resample({ ...s, white: { x, y } }));
  const updatePin = (id: number, patch: Partial<ScanPin>) =>
    setScan((s) => ({ ...s, pins: s.pins.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const removePin = (id: number) => {
    setScan((s) => ({ ...s, pins: s.pins.filter((p) => p.id !== id) }));
    if (selected === id) setSelected(undefined);
  };
  const setSize = (size: SampleSize) => {
    app.updateSettings({ sampleSize: size });
    setScan((s) => resample({ ...s, sampleSize: size }));
  };

  const onTap = (x: number, y: number) => {
    if (whiteMode || purpose === 'calibrate') {
      setWhite(x, y);
      if (purpose !== 'calibrate') setWhiteMode(false);
      return;
    }
    const info = samplePin(scan, x, y);
    if (!info) return;
    if (purpose === 'piece') {
      setScan((s) => ({ ...s, pins: [{ ...(s.pins[0] ?? { id: 1 }), id: 1, x, y, lab: info.lab, clipped: info.clipped, neutralOverride: undefined }] }));
      return;
    }
    if (scan.pins.length >= MAX_PINS) return app.toast(`Up to ${MAX_PINS} pins. Hold a pin to remove it.`);
    const used = new Set(scan.pins.map((p) => p.id));
    const id = [1, 2, 3, 4, 5, 6].find((n) => !used.has(n))!;
    setScan((s) => ({ ...s, pins: [...s.pins, { id, x, y, lab: info.lab, clipped: info.clipped }].sort((a, b) => a.id - b.id) }));
    setSelected(id);
  };

  const onMove = (id: number, x: number, y: number) => {
    const info = samplePin(scan, x, y);
    if (info) updatePin(id, { x, y, lab: info.lab, clipped: info.clipped });
  };

  const done = () => {
    if (purpose === 'calibrate') {
      const info = whiteInfo(scan);
      if (!info) return app.toast('Tap something white first.');
      if (problem) return app.toast(WHITE_PROBLEM_TEXT[problem]);
      app.updateSettings({ calibration: { gains: gainsFromReference(info.mean), createdAt: Date.now() } });
      app.toast('Calibrated for the next 30 minutes.');
      return nav.pop();
    }
    if (purpose === 'piece') {
      const p = scan.pins[0];
      if (!p) return;
      return nav.push({ name: 'colour', colourId: nearest.get(p.id)!.colourId, measured: p.lab, image: scan.image });
    }
    nav.push({ name: 'result', scan });
  };

  const title = purpose === 'calibrate' ? 'Tap something white' : purpose === 'piece' ? 'Tap the garment' : 'Tap each garment';
  const radius = pinRadius(scan.image, scan.sampleSize);

  return (
    <main class="screen">
      <Topbar title={title} />

      {purpose !== 'calibrate' &&
        (scan.white ? (
          problem ? (
            <div class="notice">{WHITE_PROBLEM_TEXT[problem]}</div>
          ) : (
            <div class="notice good row between">
              <span>White reference set: colours are corrected for this light.</span>
              <button class="btn quiet" onClick={() => setScan((s) => resample({ ...s, white: undefined }))}>
                Remove
              </button>
            </div>
          )
        ) : (
          <div class="notice row between">
            <span>{whiteMode ? 'Now tap something white or light grey in the photo.' : 'For exact colours, first mark something white in the photo: paper, a wall or a sheet.'}</span>
            <button class="btn" aria-pressed={whiteMode} onClick={() => setWhiteMode(!whiteMode)}>
              {whiteMode ? 'Cancel' : 'Mark white'}
            </button>
          </div>
        ))}

      <Stage
        image={scan.image}
        pins={scan.pins.map((p) => {
          const n = nearest.get(p.id)!;
          return { id: p.id, x: p.x, y: p.y, hex: labToHex(p.lab), label: `Pin ${p.id}, ${COLOURS[n.colourId].name}`, warn: (p.clipped ?? 0) > 0.3 };
        })}
        white={scan.white}
        selected={selected}
        sampleRadius={radius}
        whiteRadius={pinRadius(scan.image, 'm')}
        onTap={onTap}
        onMove={onMove}
        onSelect={setSelected}
        onHold={(id) => {
          removePin(id);
          app.toast(`Pin ${id} removed`);
        }}
        onMoveWhite={setWhite}
      />
      <p class="hint">
        {purpose === 'calibrate'
          ? 'Tap white paper or a white wall in the photo. Colours are corrected for this light for 30 minutes.'
          : whiteMode
            ? 'Tap something white or light grey. Touch and slide to aim with the magnifier.'
            : purpose === 'piece'
              ? 'Tap the garment to move the pin. Touch and slide to aim with the magnifier.'
              : 'Tap to add a pin; touch and slide to aim with the magnifier. Drag a pin to move it, hold to remove it. Skip skin, hair, shadows and shiny spots.'}
      </p>

      {purpose !== 'calibrate' && (
        <div class="sizebar" role="group" aria-label="Sample size">
          <span class="muted">Sample size</span>
          {(['s', 'm', 'l'] as SampleSize[]).map((s) => (
            <button key={s} class="chip" aria-pressed={scan.sampleSize === s} onClick={() => setSize(s)}>
              {SAMPLE_LABEL[s]}
            </button>
          ))}
        </div>
      )}

      {purpose !== 'calibrate' && (
        <div class="pinrows">
          {scan.pins.map((p) => {
            const n = nearest.get(p.id)!;
            const neutral = isNeutral(p, settings.neutrals);
            const kind = classifyNeutral(p.lab, settings.neutrals);
            return (
              <div key={p.id} class={`pinrow ${selected === p.id ? 'selected' : ''}`} onClick={() => setSelected(p.id)} data-lab={p.lab.map((v) => v.toFixed(2)).join(',')}>
                <div class="row">
                  <span class="badge">{p.id}</span>
                  <span class="dot" style={{ background: labToHex(p.lab), width: '28px', height: '28px' }} aria-hidden="true" />
                  <span style={{ flex: 1 }}>
                    <span style={{ fontFamily: 'var(--display)', fontSize: '18px' }}>{COLOURS[n.colourId].name}</span>{' '}
                    <span class="muted">{fmtDE(n.deltaE)}</span>
                  </span>
                </div>
                {(p.clipped ?? 0) > 0.3 && <div class="warnline">This spot is over-exposed (shine or glare), so its colour is unreliable. Move the pin.</div>}
                {purpose === 'outfit' && (
                  <div class="chips" style={{ marginTop: '8px' }}>
                    <button
                      class="chip"
                      aria-pressed={neutral}
                      onClick={(e) => {
                        e.stopPropagation();
                        updatePin(p.id, { neutralOverride: !neutral });
                      }}
                    >
                      {neutral && kind && p.neutralOverride === undefined ? `Neutral: ${NEUTRAL_LABEL[kind]}` : 'Neutral'}
                    </button>
                    {GARMENT_TYPES.map((t) => (
                      <button
                        key={t}
                        class="chip"
                        aria-pressed={p.type === t}
                        onClick={(e) => {
                          e.stopPropagation();
                          updatePin(p.id, { type: p.type === t ? undefined : t });
                        }}
                      >
                        {GARMENT_LABEL[t]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {purpose === 'calibrate' && problem && <div class="notice">{WHITE_PROBLEM_TEXT[problem]}</div>}

      <button
        class="btn primary wide"
        style={{ marginTop: '20px' }}
        disabled={purpose === 'calibrate' ? !scan.white : !scan.pins.length}
        onClick={done}
      >
        {purpose === 'calibrate' ? 'Use as white' : purpose === 'piece' ? 'Find matches' : 'Match'}
      </button>
    </main>
  );
}
