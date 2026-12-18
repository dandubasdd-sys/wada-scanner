import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Lab } from './colour/convert';
import { classifyNeutral, type NeutralToggles } from './colour/neutral';
import { gainsFromReference, NO_GAINS, referenceInfo, referenceProblem, samplePatchInfo, type Gains, type PatchInfo, type ReferenceProblem } from './colour/sample';
import type { LoadedImage } from './image';
import type { Store } from './store/db';
import { CALIBRATION_TTL_MS, SAMPLE_RADIUS, type GarmentType, type Mode, type Piece, type SampleSize, type Settings } from './store/types';

export interface ScanPin {
  id: number;
  x: number;
  y: number;
  lab: Lab;
  /** Share of the sample disc that was blown out (over-exposed). */
  clipped?: number;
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
  sampleSize?: SampleSize;
}

export type Route =
  | { name: 'camera' }
  | { name: 'sample'; scan: Scan; purpose: 'outfit' | 'piece' | 'calibrate' }
  | { name: 'result'; scan: Scan }
  | { name: 'colour'; colourId: number; measured?: Lab; image?: LoadedImage }
  | { name: 'combo'; comboId: number }
  | { name: 'browse' }
  | { name: 'wardrobe' }
  | { name: 'outfits'; tab?: 'ideas' | 'build'; preset?: string[] }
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

export const pinRadius = (img: LoadedImage, size: SampleSize = 'm') => Math.max(3, SAMPLE_RADIUS[size] * Math.min(img.width, img.height));

/** The white reference uses a medium disc whatever the pin size. */
export function whiteInfo(scan: Scan) {
  return scan.white ? referenceInfo(scan.image.pixels, scan.white.x, scan.white.y, pinRadius(scan.image, 'm')) : null;
}

export function whiteProblem(scan: Scan): ReferenceProblem {
  const info = whiteInfo(scan);
  return info ? referenceProblem(info) : null;
}

export function scanGains(scan: Scan): Gains {
  const info = whiteInfo(scan);
  if (info) return gainsFromReference(info.mean);
  return scan.fallbackGains ?? NO_GAINS;
}

export function samplePin(scan: Scan, x: number, y: number, gains = scanGains(scan)): PatchInfo | null {
  return samplePatchInfo(scan.image.pixels, x, y, pinRadius(scan.image, scan.sampleSize), gains);
}

/** Re-sample every pin, e.g. after the white reference moved or the sample size changed. */
export function resample(scan: Scan): Scan {
  const g = scanGains(scan);
  return {
    ...scan,
    pins: scan.pins.map((p) => {
      const s = samplePin(scan, p.x, p.y, g);
      return s ? { ...p, lab: s.lab, clipped: s.clipped } : p;
    }),
  };
}

export function isNeutral(pin: { lab: Lab; neutralOverride?: boolean }, toggles: NeutralToggles): boolean {
  return pin.neutralOverride ?? classifyNeutral(pin.lab, toggles) !== null;
}

export function freshCalibration(s: Settings): Gains | undefined {
  if (!s.calibration) return undefined;
  return Date.now() - s.calibration.createdAt < CALIBRATION_TTL_MS ? s.calibration.gains : undefined;
}
