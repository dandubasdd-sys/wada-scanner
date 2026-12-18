import { describe, expect, it } from 'vitest';
import { hexToLab } from '../../src/colour/convert';
import { classifyNeutral } from '../../src/colour/neutral';
import { COLOURS, comboById } from '../../src/data';
import { fitsRules, generateOutfits, scoreOutfit } from '../../src/match/outfits';
import type { GarmentType, Piece } from '../../src/store/types';

const blob = new Blob([]);
let n = 0;
const piece = (type: GarmentType, ...hexes: string[]): Piece => ({
  id: `p${++n}`,
  type,
  photo: blob,
  thumb: blob,
  colours: hexes.map((hex) => ({ lab: hexToLab(hex), hex, neutral: classifyNeutral(hexToLab(hex)) !== null })),
  createdAt: 0,
  updatedAt: 0,
});

// No. 121: Brown, Ochraceous Salmon, Lincoln Green
const [brown, salmon, green] = comboById(121).colourIds.map((id) => COLOURS[id].hex);

describe('mix and match', () => {
  it('finds the outfit that completes a combination, and scores it 100', () => {
    const w = [piece('top', salmon), piece('bottom', brown), piece('shoes', green), piece('top', '#1c1c1c'), piece('bottom', '#4a5d7e')];
    const ideas = generateOutfits(w, 'relaxed');
    const hit = ideas.complete.find((o) => o.best.comboId === 121);
    expect(hit).toBeDefined();
    expect(hit!.best.score).toBe(100);
    expect(hit!.pieces.map((p) => p.type).sort()).toEqual(['bottom', 'shoes', 'top']);
  });

  it('adds a neutral top or bottom when the colours sit elsewhere', () => {
    const w = [piece('outerwear', salmon), piece('shoes', brown), piece('accessory', green), piece('top', '#f4f4f2'), piece('bottom', '#2b3a55')];
    const hit = generateOutfits(w, 'relaxed').complete.find((o) => o.best.comboId === 121)!;
    expect(hit.best.score).toBe(100);
    expect(hit.pieces.map((p) => p.type).sort()).toEqual(['accessory', 'bottom', 'outerwear', 'shoes', 'top']);
  });

  it('lists outfits one piece away, naming the missing colour', () => {
    const w = [piece('top', salmon), piece('bottom', brown), piece('shoes', '#1c1c1c')];
    const ideas = generateOutfits(w, 'strict');
    const near = ideas.oneAway.find((o) => o.best.comboId === 121);
    expect(near).toBeDefined();
    expect(near!.best.missing).toEqual([comboById(121).colourIds[2]]);
  });

  it('a striped piece can cover two colours', () => {
    const w = [piece('top', brown, salmon), piece('bottom', green)];
    const hit = generateOutfits(w, 'relaxed').complete.find((o) => o.best.comboId === 121);
    expect(hit?.best.score).toBe(100);
    expect(hit?.pieces).toHaveLength(2);
  });

  it('never breaks the garment rules, and builder scores match', () => {
    const palette = COLOURS.filter((_, i) => i % 3 === 0).map((c) => c.hex);
    const types: GarmentType[] = ['top', 'bottom', 'outerwear', 'shoes', 'accessory'];
    const w = Array.from({ length: 40 }, (_, i) => piece(types[i % 5], palette[(i * 7) % palette.length]));
    const t0 = performance.now();
    const ideas = generateOutfits(w, 'relaxed');
    const ms = performance.now() - t0;
    console.log(`40-piece wardrobe: ${ideas.complete.length} outfits, ${ideas.oneAway.length} one piece away, in ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(3000);
    for (const o of [...ideas.complete, ...ideas.oneAway]) {
      expect(fitsRules(o.pieces)).toBe(true);
      expect(scoreOutfit(o.pieces, 'relaxed').result.top[0].score).toBe(o.best.score);
    }
    expect(ideas.complete.length).toBeGreaterThan(0);
  });

  it('an empty or one-piece wardrobe gives nothing, without errors', () => {
    expect(generateOutfits([], 'relaxed').complete).toEqual([]);
    expect(generateOutfits([piece('top', brown)], 'relaxed').complete).toEqual([]);
  });
});

describe('one piece away', () => {
  it('only lists colours you do not already own in a free slot', () => {
    const w = [piece('top', salmon), piece('bottom', brown), piece('shoes', green)];
    const ideas = generateOutfits(w, 'strict');
    expect(ideas.oneAway.find((o) => o.best.comboId === 121)).toBeUndefined();
    expect(ideas.complete.find((o) => o.best.comboId === 121)?.best.score).toBe(100);
  });
});
