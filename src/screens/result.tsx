import { useMemo, useState } from 'preact/hooks';
import { labToHex } from '../colour/convert';
import { COLOURS, comboById } from '../data';
import { cropSquare, photoAndThumb, uid } from '../image';
import { bestTwoColourCombos, piecesForColour, rankOutfit, type ComboResult, type OutfitPin } from '../match/match';
import { isNeutral, useApp, type Scan } from '../state';
import { GARMENT_LABEL, type GarmentType, type Piece } from '../store/types';
import { fmtDE, Plate, Thumb, Topbar } from '../ui/kit';

export function ResultScreen({ scan }: { scan: Scan }) {
  const app = useApp();
  const { settings, pieces, nav } = app;
  const [saving, setSaving] = useState(false);

  const pins: OutfitPin[] = useMemo(
    () => scan.pins.map((p) => ({ id: p.id, lab: p.lab, neutral: isNeutral(p, settings.neutrals), type: p.type })),
    [scan, settings.neutrals],
  );
  const result = useMemo(() => rankOutfit(pins, settings.strictness), [pins, settings.strictness]);
  const outfitTypes = pins.map((p) => p.type).filter(Boolean) as GarmentType[];
  const best = result.top[0];
  const tagged = scan.pins.filter((p) => p.type);

  const addPieces = async () => {
    setSaving(true);
    try {
      const side = Math.min(scan.image.width, scan.image.height) * 0.35;
      const now = Date.now();
      const created: Piece[] = [];
      for (const p of tagged) {
        const { photo, thumb } = await photoAndThumb(cropSquare(scan.image.canvas, p.x, p.y, side));
        created.push({
          id: uid(),
          type: p.type!,
          photo,
          thumb,
          colours: [{ lab: p.lab, hex: labToHex(p.lab), neutral: isNeutral(p, settings.neutrals) }],
          createdAt: now,
          updatedAt: now,
        });
      }
      await app.savePieces(created);
      app.toast(`Saved ${created.length} piece${created.length === 1 ? '' : 's'} to your wardrobe.`);
    } catch {
      app.toast('Could not save those pieces.');
    } finally {
      setSaving(false);
    }
  };

  const meta = (r: ComboResult) =>
    r.pairs.map((x) => (x.pinId === undefined ? { text: 'Missing', missing: true } : { text: `Pin ${x.pinId} · ${fmtDE(x.deltaE)}` }));

  return (
    <main class="screen">
      <Topbar
        title="Result"
        right={
          <button class="btn quiet" onClick={() => nav.reset()}>
            Retake
          </button>
        }
      />

      <section aria-label="Your scan">
        <div class="chips">
          {scan.pins.map((p) => (
            <span key={p.id} class="chip colour">
              <span class="dot" style={{ background: labToHex(p.lab) }} aria-hidden="true" />
              Pin {p.id}
              {p.type ? ` · ${GARMENT_LABEL[p.type]}` : ''}
              {isNeutral(p, settings.neutrals) ? ' · neutral' : ''}
            </span>
          ))}
        </div>
      </section>

      {result.neutralOnly ? (
        <NeutralOnly outfitTypes={outfitTypes} />
      ) : (
        <>
          <div class="score" aria-live="polite">
            <span class="num">{best.score}</span>
            <span class="word">{best.word}</span>
          </div>
          <Plate comboId={best.comboId} size="large" meta={meta(best)} onClick={() => nav.push({ name: 'combo', comboId: best.comboId })} />
          {best.extras.length > 0 && (
            <p class="hint">
              {best.extras.map((id) => `Pin ${id}`).join(' and ')} {best.extras.length === 1 ? 'is' : 'are'} not part of this
              combination, which lowers the score.
            </p>
          )}

          {best.missing.map((colourId) => {
            const sugg = piecesForColour(colourId, pieces, settings.strictness, outfitTypes).slice(0, 8);
            return (
              <div key={colourId} class="card" style={{ marginTop: '16px' }}>
                <div class="row">
                  <span class="swatch" style={{ background: COLOURS[colourId].hex, width: '56px', height: '56px' }} aria-hidden="true" />
                  <div style={{ flex: 1 }}>
                    <div class="muted">Missing colour</div>
                    <button
                      class="plate"
                      style={{ fontFamily: 'var(--display)', fontSize: '22px' }}
                      onClick={() => nav.push({ name: 'colour', colourId })}
                    >
                      {COLOURS[colourId].name}
                    </button>
                    <div class="muted">Completes No. {best.comboId}</div>
                  </div>
                </div>
                {sugg.length ? (
                  <>
                    <p class="muted" style={{ marginTop: '10px' }}>
                      From your wardrobe:
                    </p>
                    <div class="thumbs">
                      {sugg.map((m) => (
                        <Thumb
                          key={m.piece.id}
                          blob={m.piece.thumb}
                          alt={`${GARMENT_LABEL[m.piece.type]}${m.piece.name ? `, ${m.piece.name}` : ''}, ${fmtDE(m.deltaE)}`}
                          onClick={() => nav.push({ name: 'piece', pieceId: m.piece.id })}
                        />
                      ))}
                    </div>
                  </>
                ) : (
                  <p class="muted" style={{ marginTop: '10px' }}>
                    {pieces.length ? 'Nothing in your wardrobe in this colour yet.' : 'Add clothes to your wardrobe to see pieces in this colour.'}
                  </p>
                )}
              </div>
            );
          })}

          <h2>Runners-up</h2>
          <div class="grid2">
            {result.top.slice(1).map((r) => (
              <div key={r.comboId}>
                <Plate comboId={r.comboId} size="small" onClick={() => nav.push({ name: 'combo', comboId: r.comboId })} />
                <div class="muted" style={{ marginTop: '4px' }}>
                  {r.score} · {r.word}
                  {r.missing.length ? ` · ${r.missing.length} missing` : ''}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <hr class="rule" />
      <div class="stack">
        <button class="btn wide" disabled={!tagged.length || saving} onClick={addPieces}>
          {saving ? 'Saving…' : tagged.length ? `Add ${tagged.length} tagged piece${tagged.length === 1 ? '' : 's'} to wardrobe` : 'Add pieces to wardrobe'}
        </button>
        {!tagged.length && <p class="hint">Go back and tag pins with a garment type to save them.</p>}
        <button class="btn quiet wide" onClick={() => nav.reset()}>
          Retake
        </button>
      </div>
      <p class="hint" style={{ marginTop: '16px' }}>
        Phone cameras only approximate colour, so treat this as a guide.
      </p>
    </main>
  );
}

function NeutralOnly({ outfitTypes }: { outfitTypes: GarmentType[] }) {
  const { pieces, settings, nav } = useApp();
  const sugg = bestTwoColourCombos(pieces, settings.strictness, outfitTypes);
  return (
    <div style={{ marginTop: '16px' }}>
      <h2 style={{ marginTop: 0 }}>All neutrals: add one colour</h2>
      <p class="muted">Neutral outfits have no Wada combination to score. Add one coloured piece and scan again.</p>
      {sugg.length > 0 && (
        <>
          <p class="muted">Two-colour combinations your wardrobe covers best:</p>
          <div class="grid2">
            {sugg.map((c) => (
              <div key={c.comboId}>
                <Plate comboId={c.comboId} size="small" onClick={() => nav.push({ name: 'combo', comboId: c.comboId })} />
                <div class="muted" style={{ marginTop: '4px' }}>
                  {Math.round(c.share * comboById(c.comboId).colourIds.length)} of 2 in your wardrobe
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
