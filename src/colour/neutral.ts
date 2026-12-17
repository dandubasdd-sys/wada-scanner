import { lch, type Lab } from './convert';

export type NeutralKind = 'blackGreyWhite' | 'beige' | 'denim';
export type NeutralToggles = Record<NeutralKind, boolean>;

export const ALL_NEUTRALS: NeutralToggles = { blackGreyWhite: true, beige: true, denim: true };

/**
 * Starting values; tune after the field test.
 * Narrower than the brief's first draft (beige C* < 22, denim C* < 35), which classed
 * Helvetia Blue, Olympic Blue, Seashell Pink and Sulpher Yellow as neutrals.
 */
export const NEUTRAL_BANDS = {
  blackGreyWhite: { Cmax: 8 },
  beige: { Lmin: 60, Cmin: 8, Cmax: 19.5, hMin: 60, hMax: 100 },
  denim: { Lmin: 15, Lmax: 65, Cmin: 8, Cmax: 24, hMin: 240, hMax: 290 },
};

export const NEUTRAL_LABEL: Record<NeutralKind, string> = {
  blackGreyWhite: 'Black, grey or white',
  beige: 'Beige',
  denim: 'Denim',
};

export function classifyNeutral(lab: Lab, enabled: NeutralToggles = ALL_NEUTRALS): NeutralKind | null {
  const [L] = lab;
  const { C, h } = lch(lab);
  const n = NEUTRAL_BANDS;
  if (enabled.blackGreyWhite && C < n.blackGreyWhite.Cmax) return 'blackGreyWhite';
  if (enabled.beige && L > n.beige.Lmin && C >= n.beige.Cmin && C < n.beige.Cmax && h >= n.beige.hMin && h <= n.beige.hMax)
    return 'beige';
  if (
    enabled.denim &&
    L > n.denim.Lmin && L < n.denim.Lmax &&
    C >= n.denim.Cmin && C < n.denim.Cmax &&
    h >= n.denim.hMin && h <= n.denim.hMax
  )
    return 'denim';
  return null;
}
