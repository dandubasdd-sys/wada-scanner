import { useEffect, useMemo, useState } from 'preact/hooks';
import { COLOURS } from '../data';
import { piecesForColour, type ComboResult } from '../match/match';
import { generateOutfitsLater, scoreOutfit, sortByType, type OutfitIdea, type OutfitIdeas, type PinOwner } from '../match/outfits';
import { useApp } from '../state';
import { GARMENT_LABEL, GARMENT_PLURAL, GARMENT_TYPES, TYPE_LIMIT, type GarmentType, type Piece } from '../store/types';
import { fmtDE, Plate, Topbar, useObjectUrl, type PlateMeta } from '../ui/kit';

type Selection = Record<GarmentType, string[]>;
const EMPTY: Selection = { top: [], bottom: [], outerwear: [], shoes: [], accessory: [] };

function selectionOf(ids: string[] | undefined, pieces: Piece[]): Selection {
  const sel: Selection = { top: [], bottom: [], outerwear: [], shoes: [], accessory: [] };
  for (const id of ids ?? []) {
    const p = pieces.find((x) => x.id === id);
    if (p && sel[p.type].length < TYPE_LIMIT[p.type]) sel[p.type].push(p.id);
  }
  return sel;
}

/** Plate captions: which piece covers each colour of the combination. */
function plateMeta(best: ComboResult, owner: Map<number, PinOwner>, pieces: Piece[]): PlateMeta[] {
  return best.pairs.map((x) => {
    if (x.pinId === undefined) return { text: 'Missing', missing: true };
    const p = pieces.find((q) => q.id === owner.get(x.pinId!)?.pieceId);
    return { text: `${p ? (p.name ?? GARMENT_LABEL[p.type]) : 'Piece'} · ${fmtDE(x.deltaE)}` };
  });
}

function PieceThumb({ piece, selected, onClick, size = 72 }: { piece: Piece; selected?: boolean; onClick?: () => void; size?: number }) {
  const url = useObjectUrl(piece.thumb);
  const label = `${GARMENT_LABEL[piece.type]}${piece.name ? `, ${piece.name}` : ''}`;
  return (
    <button class={`pick ${selected ? 'on' : ''}`} style={{ width: `${size}px` }} onClick={onClick} aria-pressed={selected} aria-label={label}>
      {url ? <img src={url} alt="" style={{ width: `${size}px`, height: `${size}px` }} /> : <span class="thumb" style={{ width: `${size}px`, height: `${size}px` }} />}
      <span class="dots">
        {piece.colours.map((c, i) => (
          <span key={i} class="dot" style={{ background: c.hex }} />
        ))}
      </span>
    </button>
  );
}

export function OutfitsScreen({ tab: initialTab, preset }: { tab?: 'ideas' | 'build'; preset?: string[] }) {
  const app = useApp();
  const { pieces, settings, nav } = app;
  const [tab, setTab] = useState<'ideas' | 'build'>(initialTab ?? (preset ? 'build' : 'ideas'));
  const [ideas, setIdeas] = useState<OutfitIdeas | null>(null);
  const [sel, setSel] = useState<Selection>(() => (preset ? selectionOf(preset, pieces) : EMPTY));

  useEffect(() => {
    let live = true;
    setIdeas(null);
    generateOutfitsLater(pieces, settings.strictness).then((r) => live && setIdeas(r));
    return () => {
      live = false;
    };
  }, [pieces, settings.strictness]);

  const tryIdea = (o: OutfitIdea) => {
    setSel(selectionOf(o.pieces.map((p) => p.id), pieces));
    setTab('build');
    scrollTo(0, 0);
  };

  const enough = pieces.length >= 2;

  return (
    <main class="screen">
      <Topbar title="Outfits" />
      <div class="seg" role="group" aria-label="Outfits">
        <button aria-pressed={tab === 'ideas'} onClick={() => setTab('ideas')}>
          Ideas
        </button>
        <button aria-pressed={tab === 'build'} onClick={() => setTab('build')}>
          Build
        </button>
      </div>

      {!enough ? (
        <div class="card" style={{ marginTop: '16px' }}>
          <p>Add at least two pieces to your wardrobe to mix and match.</p>
          <button class="btn primary" onClick={() => nav.replace({ name: 'wardrobe' })}>
            Go to wardrobe
          </button>
        </div>
      ) : tab === 'ideas' ? (
        <Ideas ideas={ideas} onTry={tryIdea} />
      ) : (
        <Builder sel={sel} setSel={setSel} />
      )}
    </main>
  );
}

