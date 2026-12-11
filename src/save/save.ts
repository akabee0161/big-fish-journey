import type { AreaId, Vec2 } from '../core/types';
import { AREA_ORDER } from '../data/areas';
import { fishById } from '../data/fish';

export const SAVE_KEY = 'big-fish-journey:save:v1';

/** 開いた場所は保存しない（釣った大物から毎回出す） */
export type SaveData = {
  version: 1;
  caught: Record<string, number>;
  requestsDone: AreaId[];
  player: Vec2 | null;
  clearSeen: boolean;
};

export function emptySave(): SaveData {
  return { version: 1, caught: {}, requestsDone: [], player: null, clearSeen: false };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** 壊れた・古いデータでも止まらない。読める部分は残す */
export function parseSave(raw: string | null): SaveData {
  if (raw === null) return emptySave();
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return emptySave();
  }
  if (!isObj(v) || v.version !== 1) return emptySave();

  const out = emptySave();
  if (isObj(v.caught)) {
    for (const [id, n] of Object.entries(v.caught)) {
      if (fishById(id) && typeof n === 'number' && Number.isInteger(n) && n > 0) out.caught[id] = n;
    }
  }
  if (Array.isArray(v.requestsDone)) {
    for (const a of v.requestsDone) {
      if (AREA_ORDER.includes(a as AreaId) && !out.requestsDone.includes(a as AreaId)) out.requestsDone.push(a as AreaId);
    }
  }
  if (isObj(v.player) && Number.isFinite(v.player.x) && Number.isFinite(v.player.y) && typeof v.player.x === 'number' && typeof v.player.y === 'number') {
    out.player = { x: v.player.x, y: v.player.y };
  }
  if (typeof v.clearSeen === 'boolean') out.clearSeen = v.clearSeen;
  return out;
}

/**
 * localStorage を取り出す。保存を禁止したブラウザでは取り出すだけで例外になるので、
 * そのときは読み書きをメモリの中だけで続ける
 */
export function safeStorage(get: () => Storage): Pick<Storage, 'getItem' | 'setItem'> {
  try {
    return get();
  } catch {
    const mem = new Map<string, string>();
    return {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => void mem.set(k, String(v)),
    };
  }
}

export function loadSave(storage: Pick<Storage, 'getItem'>): SaveData {
  try {
    return parseSave(storage.getItem(SAVE_KEY));
  } catch {
    return emptySave();
  }
}

export function writeSave(storage: Pick<Storage, 'setItem'>, data: SaveData): void {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // 保存できなくても遊びは続ける
  }
}
