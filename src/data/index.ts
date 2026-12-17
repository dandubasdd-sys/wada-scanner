import coloursJson from './colours.json';
import combosJson from './combos.json';
import type { Lab } from '../colour/convert';

export interface WadaColour {
  id: number;
  name: string;
  hex: string;
  lab: Lab;
}
export interface Combo {
  id: number;
  colourIds: number[];
}

export const COLOURS = coloursJson as WadaColour[];
export const COMBOS = combosJson as Combo[];

export const comboById = (id: number) => COMBOS[id - 1];

/** Combination ids that contain each colour */
export const COMBOS_BY_COLOUR: number[][] = (() => {
  const m: number[][] = COLOURS.map(() => []);
  for (const c of COMBOS) for (const id of c.colourIds) m[id].push(c.id);
  return m;
})();
