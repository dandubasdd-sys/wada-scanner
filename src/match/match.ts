import type { Lab } from '../colour/convert';
import { matchDistance } from '../colour/deltaE';
import { COLOURS, COMBOS, COMBOS_BY_COLOUR, comboById, type Combo } from '../data';
import { TYPE_LIMIT, type GarmentType, type Piece, type Strictness } from '../store/types';

/** Starting values from the brief (dE00 with kL = 2); tune after the field test. */
export const THRESHOLDS: Record<Strictness, { tMatch: number; tOff: number }> = {
  relaxed: { tMatch: 10, tOff: 20 },
  standard: { tMatch: 7, tOff: 15 },
  strict: { tMatch: 5, tOff: 10 },
};

export function fitOf(dE: number, s: Strictness): number {
  const { tMatch, tOff } = THRESHOLDS[s];
  return Math.min(1, Math.max(0, (tOff - dE) / (tOff - tMatch)));
}

export type ScoreWord = 'Harmonious' | 'Close' | 'Off';
export function wordFor(score: number): ScoreWord {
  return score >= 80 ? 'Harmonious' : score >= 50 ? 'Close' : 'Off';
}

export interface OutfitPin {
  id: number; // pin number shown to the user
  lab: Lab;
  neutral: boolean;
  type?: GarmentType;
}

export interface Pair {
  colourId: number;
  pinId?: number;
  deltaE?: number;
  fit: number;
}

export interface ComboResult {
  comboId: number;
  score: number; // 0..100, rounded
  rawScore: number;
  word: ScoreWord;
  pairs: Pair[];
  missing: number[]; // colour ids
  extras: number[]; // pin ids
  meanDeltaE: number;
}

export interface OutfitResult {
  neutralOnly: boolean;
  top: ComboResult[];
}

/** Distance from every pin to all 159 colours, computed once per scan. */
export function distanceMatrix(pins: OutfitPin[]): number[][] {
  return pins.map((p) => COLOURS.map((c) => matchDistance(p.lab, c.lab)));
}

/**
 * Best one-to-one assignment of pins to the combination's colours, by brute force
 * (at most a few hundred assignments). Maximises S = 100 * sum(f) / (k + e).
 */
export function scoreCombo(pins: OutfitPin[], combo: Combo, dE: number[][], s: Strictness): ComboResult {
  const k = combo.colourIds.length;
  const n = pins.length;
  const fit = pins.map((_, p) => combo.colourIds.map((c) => fitOf(dE[p][c], s)));
  const assign = new Array<number>(k).fill(-1);
  const used = new Array<boolean>(n).fill(false);
  let best = { S: -1, dEsum: Infinity, assign: assign.slice() };

  const evaluate = () => {
    let sumF = 0, dEsum = 0;
    const matched = new Array<boolean>(n).fill(false);
    for (let i = 0; i < k; i++) {
      const p = assign[i];
      if (p < 0) continue;
      const f = fit[p][i];
      if (f <= 0) continue;
      sumF += f;
      dEsum += dE[p][combo.colourIds[i]];
      matched[p] = true;
    }
    let e = 0;
    for (let p = 0; p < n; p++) if (!pins[p].neutral && !matched[p]) e++;
    const S = (100 * sumF) / (k + e);
    if (S > best.S + 1e-9 || (Math.abs(S - best.S) <= 1e-9 && dEsum < best.dEsum)) {
      best = { S, dEsum, assign: assign.slice() };
    }
  };

  const recurse = (i: number) => {
    if (i === k) return evaluate();
    assign[i] = -1;
    recurse(i + 1);
    for (let p = 0; p < n; p++) {
      if (used[p] || fit[p][i] <= 0) continue; // a zero-fit pin is the same as no pin
      used[p] = true;
      assign[i] = p;
      recurse(i + 1);
      used[p] = false;
      assign[i] = -1;
    }
  };
  recurse(0);

  const pairs: Pair[] = combo.colourIds.map((colourId, i) => {
    const p = best.assign[i];
    if (p < 0 || fit[p][i] <= 0) return { colourId, fit: 0 };
    return { colourId, pinId: pins[p].id, deltaE: dE[p][colourId], fit: fit[p][i] };
  });
  const matchedPins = new Set(pairs.filter((x) => x.pinId !== undefined).map((x) => x.pinId));
  const assigned = pairs.filter((x) => x.deltaE !== undefined);
  const score = Math.round(best.S);
  return {
    comboId: combo.id,
    score,
    rawScore: best.S,
    word: wordFor(score),
    pairs,
    missing: pairs.filter((x) => x.pinId === undefined).map((x) => x.colourId),
    extras: pins.filter((p) => !p.neutral && !matchedPins.has(p.id)).map((p) => p.id),
    meanDeltaE: assigned.length ? assigned.reduce((t, x) => t + (x.deltaE ?? 0), 0) / assigned.length : Infinity,
  };
}

