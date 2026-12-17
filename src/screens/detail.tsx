import { useMemo, useState } from 'preact/hooks';
import { hexToRgb, labToHex, type Lab } from '../colour/convert';
import { matchDistance } from '../colour/deltaE';
import { COLOURS, COMBOS_BY_COLOUR, comboById } from '../data';
import type { LoadedImage } from '../image';
import { nearestColours, pairingsForColour, piecesForColour } from '../match/match';
import { useApp } from '../state';
import { GARMENT_LABEL } from '../store/types';
import { fmtDE, Plate, Thumb, Topbar } from '../ui/kit';

const fmtLab = (l: Lab) => l.map((v) => v.toFixed(1)).join(', ');

export function ColourScreen({ colourId, measured, image }: { colourId: number; measured?: Lab; image?: LoadedImage }) {
  const { pieces, settings, nav } = useApp();
  const [id, setId] = useState(colourId);
  const c = COLOURS[id];
  const near = useMemo(() => (measured ? nearestColours(measured, 3) : []), [measured]);
  const pairings = useMemo(() => pairingsForColour(id, pieces, settings.strictness).filter((p) => p.share > 0).slice(0, 3), [id, pieces, settings.strictness]);
  const owned = useMemo(() => piecesForColour(id, pieces, settings.strictness), [id, pieces, settings.strictness]);
  const all = COMBOS_BY_COLOUR[id];

  return (
    <main class="screen">
      <Topbar title={c.name} />
      <div class="bigswatch">
        <figure>
          <div class="swatch" style={{ background: c.hex }} role="img" aria-label={`${c.name} swatch`} />
          <figcaption>Wada colour</figcaption>
        </figure>
        {measured && (
          <figure>
            <div class="swatch" style={{ background: labToHex(measured) }} role="img" aria-label="Your measured colour" />
            <figcaption>Yours · {fmtDE(matchDistance(measured, c.lab))}</figcaption>
          </figure>
        )}
      </div>
      <dl class="kv">
        <dt>Hex</dt>
        <dd>{c.hex.toUpperCase()}</dd>
        <dt>RGB</dt>
        <dd>{hexToRgb(c.hex).join(', ')}</dd>
        <dt>Lab</dt>
        <dd>{fmtLab(c.lab)}</dd>
        {measured && (
          <>
            <dt>Yours (Lab)</dt>
            <dd>{fmtLab(measured)}</dd>
          </>
        )}
      </dl>

      {near.length > 1 && (
        <>
          <h2>Closest Wada colours</h2>
          <div class="chips">
            {near.map((n) => (
              <button key={n.colourId} class="chip colour" aria-pressed={n.colourId === id} onClick={() => setId(n.colourId)}>
                <span class="dot" style={{ background: COLOURS[n.colourId].hex }} aria-hidden="true" />
                {COLOURS[n.colourId].name} · {n.deltaE.toFixed(1)}
              </button>
            ))}
          </div>
        </>
      )}

      {measured && image && (
        <button class="btn wide" style={{ marginTop: '16px' }} onClick={() => nav.push({ name: 'piece', image, preset: { lab: measured } })}>
          Add this piece to wardrobe
        </button>
      )}

      <h2>Best with your wardrobe</h2>
      {pairings.length ? (
        pairings.map((p) => (
          <div key={p.comboId} class="card" style={{ marginBottom: '12px' }}>
            <Plate comboId={p.comboId} size="small" onClick={() => nav.push({ name: 'combo', comboId: p.comboId })} />
            <p class="muted" style={{ margin: '8px 0 4px' }}>
              You own {Math.round(p.share * p.fills.length)} of the {p.fills.length} other colour{p.fills.length === 1 ? '' : 's'}
            </p>
            <div class="thumbs">
              {p.fills.map((f) =>
                f.match ? (
                  <Thumb
                    key={f.colourId}
                    blob={f.match.piece.thumb}
                    alt={`${GARMENT_LABEL[f.match.piece.type]} for ${COLOURS[f.colourId].name}`}
                    onClick={() => nav.push({ name: 'piece', pieceId: f.match!.piece.id })}
                  />
                ) : (
                  <span key={f.colourId} class="thumb swatch" style={{ background: COLOURS[f.colourId].hex }} title={`Missing: ${COLOURS[f.colourId].name}`} />
                ),
              )}
            </div>
          </div>
        ))
      ) : (
        <p class="muted">{pieces.length ? 'Nothing in your wardrobe pairs with this colour yet.' : 'Add clothes to your wardrobe to see pairings from what you own.'}</p>
      )}

      {owned.length > 0 && (
        <>
          <h2>Your pieces in this colour</h2>
          <div class="thumbs">
            {owned.map((m) => (
              <Thumb key={m.piece.id} blob={m.piece.thumb} alt={GARMENT_LABEL[m.piece.type]} onClick={() => nav.push({ name: 'piece', pieceId: m.piece.id })} />
            ))}
          </div>
        </>
      )}

      <h2>All {all.length} combinations with {c.name}</h2>
      <div class="grid2">
        {all.map((cid) => (
          <Plate key={cid} comboId={cid} size="small" onClick={() => nav.push({ name: 'combo', comboId: cid })} />
        ))}
      </div>
    </main>
  );
}

export function ComboScreen({ comboId }: { comboId: number }) {
  const { pieces, settings, nav } = useApp();
  const combo = comboById(comboId);
  return (
    <main class="screen">
      <Topbar title={`No. ${comboId}`} />
      <Plate comboId={comboId} size="large" title={`${combo.colourIds.length} colours`} />
      {combo.colourIds.map((id) => {
        const owned = piecesForColour(id, pieces, settings.strictness).slice(0, 8);
        return (
          <section key={id} style={{ marginTop: '20px' }}>
            <button class="linkrow" onClick={() => nav.push({ name: 'colour', colourId: id })}>
              <span class="swatch block" style={{ background: COLOURS[id].hex, width: '40px', height: '40px' }} aria-hidden="true" />
              <span style={{ fontFamily: 'var(--display)', fontSize: '20px', flex: 1 }}>{COLOURS[id].name}</span>
              <span class="muted">{COLOURS[id].hex.toUpperCase()} ›</span>
            </button>
            {owned.length ? (
              <div class="thumbs" style={{ marginTop: '8px' }}>
                {owned.map((m) => (
                  <Thumb
                    key={m.piece.id}
                    blob={m.piece.thumb}
                    alt={`${GARMENT_LABEL[m.piece.type]}, ${fmtDE(m.deltaE)}`}
                    onClick={() => nav.push({ name: 'piece', pieceId: m.piece.id })}
                  />
                ))}
              </div>
            ) : (
              <p class="muted" style={{ marginTop: '6px' }}>
                None in your wardrobe.
              </p>
            )}
          </section>
        );
      })}
    </main>
  );
}
