import { useMemo, useState } from 'preact/hooks';
import { labToHex } from '../colour/convert';
import { classifyNeutral, NEUTRAL_LABEL } from '../colour/neutral';
import { gainsFromReference, meanLinear } from '../colour/sample';
import { COLOURS } from '../data';
import { nearestColours } from '../match/match';
import { isNeutral, pinRadius, resample, samplePin, useApp, type Scan, type ScanPin } from '../state';
import { GARMENT_LABEL, GARMENT_TYPES } from '../store/types';
import { fmtDE, Topbar } from '../ui/kit';
import { Stage } from '../ui/stage';

const MAX_PINS = 6;

export function SampleScreen({ scan: initial, purpose }: { scan: Scan; purpose: 'outfit' | 'piece' | 'calibrate' }) {
  const app = useApp();
  const { settings, nav } = app;
  const [scan, setScan] = useState<Scan>(() => {
    if (purpose === 'piece' && !initial.pins.length) {
      const x = initial.image.width / 2, y = initial.image.height / 2;
      const lab = samplePin(initial, x, y);
      return lab ? { ...initial, pins: [{ id: 1, x, y, lab }] } : initial;
    }
    return initial;
  });
  const [selected, setSelected] = useState<number | undefined>();
  const [whiteMode, setWhiteMode] = useState(purpose === 'calibrate');

  const nearest = useMemo(() => new Map(scan.pins.map((p) => [p.id, nearestColours(p.lab, 1)[0]])), [scan.pins]);

  const setWhite = (x: number, y: number) => setScan((s) => resample({ ...s, white: { x, y } }));
  const updatePin = (id: number, patch: Partial<ScanPin>) =>
    setScan((s) => ({ ...s, pins: s.pins.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const removePin = (id: number) => {
    setScan((s) => ({ ...s, pins: s.pins.filter((p) => p.id !== id) }));
    if (selected === id) setSelected(undefined);
  };

  const onTap = (x: number, y: number) => {
    if (whiteMode || purpose === 'calibrate') {
      setWhite(x, y);
      if (purpose !== 'calibrate') setWhiteMode(false);
      return;
    }
    const lab = samplePin(scan, x, y);
    if (!lab) return;
    if (purpose === 'piece') {
      setScan((s) => ({ ...s, pins: [{ ...(s.pins[0] ?? { id: 1 }), id: 1, x, y, lab, neutralOverride: undefined }] }));
      return;
    }
    if (scan.pins.length >= MAX_PINS) return app.toast(`Up to ${MAX_PINS} pins. Hold a pin to remove it.`);
    const used = new Set(scan.pins.map((p) => p.id));
    const id = [1, 2, 3, 4, 5, 6].find((n) => !used.has(n))!;
    setScan((s) => ({ ...s, pins: [...s.pins, { id, x, y, lab }].sort((a, b) => a.id - b.id) }));
    setSelected(id);
  };

  const onMove = (id: number, x: number, y: number) => {
    const lab = samplePin(scan, x, y);
    if (lab) updatePin(id, { x, y, lab });
  };

  const done = () => {
    if (purpose === 'calibrate') {
      if (!scan.white) return app.toast('Tap something white first.');
      const gains = gainsFromReference(meanLinear(scan.image.pixels, scan.white.x, scan.white.y, pinRadius(scan.image)));
      app.updateSettings({ calibration: { gains, createdAt: Date.now() } });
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

  return (
    <main class="screen">
      <Topbar title={title} />
      <Stage
        image={scan.image}
        pins={scan.pins.map((p) => {
          const n = nearest.get(p.id)!;
          return { id: p.id, x: p.x, y: p.y, hex: labToHex(p.lab), label: `Pin ${p.id}, ${COLOURS[n.colourId].name}` };
        })}
        white={scan.white}
        selected={selected}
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
          ? 'Tap white paper or a white wall in the photo. The app corrects colours for this light for 30 minutes.'
          : whiteMode
            ? 'Now tap something white or grey in the photo.'
            : purpose === 'piece'
              ? 'Tap the garment to move the pin.'
              : 'Tap to add a pin, drag to move it, hold to remove it. Skip skin, hair and the background.'}
      </p>

      {purpose !== 'calibrate' && (
        <div class="row between" style={{ marginTop: '4px' }}>
          {scan.white ? (
            <>
              <span class="muted">White reference set: colours corrected for this light.</span>
              <button class="btn quiet" onClick={() => setScan((s) => resample({ ...s, white: undefined }))}>
                Remove
              </button>
            </>
          ) : (
            <button class="btn quiet" aria-pressed={whiteMode} onClick={() => setWhiteMode(!whiteMode)}>
              {whiteMode ? 'Cancel white reference' : 'Mark something white (truer colour)'}
            </button>
          )}
        </div>
      )}

      {purpose !== 'calibrate' && (
        <div class="pinrows">
          {scan.pins.map((p) => {
            const n = nearest.get(p.id)!;
            const neutral = isNeutral(p, settings.neutrals);
            const kind = classifyNeutral(p.lab, settings.neutrals);
            return (
              <div key={p.id} class={`pinrow ${selected === p.id ? 'selected' : ''}`} onClick={() => setSelected(p.id)}>
                <div class="row">
                  <span class="badge">{p.id}</span>
                  <span class="dot" style={{ background: labToHex(p.lab), width: '28px', height: '28px' }} aria-hidden="true" />
                  <span style={{ flex: 1 }}>
                    <span style={{ fontFamily: 'var(--display)', fontSize: '18px' }}>{COLOURS[n.colourId].name}</span>{' '}
                    <span class="muted">{fmtDE(n.deltaE)}</span>
                  </span>
                </div>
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