function Ideas({ ideas, onTry }: { ideas: OutfitIdeas | null; onTry: (o: OutfitIdea) => void }) {
  const { nav } = useApp();
  if (!ideas) return <p class="muted" style={{ marginTop: '16px' }}>Finding outfits in your wardrobe…</p>;
  return (
    <>
      <p class="hint" style={{ marginTop: '12px' }}>
        Outfits from your own clothes that form one of Wada's combinations, best first. Tap one to adjust it.
      </p>
      {!ideas.complete.length && (
        <div class="card">
          <p>No complete combinations yet.</p>
          <p class="muted">Add more pieces, especially neutral tops and bottoms, or try Relaxed strictness in Settings.</p>
        </div>
      )}
      {ideas.complete.map((o) => (
        <IdeaCard key={o.key} idea={o} onTry={() => onTry(o)} />
      ))}
      {ideas.oneAway.length > 0 && (
        <>
          <h2>One piece away</h2>
          <p class="muted">Add something in the missing colour to complete these.</p>
          {ideas.oneAway.map((o) => {
            const missing = o.best.missing[0];
            const free = (['shoes', 'accessory', 'outerwear', 'top', 'bottom'] as GarmentType[]).filter(
              (t) => o.pieces.filter((p) => p.type === t).length < TYPE_LIMIT[t],
            );
            return (
              <IdeaCard key={o.key} idea={o} onTry={() => onTry(o)}>
                <button class="linkrow" onClick={() => nav.push({ name: 'colour', colourId: missing })}>
                  <span class="swatch block" style={{ background: COLOURS[missing].hex, width: '36px', height: '36px' }} aria-hidden="true" />
                  <span>
                    Add <strong>{COLOURS[missing].name}</strong>
                    {free.length ? <span class="muted"> · {free.slice(0, 2).map((t) => GARMENT_LABEL[t].toLowerCase()).join(' or ')}</span> : null}
                  </span>
                </button>
              </IdeaCard>
            );
          })}
        </>
      )}
    </>
  );
}

function IdeaCard({ idea, onTry, children }: { idea: OutfitIdea; onTry: () => void; children?: preact.ComponentChildren }) {
  const { nav } = useApp();
  const { owner } = useMemo(() => {
    const ids: Map<number, PinOwner> = new Map();
    let n = 0;
    for (const p of idea.pieces) p.colours.forEach((_, i) => ids.set(++n, { pieceId: p.id, colourIndex: i }));
    return { owner: ids };
  }, [idea]);
  return (
    <div class="card outfit">
      <div class="row between">
        <div class="picks">
          {idea.pieces.map((p) => (
            <PieceThumb key={p.id} piece={p} size={60} onClick={onTry} />
          ))}
        </div>
        <div class="mini-score">
          <span class="num">{idea.best.score}</span>
          <span class="word">{idea.best.word}</span>
        </div>
      </div>
      <div style={{ marginTop: '10px' }}>
        <Plate comboId={idea.best.comboId} meta={plateMeta(idea.best, owner, idea.pieces)} onClick={() => nav.push({ name: 'combo', comboId: idea.best.comboId })} />
      </div>
      {children}
      <button class="btn quiet" style={{ marginTop: '6px' }} onClick={onTry}>
        Adjust this outfit
      </button>
    </div>
  );
}

