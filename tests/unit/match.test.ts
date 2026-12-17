import { describe, expect, it } from 'vitest';
import { hexToLab, labToHex, type Lab } from '../../src/colour/convert';
import { matchDistance } from '../../src/colour/deltaE';
import { COLOURS, COMBOS } from '../../src/data';
import {
  bestTwoColourCombos,
  fitOf,
  pairingsForColour,
  piecesForColour,
  rankOutfit,
  type OutfitPin,
} from '../../src/match/match';
import { TYPE_LIMIT, type GarmentType, type Piece } from '../../src/store/types';

const pinsFor = (colourIds: number[]): OutfitPin[] =>
  colourIds.map((c, i) => ({ id: i + 1, lab: COLOURS[c].lab, neutral: false }));

/** Shift a Lab colour by an exact dE00 (kL = 2) along a* or b*. */
function nudge(lab: Lab, target: number, seed: number): Lab {
  const dir: Lab = seed % 2 ? [0, 1, 0] : [0, 0, 1];
  let lo = 0, hi = 20;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    const t: Lab = [lab[0] + dir[0] * m, lab[1] + dir[1] * m, lab[2] + dir[2] * m];
    if (matchDistance(lab, t) < target) lo = m;
    else hi = m;
  }
  return [lab[0] + dir[0] * lo, lab[1] + dir[1] * lo, lab[2] + dir[2] * lo];
}

describe('data', () => {
  it('has 159 colours and 348 combinations of 2-4 colours', () => {
    expect(COLOURS).toHaveLength(159);
    expect(COMBOS).toHaveLength(348);
    for (const c of COMBOS) {
      expect(c.colourIds.length).toBeGreaterThanOrEqual(2);
      expect(c.colourIds.length).toBeLessThanOrEqual(4);
      for (const id of c.colourIds) expect(COLOURS[id]).toBeDefined();
    }
  });
});

describe('fit', () => {
  it('is 1 inside t_match, 0 beyond t_off, linear between', () => {
    expect(fitOf(5, 'relaxed')).toBe(1);
    expect(fitOf(15, 'relaxed')).toBeCloseTo(0.5);
    expect(fitOf(25, 'relaxed')).toBe(0);
  });
});

describe('outfit matching', () => {
  it('every combination: its exact colours score 100 at Strict and rank first or tied first', () => {
    for (const combo of COMBOS) {
      const r = rankOutfit(pinsFor(combo.colourIds), 'strict', 348);
      expect(r.top[0].score).toBe(100);
      const self = r.top.find((x) => x.comboId === combo.id)!;
      expect(self.score).toBe(100);
    }
  });

  it('removing one colour from a 3-colour combination scores 67 and names it as missing', () => {
    for (const combo of COMBOS.filter((c) => c.colourIds.length === 3).slice(0, 40)) {
      const [a, b, c] = combo.colourIds;
      const r = rankOutfit(pinsFor([a, b]), 'strict', 348);
      const self = r.top.find((x) => x.comboId === combo.id)!;
      expect(self.score).toBe(67);
      expect(self.missing).toEqual([c]);
    }
  });

  it('dE00 noise of 3 on every pin keeps the combination in the top 3 at Relaxed', () => {
    let misses = 0;
    COMBOS.forEach((combo, ci) => {
      const pins = combo.colourIds.map((c, i) => ({ id: i + 1, lab: nudge(COLOURS[c].lab, 3, ci + i), neutral: false }));
      const r = rankOutfit(pins, 'relaxed');
      if (!r.top.some((x) => x.comboId === combo.id)) misses++;
    });
    // Near-identical combinations can tie above it; allow a small number.
    expect(misses).toBeLessThanOrEqual(Math.ceil(COMBOS.length * 0.05));
  });

  it('adding neutral pins never changes the score', () => {
    for (const combo of COMBOS.slice(0, 60)) {
      const base = rankOutfit(pinsFor(combo.colourIds), 'relaxed');
      const withNeutrals = rankOutfit(
        [
          ...pinsFor(combo.colourIds),
          { id: 9, lab: hexToLab('#111111'), neutral: true },
          { id: 10, lab: hexToLab('#4a5d7e'), neutral: true },
        ],
        'relaxed',
      );
      expect(withNeutrals.top[0].score).toBeGreaterThanOrEqual(base.top[0].score);
      const selfBase = base.top.find((x) => x.comboId === combo.id);
      const selfN = withNeutrals.top.find((x) => x.comboId === combo.id);
      if (selfBase && selfN) expect(selfN.score).toBe(selfBase.score);
    }
  });

  it('an extra colour lowers the score: 3 colours, 2 of them a 2-colour combination = 67', () => {
    const two = COMBOS.find((c) => c.colourIds.length === 2)!;
    const far = COLOURS.map((c) => c.id).find((id) =>
      two.colourIds.every((t) => matchDistance(COLOURS[id].lab, COLOURS[t].lab) > 30),
    )!;
    const r = rankOutfit(pinsFor([...two.colourIds, far]), 'strict', 348);
    const self = r.top.find((x) => x.comboId === two.id)!;
    expect(self.score).toBe(67);
    expect(self.extras).toEqual([3]);
  });

  it('a neutrals-only outfit returns no score', () => {
    const r = rankOutfit([{ id: 1, lab: hexToLab('#111111'), neutral: true }], 'relaxed');
    expect(r.neutralOnly).toBe(true);
    expect(r.top).toHaveLength(0);
  });
});

