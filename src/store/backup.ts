import type { Piece, Settings } from './types';

export interface BackupFile {
  app: 'wada-scanner';
  schemaVersion: 1;
  exportedAt: string;
  settings: Settings;
  pieces: (Omit<Piece, 'photo' | 'thumb'> & { photo: string; thumb: string })[];
}

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

export function dataUrlToBlob(url: string): Blob {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(url);
  if (!m) throw new Error('Not a data URL');
  const type = m[1] || 'application/octet-stream';
  if (!m[2]) return new Blob([decodeURIComponent(m[3])], { type });
  const bin = atob(m[3]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function exportBackup(pieces: Piece[], settings: Settings): Promise<string> {
  const out: BackupFile = {
    app: 'wada-scanner',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings,
    pieces: await Promise.all(
      pieces.map(async (p) => ({ ...p, photo: await blobToDataUrl(p.photo), thumb: await blobToDataUrl(p.thumb) })),
    ),
  };
  return JSON.stringify(out);
}

export function backupFileName(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `wada-wardrobe-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
}

export function parseBackup(text: string): { pieces: Piece[]; settings: Settings } {
  let data: BackupFile;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not a Wada Scanner backup.');
  }
  if (data?.app !== 'wada-scanner') throw new Error('That file is not a Wada Scanner backup.');
  if (data.schemaVersion !== 1) throw new Error(`Backup version ${data.schemaVersion} is not supported.`);
  const pieces = (data.pieces ?? []).map((p) => ({ ...p, photo: dataUrlToBlob(p.photo), thumb: dataUrlToBlob(p.thumb) }));
  return { pieces, settings: data.settings };
}

/** Merge: the newer updatedAt wins for each id. */
export function mergePieces(current: Piece[], incoming: Piece[]): Piece[] {
  const byId = new Map(current.map((p) => [p.id, p]));
  for (const p of incoming) {
    const have = byId.get(p.id);
    if (!have || p.updatedAt > have.updatedAt) byId.set(p.id, p);
  }
  return [...byId.values()];
}
