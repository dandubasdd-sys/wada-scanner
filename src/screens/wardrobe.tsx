import { useEffect, useMemo, useState } from 'preact/hooks';
import { labToHex, type Lab } from '../colour/convert';
import { classifyNeutral } from '../colour/neutral';
import { COLOURS } from '../data';
import { loadImageFile, photoAndThumb, uid, type LoadedImage } from '../image';
import { nearestColours } from '../match/match';
import { isNeutral, pinRadius, resample, samplePin, useApp, whiteProblem, type Scan, type ScanPin } from '../state';
import { WHITE_PROBLEM_TEXT } from './sample';
import { GARMENT_LABEL, GARMENT_PLURAL, GARMENT_TYPES, type GarmentType, type Piece } from '../store/types';
import { ConfirmButton, fmtDE, Topbar, useFilePicker, useObjectUrl } from '../ui/kit';
import { Stage } from '../ui/stage';

export function WardrobeScreen() {
  const app = useApp();
  const { pieces, nav } = app;
  const [busy, setBusy] = useState(false);
  const add = useFilePicker(
    async (f) => {
      setBusy(true);
      try {
        nav.push({ name: 'piece', image: await loadImageFile(f) });
      } catch {
        app.toast('That photo could not be read.');
      } finally {
        setBusy(false);
      }
    },
    { capture: true },
  );

  return (
    <main class="screen">
      {add.input}
      <Topbar
        title="Wardrobe"
        right={
          <button class="btn primary" onClick={add.open} disabled={busy}>
            {busy ? 'Reading…' : 'Add piece'}
          </button>
        }
      />
      {pieces.length >= 2 && (
        <button class="btn wide" style={{ marginBottom: '12px' }} onClick={() => nav.push({ name: 'outfits' })}>
          Mix and match outfits
        </button>
      )}
      {!app.store.durable && (
        <div class="notice">This browser is not letting the app store data, so your wardrobe lasts only until you close it. Export a backup in Settings.</div>
      )}
      {!pieces.length && (
        <div class="card">
          <p>Your wardrobe is empty.</p>
          <p class="muted">
            Photograph one piece at a time, tap its colours and pick its type. Saved pieces show up as suggestions when an outfit is missing a colour.
          </p>
          <p class="muted">You can also tag pins on a result and save them in one go.</p>
        </div>
      )}
      {GARMENT_TYPES.map((t) => {
        const list = pieces.filter((p) => p.type === t);
        if (!list.length) return null;
        return (
          <section key={t}>
            <h2>
              {GARMENT_PLURAL[t]} <span class="muted">{list.length}</span>
            </h2>
            <div class="grid3">
              {list.map((p) => (
                <PieceTile key={p.id} piece={p} onClick={() => nav.push({ name: 'piece', pieceId: p.id })} />
              ))}
            </div>
          </section>
        );
      })}
    </main>
  );
}

function PieceTile({ piece, onClick }: { piece: Piece; onClick: () => void }) {
  const url = useObjectUrl(piece.thumb);
  const names = piece.colours.map((c) => COLOURS[nearestColours(c.lab, 1)[0].colourId].name);
  return (
    <button class="piece-tile" onClick={onClick} aria-label={`${GARMENT_LABEL[piece.type]}${piece.name ? `, ${piece.name}` : ''}: ${names.join(', ')}`}>
      {url ? <img src={url} alt="" /> : <div class="thumb" style={{ width: '100%', aspectRatio: '1', height: 'auto' }} />}
      <div class="dots">
        {piece.colours.map((c, i) => (
          <span key={i} class="dot" style={{ background: c.hex }} />
        ))}
      </div>
      <div class="label">{piece.name || names[0]}</div>
    </button>
  );
}

