// Mix and match: outfits from the wardrobe that form Wada combinations.

import { COLOURS, COMBOS, comboById, type Combo } from '../data';
import { TYPE_LIMIT, GARMENT_TYPES, type GarmentType, type Piece, type Strictness } from '../store/types';
import { matchDistance } from '../colour/deltaE';
import { distanceMatrix, fitOf, piecesForColour, rankOutfit, scoreCombo, type ComboResult, type OutfitPin, type OutfitResult } from './match';

export interface PinOwner {
  pieceId: string;
  colourIndex: number;
}

/** Every colour of every piece becomes a pin; a piece's neutral flag is the one stored with it. */
export function outfitPins(pieces: Piece[]): { pins: OutfitPin[]; owner: Map<number, PinOwner> } {
  const pins: OutfitPin[] = [];
  const owner = new Map<number, PinOwner>();
  for (const p of pieces)
    p.colours.forEach((c, i) => {
      const id = pins.length + 1;
      pins.push({ id, lab: c.lab, neutral: c.neutral, type: p.type });
      owner.set(id, { pieceId: p.id, colourIndex: i });
    });
  return { pins, owner };
}

export function scoreOutfit(pieces: Piece[], s: Strictness): { result: OutfitResult; owner: Map<number, PinOwner> } {
  const { pins, owner } = outfitPins(pieces);
  return { result: rankOutfit(pins, s), owner };
}

/** Garment rules: one of each type, two accessories. */
export function fitsRules(pieces: Piece[]): boolean {
  return GARMENT_TYPES.every((t) => pieces.filter((p) => p.type === t).length <= TYPE_LIMIT[t]);
}

export function sortByType(pieces: Piece[]): Piece[] {
  const order = (t: GarmentType) => GARMENT_TYPES.indexOf(t);
  return [...pieces].sort((a, b) => order(a.type) - order(b.type));
}

export interface OutfitIdea {
  key: string;
  pieces: Piece[];
  best: ComboResult;
}

export interface OutfitIdeas {
  complete: OutfitIdea[]; // every colour of the combination is covered
  oneAway: OutfitIdea[]; // one colour short: a piece to look for
}

const CANDIDATES = 5; // best pieces considered per combination colour
const keyOf = (ps: Piece[]) => ps.map((p) => p.id).sort().join('|');
const allNeutral = (p: Piece) => p.colours.every((c) => c.neutral);

interface Seed {
  pieces: Piece[];
  missing: number;
}

/** For one combination: the best way to cover its colours with distinct-enough pieces, allowing 0 or 1 gaps. */
function seedsFor(combo: Combo, wardrobe: Piece[], s: Strictness): Seed[] {
  const k = combo.colourIds.length;
  const cands = combo.colourIds.map((cid) => {
    const target = COLOURS[cid].lab;
    return wardrobe
      .map((p) => ({ p, f: Math.max(...p.colours.map((c) => fitOf(matchDistance(c.lab, target), s))) }))
      .filter((x) => x.f >= 0.5)
      .sort((a, b) => b.f - a.f)
      .slice(0, CANDIDATES);
  });
  const best: (Seed & { fit: number })[] = [];
  const chosen: Piece[] = [];
  const recurse = (i: number, fit: number, missing: number) => {
    if (missing > (k >= 3 ? 1 : 0)) return;
    if (i === k) {
      const pieces = [...new Set(chosen)];
      const slot = best[missing];
      if (!slot || fit > slot.fit) best[missing] = { pieces, missing, fit };
      return;
    }
    for (const { p, f } of cands[i]) {
      // A multi-colour piece may cover two colours; otherwise the garment rules apply.
      const already = chosen.includes(p);
      if (!already && new Set(chosen.filter((x) => x.type === p.type)).size >= TYPE_LIMIT[p.type]) continue;
      if (already && p.colours.length < 2) continue;
      chosen.push(p);
      recurse(i + 1, fit + f, missing);
      chosen.pop();
    }
    recurse(i + 1, fit, missing + 1);
  };
  recurse(0, 0, 0);
  return best.filter(Boolean);
}

