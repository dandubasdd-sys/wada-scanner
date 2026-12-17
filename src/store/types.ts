import type { Lab } from '../colour/convert';
import type { NeutralToggles } from '../colour/neutral';
import type { Gains } from '../colour/sample';

export type GarmentType = 'top' | 'bottom' | 'outerwear' | 'shoes' | 'accessory';
export const GARMENT_TYPES: GarmentType[] = ['top', 'bottom', 'outerwear', 'shoes', 'accessory'];
export const GARMENT_LABEL: Record<GarmentType, string> = {
  top: 'Top',
  bottom: 'Bottom',
  outerwear: 'Outerwear',
  shoes: 'Shoes',
  accessory: 'Accessory',
};
export const GARMENT_PLURAL: Record<GarmentType, string> = {
  top: 'Tops',
  bottom: 'Bottoms',
  outerwear: 'Outerwear',
  shoes: 'Shoes',
  accessory: 'Accessories',
};
/** An outfit holds one of each type, except Accessory, which allows 2. */
export const TYPE_LIMIT: Record<GarmentType, number> = { top: 1, bottom: 1, outerwear: 1, shoes: 1, accessory: 2 };

export interface PieceColour {
  lab: Lab; // white-balanced, as measured
  hex: string; // display only
  neutral: boolean; // auto-classified, user can flip
}

export interface Piece {
  id: string;
  type: GarmentType;
  name?: string;
  photo: Blob; // JPEG, long edge 1024 px
  thumb: Blob; // JPEG, long edge 256 px
  colours: PieceColour[]; // 1-3
  createdAt: number;
  updatedAt: number;
}

export type Strictness = 'relaxed' | 'standard' | 'strict';
export type Mode = 'mirror' | 'flat' | 'piece';

export interface Settings {
  schemaVersion: 1;
  strictness: Strictness;
  lastMode: Mode;
  neutrals: NeutralToggles;
  calibration: { gains: Gains; createdAt: number } | null;
}

export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: 1,
  strictness: 'relaxed',
  lastMode: 'mirror',
  neutrals: { blackGreyWhite: true, beige: true, denim: true },
  calibration: null,
};

export const CALIBRATION_TTL_MS = 30 * 60 * 1000;
