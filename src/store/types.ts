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
export type SampleSize = 's' | 'm' | 'l';
/** Sample disc radius as a share of the photo's shorter side. */
export const SAMPLE_RADIUS: Record<SampleSize, number> = { s: 0.01, m: 0.02, l: 0.035 };
export const SAMPLE_LABEL: Record<SampleSize, string> = { s: 'Small', m: 'Medium', l: 'Large' };

export interface Settings {
  schemaVersion: 1;
  strictness: Strictness;
  lastMode: Mode;
  neutrals: NeutralToggles;
  /** colorTemperature: the white balance locked during calibration, where the camera allows it. */
  calibration: { gains: Gains; createdAt: number; colorTemperature?: number } | null;
  sampleSize: SampleSize;
}

export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: 1,
  strictness: 'relaxed',
  lastMode: 'mirror',
  neutrals: { blackGreyWhite: true, beige: true, denim: true },
  calibration: null,
  sampleSize: 'm',
};

export const CALIBRATION_TTL_MS = 30 * 60 * 1000;
