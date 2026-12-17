import Dexie, { type Table } from 'dexie';
import { DEFAULT_SETTINGS, type Piece, type Settings } from './types';

interface SettingsRow {
  key: 'app';
  value: Settings;
}

class WadaDB extends Dexie {
  pieces!: Table<Piece, string>;
  settings!: Table<SettingsRow, string>;
  constructor() {
    super('wada-scanner');
    this.version(1).stores({ pieces: 'id, type, updatedAt', settings: 'key' });
  }
}

/** Storage facade: IndexedDB through Dexie, or memory when the browser refuses IndexedDB. */
export interface Store {
  durable: boolean;
  listPieces(): Promise<Piece[]>;
  putPieces(p: Piece[]): Promise<void>;
  deletePiece(id: string): Promise<void>;
  clearPieces(): Promise<void>;
  getSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;
}

function withDefaults(s?: Partial<Settings>): Settings {
  return { ...DEFAULT_SETTINGS, ...s, neutrals: { ...DEFAULT_SETTINGS.neutrals, ...s?.neutrals } };
}

function memoryStore(): Store {
  const pieces = new Map<string, Piece>();
  let settings = withDefaults();
  return {
    durable: false,
    async listPieces() { return [...pieces.values()]; },
    async putPieces(p) { p.forEach((x) => pieces.set(x.id, x)); },
    async deletePiece(id) { pieces.delete(id); },
    async clearPieces() { pieces.clear(); },
    async getSettings() { return settings; },
    async saveSettings(s) { settings = s; },
  };
}

export async function openStore(): Promise<Store> {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('no indexedDB');
    const db = new WadaDB();
    await db.open();
    return {
      durable: true,
      listPieces: () => db.pieces.orderBy('updatedAt').reverse().toArray(),
      putPieces: async (p) => { await db.pieces.bulkPut(p); },
      deletePiece: (id) => db.pieces.delete(id),
      clearPieces: () => db.pieces.clear(),
      getSettings: async () => withDefaults((await db.settings.get('app'))?.value),
      saveSettings: async (s) => { await db.settings.put({ key: 'app', value: s }); },
    };
  } catch {
    return memoryStore();
  }
}

/** F20: ask the browser to keep our data. Returns whether storage is persistent. */
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function isPersisted(): Promise<boolean> {
  try {
    return (await navigator.storage?.persisted?.()) ?? false;
  } catch {
    return false;
  }
}