/** Add or edit one piece: photo, 1-3 colour pins, a garment type and an optional name. */
export function PieceScreen({ pieceId, image, preset }: { pieceId?: string; image?: LoadedImage; preset?: { lab: Lab } }) {
  const app = useApp();
  const { pieces, settings, nav } = app;
  const existing = pieceId ? pieces.find((p) => p.id === pieceId) : undefined;
  const [img, setImg] = useState<LoadedImage | undefined>(image);
  const [scan, setScan] = useState<Scan | null>(null);
  const [type, setType] = useState<GarmentType | undefined>(existing?.type);
  const [name, setName] = useState(existing?.name ?? '');
  const [saving, setSaving] = useState(false);
  const [neutralFlips, setNeutralFlips] = useState<Record<number, boolean>>({});
  const [whiteMode, setWhiteMode] = useState(false);

  // Editing: load the stored photo so colours can be re-picked.
  useEffect(() => {
    if (!img && existing) loadImageFile(existing.photo).then(setImg).catch(() => undefined);
  }, [existing?.id]);

  useEffect(() => {
    if (!img) return;
    const s: Scan = { image: img, mode: 'piece', pins: [], sampleSize: settings.sampleSize };
    if (!existing) {
      const x = img.width / 2, y = img.height / 2;
      const info = samplePin(s, x, y);
      const lab = preset?.lab ?? info?.lab;
      if (lab) s.pins = [{ id: 1, x, y, lab, clipped: info?.clipped }];
    }
    setScan(s);
  }, [img]);

  const pins = scan?.pins ?? [];
  const nearest = useMemo(() => new Map(pins.map((p) => [p.id, nearestColours(p.lab, 1)[0]])), [pins]);

  if (pieceId && !existing) {
    return (
      <main class="screen">
        <Topbar title="Piece" />
        <p class="muted">This piece no longer exists.</p>
      </main>
    );
  }

  const coloursOut = () => {
    if (pins.length)
      return pins.map((p: ScanPin) => {
        const neutral = neutralFlips[p.id] ?? isNeutral(p, settings.neutrals);
        return { lab: p.lab, hex: labToHex(p.lab), neutral };
      });
    return existing?.colours.map((c, i) => ({ ...c, neutral: neutralFlips[i + 1] ?? c.neutral })) ?? [];
  };

  const save = async () => {
    if (!type) return app.toast('Pick a garment type first.');
    const colours = coloursOut();
    if (!colours.length) return app.toast('Tap at least one colour.');
    setSaving(true);
    try {
      const now = Date.now();
      const imgs = img && (!existing || pins.length) ? await photoAndThumb(img.canvas) : { photo: existing!.photo, thumb: existing!.thumb };
      const piece: Piece = {
        id: existing?.id ?? uid(),
        type,
        name: name.trim() || undefined,
        ...imgs,
        colours,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await app.savePieces([piece]);
      app.toast(existing ? 'Piece updated.' : 'Added to your wardrobe.');
      nav.pop();
    } catch {
      app.toast('Could not save this piece.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main class="screen">
      <Topbar title={existing ? 'Edit piece' : 'New piece'} />
      {scan && (
        <div class="notice row between">
          <span>
            {scan.white
              ? (() => {
                  const pr = whiteProblem(scan);
                  return pr ? WHITE_PROBLEM_TEXT[pr] : 'White reference set: colours corrected for this light.';
                })()
              : whiteMode
                ? 'Now tap something white or light grey in the photo.'
                : 'For exact colours, include white paper in the photo and mark it.'}
          </span>
          {scan.white ? (
            <button class="btn quiet" onClick={() => setScan(resample({ ...scan, white: undefined }))}>
              Remove
            </button>
          ) : (
            <button class="btn" aria-pressed={whiteMode} onClick={() => setWhiteMode(!whiteMode)}>
              {whiteMode ? 'Cancel' : 'Mark white'}
            </button>
          )}
        </div>
      )}
      {scan ? (
        <Stage
          image={scan.image}
          pins={pins.map((p) => ({ id: p.id, x: p.x, y: p.y, hex: labToHex(p.lab), label: `Colour ${p.id}`, warn: (p.clipped ?? 0) > 0.3 }))}
          white={scan.white}
          sampleRadius={pinRadius(scan.image, scan.sampleSize)}
          whiteRadius={pinRadius(scan.image, 'm')}
          onTap={(x, y) => {
            if (whiteMode) {
              setScan(resample({ ...scan, white: { x, y } }));
              setWhiteMode(false);
              return;
            }
            const info = samplePin(scan, x, y);
            if (!info) return;
            if (pins.length >= 3) return app.toast('Up to 3 colours per piece. Hold a pin to remove it.');
            const used = new Set(pins.map((p) => p.id));
            const id = [1, 2, 3].find((n) => !used.has(n))!;
            setScan({ ...scan, pins: [...pins, { id, x, y, lab: info.lab, clipped: info.clipped }].sort((a, b) => a.id - b.id) });
          }}
          onMove={(id, x, y) => {
            const info = samplePin(scan, x, y);
            if (info) setScan({ ...scan, pins: pins.map((p) => (p.id === id ? { ...p, x, y, lab: info.lab, clipped: info.clipped } : p)) });
          }}
          onMoveWhite={(x, y) => setScan(resample({ ...scan, white: { x, y } }))}
          onSelect={() => undefined}
          onHold={(id) => setScan({ ...scan, pins: pins.filter((p) => p.id !== id) })}
        />
      ) : (
        <div class="card muted">Loading photo…</div>
      )}
      <p class="hint">
        {existing && !pins.length
          ? 'Tap the photo to re-pick colours, or keep the saved ones below.'
          : 'Tap up to 3 colours on the garment. Hold a pin to remove it.'}
      </p>

      <div class="stack">
        {(pins.length ? pins.map((p) => ({ key: p.id, lab: p.lab, auto: isNeutral(p, settings.neutrals) })) : existing?.colours.map((c, i) => ({ key: i + 1, lab: c.lab, auto: c.neutral })) ?? []).map(
          (c) => {
            const n = pins.length ? nearest.get(c.key)! : nearestColours(c.lab, 1)[0];
            const neutral = neutralFlips[c.key] ?? c.auto;
            return (
              <div key={c.key} class="row">
                <span class="badge">{c.key}</span>
                <span class="dot" style={{ background: labToHex(c.lab), width: '28px', height: '28px' }} aria-hidden="true" />
                <span style={{ flex: 1 }}>
                  <span style={{ fontFamily: 'var(--display)', fontSize: '18px' }}>{COLOURS[n.colourId].name}</span>{' '}
                  <span class="muted">{fmtDE(n.deltaE)}</span>
                </span>
                <button class="chip" aria-pressed={neutral} onClick={() => setNeutralFlips({ ...neutralFlips, [c.key]: !neutral })}>
                  {neutral ? 'Neutral' : classifyNeutral(c.lab, settings.neutrals) ? 'Neutral (off)' : 'Neutral'}
                </button>
              </div>
            );
          },
        )}
      </div>

      <h2>Type</h2>
      <div class="chips">
        {GARMENT_TYPES.map((t) => (
          <button key={t} class="chip" aria-pressed={type === t} onClick={() => setType(t)}>
            {GARMENT_LABEL[t]}
          </button>
        ))}
      </div>
      <label class="field">
        <span class="muted">Name (optional)</span>
        <input id="piece-name" type="text" value={name} maxLength={60} placeholder="e.g. Rust overshirt" onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
      </label>

      <button class="btn primary wide" style={{ marginTop: '12px' }} disabled={saving || !type} onClick={save}>
        {saving ? 'Saving…' : existing ? 'Save changes' : 'Add to wardrobe'}
      </button>
      {existing && (
        <div style={{ marginTop: '12px' }}>
          <ConfirmButton
            class="btn danger wide"
            label="Delete piece"
            confirmLabel="Tap again to delete"
            onConfirm={async () => {
              await app.deletePiece(existing.id);
              app.toast('Piece deleted.');
              nav.pop();
            }}
          />
        </div>
      )}
    </main>
  );
}