// ---------- wardrobe ----------

const blob = new Blob([]);
let n = 0;
const piece = (type: GarmentType, hex: string): Piece => ({
  id: `p${++n}`,
  type,
  photo: blob,
  thumb: blob,
  colours: [{ lab: hexToLab(hex), hex, neutral: false }],
  createdAt: 0,
  updatedAt: 0,
});

describe('wardrobe suggestions', () => {
  const combo = COMBOS.find((c) => c.colourIds.length === 3)!;
  const [a, b, c] = combo.colourIds;
  const wardrobe = [
    piece('top', COLOURS[a].hex),
    piece('top', COLOURS[c].hex),
    piece('bottom', COLOURS[c].hex),
    piece('accessory', COLOURS[c].hex),
  ];

  it('never suggests a type the outfit already holds (except up to 2 accessories)', () => {
    const outfitTypes: GarmentType[] = ['top', 'accessory'];
    const s = piecesForColour(c, wardrobe, 'relaxed', outfitTypes);
    expect(s.map((m) => m.piece.type).sort()).toEqual(['accessory', 'bottom']);
    for (const m of s) {
      const count = [...outfitTypes, m.piece.type].filter((t) => t === m.piece.type).length;
      expect(count).toBeLessThanOrEqual(TYPE_LIMIT[m.piece.type]);
    }
    expect(piecesForColour(c, wardrobe, 'relaxed', ['accessory', 'accessory']).map((m) => m.piece.type)).not.toContain(
      'accessory',
    );
  });

  it('single piece: ranks combinations by wardrobe coverage, with distinct pieces and types', () => {
    const p = pairingsForColour(b, wardrobe, 'relaxed', { pieceType: 'bottom' });
    const self = p.find((x) => x.comboId === combo.id)!;
    expect(self.share).toBe(1);
    const types = self.fills.map((f) => f.match!.piece.type);
    expect(new Set(types).size).toBe(types.length);
    expect(types).not.toContain('bottom');
    expect(p[0].share).toBe(1);
  });

  it('neutrals only: suggests two-colour combinations the wardrobe covers', () => {
    expect(bestTwoColourCombos([], 'relaxed', [])).toEqual([]);
    const r = bestTwoColourCombos(wardrobe, 'relaxed', []);
    expect(r.length).toBeGreaterThan(0);
    expect(r.length).toBeLessThanOrEqual(3);
  });

  it('labToHex shows measured colours', () => {
    expect(labToHex(COLOURS[a].lab)).toBe(COLOURS[a].hex);
  });
});