function Builder({ sel, setSel }: { sel: Selection; setSel: (s: Selection) => void }) {
  const { pieces, settings, nav } = useApp();
  const chosen = useMemo(() => sortByType(GARMENT_TYPES.flatMap((t) => sel[t].map((id) => pieces.find((p) => p.id === id)!).filter(Boolean))), [sel, pieces]);
  const scored = useMemo(() => (chosen.length ? scoreOutfit(chosen, settings.strictness) : null), [chosen, settings.strictness]);
  const best = scored?.result.top[0];

  const toggle = (p: Piece) => {
    const cur = sel[p.type];
    let next: string[];
    if (cur.includes(p.id)) next = cur.filter((x) => x !== p.id);
    else if (cur.length < TYPE_LIMIT[p.type]) next = [...cur, p.id];
    else next = [...cur.slice(1), p.id];
    setSel({ ...sel, [p.type]: next });
  };

  const missingSugg = best
    ? best.missing.map((cid) => ({ cid, matches: piecesForColour(cid, pieces, settings.strictness, [], chosen.map((p) => p.id)).slice(0, 6) }))
    : [];

  return (
    <>
      <section class="card" style={{ marginTop: '16px' }} aria-live="polite">
        {!chosen.length ? (
          <p class="muted">Pick pieces below; the score updates as you go.</p>
        ) : scored!.result.neutralOnly ? (
          <>
            <h3>All neutrals</h3>
            <p class="muted">Add one coloured piece to make a Wada combination.</p>
          </>
        ) : (
          <>
            <div class="score" style={{ margin: '0 0 10px' }}>
              <span class="num" style={{ fontSize: '56px' }}>{best!.score}</span>
              <span class="word">{best!.word}</span>
            </div>
            <Plate comboId={best!.comboId} meta={plateMeta(best!, scored!.owner, chosen)} onClick={() => nav.push({ name: 'combo', comboId: best!.comboId })} />
            {best!.extras.length > 0 && <p class="hint">{best!.extras.length === 1 ? 'One colour' : `${best!.extras.length} colours`} in this outfit sit outside the combination, which lowers the score.</p>}
            {missingSugg.map(({ cid, matches }) => (
              <div key={cid} style={{ marginTop: '10px' }}>
                <div class="row">
                  <span class="dot" style={{ background: COLOURS[cid].hex, width: '22px', height: '22px' }} aria-hidden="true" />
                  <span>
                    Missing <strong>{COLOURS[cid].name}</strong>
                  </span>
                </div>
                {matches.length ? (
                  <div class="picks" style={{ marginTop: '6px' }}>
                    {matches.map((m) => (
                      <PieceThumb key={m.piece.id} piece={m.piece} size={56} onClick={() => toggle(m.piece)} />
                    ))}
                  </div>
                ) : (
                  <p class="muted">Nothing in your wardrobe in this colour.</p>
                )}
              </div>
            ))}
            {scored!.result.top.length > 1 && (
              <p class="muted" style={{ marginTop: '10px' }}>
                Also close: {scored!.result.top.slice(1).map((r) => `No. ${r.comboId} (${r.score})`).join(', ')}
              </p>
            )}
          </>
        )}
      </section>

      {GARMENT_TYPES.map((t) => {
        const list = pieces.filter((p) => p.type === t);
        if (!list.length) return null;
        return (
          <section key={t} class="slot">
            <div class="row between">
              <h3>
                {GARMENT_PLURAL[t]}
                {t === 'accessory' ? <span class="muted"> · up to 2</span> : null}
              </h3>
              {sel[t].length > 0 && (
                <button class="btn quiet" onClick={() => setSel({ ...sel, [t]: [] })}>
                  None
                </button>
              )}
            </div>
            <div class="picks">
              {list.map((p) => (
                <PieceThumb key={p.id} piece={p} selected={sel[t].includes(p.id)} onClick={() => toggle(p)} />
              ))}
            </div>
          </section>
        );
      })}
      {chosen.length > 0 && (
        <button class="btn quiet wide" style={{ marginTop: '16px' }} onClick={() => setSel(EMPTY)}>
          Clear outfit
        </button>
      )}
    </>
  );
}