export function compareResults(a: ComboResult, b: ComboResult): number {
  return (
    b.rawScore - a.rawScore ||
    a.meanDeltaE - b.meanDeltaE ||
    a.missing.length - b.missing.length ||
    a.comboId - b.comboId
  );
}

/** Scores all 348 combinations and returns the best plus 2 runners-up. */
export function rankOutfit(pins: OutfitPin[], s: Strictness, count = 3): OutfitResult {
  if (!pins.some((p) => !p.neutral)) return { neutralOnly: true, top: [] };
  const dE = distanceMatrix(pins);
  const all = COMBOS.map((c) => scoreCombo(pins, c, dE, s));
  all.sort(compareResults);
  return { neutralOnly: false, top: all.slice(0, count) };
}

export interface NearestColour {
  colourId: number;
  deltaE: number;
}
export function nearestColours(lab: Lab, count = 3): NearestColour[] {
  return COLOURS.map((c) => ({ colourId: c.id, deltaE: matchDistance(lab, c.lab) }))
    .sort((a, b) => a.deltaE - b.deltaE)
    .slice(0, count);
}

// ---------- Wardrobe suggestions ----------

export interface PieceMatch {
  piece: Piece;
  colourIndex: number;
  deltaE: number;
  fit: number;
}

function typeFull(type: GarmentType, outfitTypes: GarmentType[]): boolean {
  return outfitTypes.filter((t) => t === type).length >= TYPE_LIMIT[type];
}

/** Pieces with a colour whose fit to the Wada colour is at least 0.5, best first. */
export function piecesForColour(
  colourId: number,
  pieces: Piece[],
  s: Strictness,
  outfitTypes: GarmentType[] = [],
  excludeIds: string[] = [],
): PieceMatch[] {
  const target = COLOURS[colourId].lab;
  const out: PieceMatch[] = [];
  for (const piece of pieces) {
    if (excludeIds.includes(piece.id) || typeFull(piece.type, outfitTypes)) continue;
    let bestM: PieceMatch | null = null;
    piece.colours.forEach((c, i) => {
      const d = matchDistance(c.lab, target);
      const f = fitOf(d, s);
      if (f >= 0.5 && (!bestM || d < bestM.deltaE)) bestM = { piece, colourIndex: i, deltaE: d, fit: f };
    });
    if (bestM) out.push(bestM);
  }
  return out.sort((a, b) => b.fit - a.fit || a.deltaE - b.deltaE);
}

export interface Coverage {
  comboId: number;
  share: number; // 0..1 of the colours considered
  fills: { colourId: number; match?: PieceMatch }[];
  meanDeltaE: number;
}

/** Greedy fill of the given colours from the wardrobe, with distinct pieces and the garment rules. */
function cover(colourIds: number[], pieces: Piece[], s: Strictness, startTypes: GarmentType[], excludeIds: string[]) {
  const types = [...startTypes];
  const usedIds = [...excludeIds];
  const fills = colourIds.map((colourId) => {
    const m = piecesForColour(colourId, pieces, s, types, usedIds)[0];
    if (m) {
      types.push(m.piece.type);
      usedIds.push(m.piece.id);
    }
    return { colourId, match: m };
  });
  const got = fills.filter((f) => f.match);
  return {
    fills,
    share: colourIds.length ? got.length / colourIds.length : 0,
    meanDeltaE: got.length ? got.reduce((t, f) => t + (f.match?.deltaE ?? 0), 0) / got.length : Infinity,
  };
}

/** Single piece (F14): combinations with this colour, ranked by how many of their other colours the wardrobe covers. */
export function pairingsForColour(
  colourId: number,
  pieces: Piece[],
  s: Strictness,
  opts: { pieceType?: GarmentType; excludeIds?: string[] } = {},
): Coverage[] {
  const res = COMBOS_BY_COLOUR[colourId].map((comboId) => {
    const others = comboById(comboId).colourIds.filter((c) => c !== colourId);
    const c = cover(others, pieces, s, opts.pieceType ? [opts.pieceType] : [], opts.excludeIds ?? []);
    return { comboId, ...c };
  });
  return res.sort((a, b) => b.share - a.share || a.meanDeltaE - b.meanDeltaE || a.comboId - b.comboId);
}

/** Neutrals-only outfits: the 3 two-colour combinations the wardrobe covers best. */
export function bestTwoColourCombos(pieces: Piece[], s: Strictness, outfitTypes: GarmentType[], count = 3): Coverage[] {
  if (!pieces.length) return [];
  return COMBOS.filter((c) => c.colourIds.length === 2)
    .map((c) => ({ comboId: c.id, ...cover(c.colourIds, pieces, s, outfitTypes, []) }))
    .filter((c) => c.share > 0)
    .sort((a, b) => b.share - a.share || a.meanDeltaE - b.meanDeltaE || a.comboId - b.comboId)
    .slice(0, count);
}