/**
 * Finds outfits from the wardrobe, combination first: for each of the 348 combinations, cover its
 * colours with pieces (garment rules respected), add a neutral top or bottom if the outfit lacks one,
 * then score the whole outfit against every combination.
 */
export function generateOutfits(wardrobe: Piece[], s: Strictness, opts: { limit?: number; perPair?: number } = {}): OutfitIdeas {
  const limit = opts.limit ?? 30, perPair = opts.perPair ?? 2;
  const hasType = (t: GarmentType) => wardrobe.some((p) => p.type === t);
  const neutralOf = (t: GarmentType) => wardrobe.filter((p) => p.type === t && allNeutral(p));
  const candidates = new Map<string, { pieces: Piece[]; seed: ComboResult }>();

  for (const combo of COMBOS) {
    for (const seed of seedsFor(combo, wardrobe, s)) {
      let pieces = seed.pieces;
      let ok = true;
      for (const t of ['top', 'bottom'] as GarmentType[]) {
        if (!hasType(t) || pieces.some((p) => p.type === t)) continue;
        const fill = neutralOf(t)[0];
        if (fill) pieces = [...pieces, fill];
        else ok = false;
      }
      if (!ok || !fitsRules(pieces)) continue;
      const key = keyOf(pieces);
      const { pins } = outfitPins(pieces);
      const r = scoreCombo(pins, combo, distanceMatrix(pins), s);
      const have = candidates.get(key);
      if (!have || r.rawScore > have.seed.rawScore) candidates.set(key, { pieces, seed: r });
    }
  }

  // Score the most promising outfits against all 348 combinations; the best may differ from the seed.
  const short = [...candidates.values()].sort((a, b) => b.seed.rawScore - a.seed.rawScore).slice(0, limit * 4);
  const scored: OutfitIdea[] = short.map(({ pieces }) => {
    const sorted = sortByType(pieces); // pin ids follow this order, which the screen relies on
    const { result } = scoreOutfit(sorted, s);
    return { key: keyOf(sorted), pieces: sorted, best: result.top[0] };
  });
  const usable = scored.filter((o) => o.best && o.best.score >= 50);
  const order = (a: OutfitIdea, b: OutfitIdea) =>
    b.best.rawScore - a.best.rawScore || a.best.meanDeltaE - b.best.meanDeltaE || a.pieces.length - b.pieces.length;

  const pairCount = new Map<string, number>();
  const diverse = (list: OutfitIdea[], n: number) => {
    const out: OutfitIdea[] = [];
    for (const o of list) {
      const pair = o.pieces.filter((p) => p.type === 'top' || p.type === 'bottom').map((p) => p.id).join('+');
      const c = pairCount.get(pair) ?? 0;
      if (c >= perPair) continue;
      pairCount.set(pair, c + 1);
      out.push(o);
      if (out.length >= n) break;
    }
    return out;
  };

  const complete = diverse(usable.filter((o) => !o.best.missing.length).sort(order), limit);
  const seenGap = new Set<string>();
  const oneAway = diverse(
    usable
      .filter((o) => o.best.missing.length === 1)
      // Only a real gap: nothing you own in that colour fits a free slot of this outfit.
      .filter(
        (o) =>
          !piecesForColour(o.best.missing[0], wardrobe, s, o.pieces.map((p) => p.type), o.pieces.map((p) => p.id)).length,
      )
      .sort(order)
      .filter((o) => {
        const g = `${o.best.comboId}:${o.best.missing[0]}`;
        if (seenGap.has(g)) return false;
        seenGap.add(g);
        return true;
      }),
    Math.ceil(limit / 2),
  );
  return { complete, oneAway };
}

/** Async wrapper that yields to the UI between chunks of work. */
export function generateOutfitsLater(wardrobe: Piece[], s: Strictness): Promise<OutfitIdeas> {
  return new Promise((resolve) => setTimeout(() => resolve(generateOutfits(wardrobe, s)), 30));
}

export const comboColours = (id: number) => comboById(id).colourIds;
