import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Lab } from './colour/convert';
import { classifyNeutral, type NeutralToggles } from './colour/neutral';
import { gainsFromReference, meanLinear, NO_GAINS, samplePatch, type Gains } from './colour/sample';
import type { LoadedImage } from './image';
import type { Store } from './store/db';
import { CALIBRATION_TTL_MS, type GarmentType, type Mode, type Piece, type Settings } from './store/types';

export interface ScanPin {
  id: number;
  x: number;
  y: number;
  lab: Lab;
  neutralOverride?: boolean;
  type?: GarmentType;
}

export interface Scan {
  image: LoadedImage;
  mode: Mode;
  pins: ScanPin[];
  white?: { x: number; y: number };
  /** Gains from stored calibration (Piece mode), used when there is no white pin. */
  fallbackGains?: Gains;
}

export type Route =
  | { name: 'camera' }
  | { name: 'sample'; scan: Scan; purpose: 'outfit' | 'piece' | 'calibrate' }
  | { name: 'result'; scan: Scan }
  | { name: 'colour'; colourId: number; measured?: Lab; image?: LoadedImage }
  | { name: 'combo'; comboId: number }
  | { name: 'browse' }
  | { name: 'wardrobe' }
  | { name: 'piece'; pieceId?: string; image?: LoadedImage; preset?: { lab: Lab } }
  | { name: 'settings' }
  | { name: 'calibrate' };

export interface Nav {
  push(r: Route): void;
  replace(r: Route): void;
  pop(): void;
  reset(r?: Route): void;
}

export interface AppCtx {
  store: Store;
  settings: Settings;
  updateSettings(patch: Partial<Settings>): void;
  pieces: Piece[];
  savePieces(p: Piece[]): Promise<void>;
  deletePiece(id: string): Promise<void>;
  replaceAllPieces(p: Piece[]): Promise<void>;
  nav: Nav;
  toast(msg: string): void;
}

export const Ctx = createContext<AppCtx>(null as unknown as AppCtx);
export const useApp = () => useContext(Ctx);

export const pinRadius = (img: LoadedImage) => Math.max(3, 0.02 * Math.min(img.width, img.height));

export function scanGains(scan: Scan): Gains {
  if (scan.white) return gainsFromReference(meanLinear(scan.image.pixels, scan.white.x, scan.white.y, pinRadius(scan.image)));
  return scan.fallbackGains ?? NO_GAINS;
}

export function samplePin(scan: Scan, x: number, y: number, gains = scanGains(scan)): Lab | null {
  return samplePatch(scan.image.pixels, x, y, pinRadius(scan.image), gains);
}

/** Re-sample every pin, e.g. after the white reference moved. */
export function resample(scan: Scan): Scan {
  const g = scanGains(scan);
  return { ...scan, pins: scan.pins.map((p) => ({ ...p, lab: samplePin(scan, p.x, p.y, g) ?? p.lab })) };
}

export function isNeutral(pin: { lab: Lab; neutralOverride?: boolean }, toggles: NeutralToggles): boolean {
  return pin.neutralOverride ?? classifyNeutral(pin.lab, toggles) !== null;
}

export function freshCalibration(s: Settings): Gains | undefined {
  if (!s.calibration) return undefined;
  return Date.now() - s.calibration.createdAt < CALIBRATION_TTL_MS ? s.calibration.gains : undefined;
}
