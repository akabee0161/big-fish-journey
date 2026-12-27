import type { AreaId, Vec2 } from '../core/types';
import { AREA_ORDER } from '../data/areas';
import { fishById } from '../data/fish';
import { bigFishOf } from '../game/progress';

export const SAVE_KEY = 'big-fish-journey:save:v1';

export type Look = 'boy' | 'girl';

/** 開いた場所は保存しない（大物を見せた場所 shown から毎回出す） */
export type SaveData = {
  version: 2;
  caught: Record<string, number>;
  requestsDone: AreaId[];
  /** 大物を、大工か船長に見せた場所 */
  shown: AreaId[];
  /** 頼む人とはじめての話を済ませた場所 */
  met: AreaId[];
  player: Vec2 | null;
  /** 旅の始まりの会話を見たか */
  introSeen: boolean;
  /** 6 か所のお祝いを見たか */
  clearSeen: boolean;
  /** 10 か所のお祝いを見たか */
  allClearSeen: boolean;
  /** 結び（ジンベエザメを海へ帰し、おじいさんに話す）を、最後のお祝いまで見たか */
  legendSeen: boolean;
  /** 選んだ主人公。まだ選んでいない・古いセーブは null（描くときは男の子） */
  look: Look | null;
};

export function emptySave(): SaveData {
  return { version: 2, caught: {}, requestsDone: [], shown: [], met: [], player: null, introSeen: false, clearSeen: false, allClearSeen: false, legendSeen: false, look: null };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** 場所の一覧。知らない場所と重なりは捨てる。配列でなければ、欄が無かったとみなして null */
function readAreas(v: unknown): AreaId[] | null {
  if (!Array.isArray(v)) return null;
  return AREA_ORDER.filter((a) => v.includes(a)).sort((a, b) => v.indexOf(a) - v.indexOf(b));
}

/**
 * 魚の表の差し替え前（version 1）の大物と、今の同じ場所の大物。
 * 旧い大物を釣って開いた場所が、更新後も開いたままになるように引き継ぐ
 */
const LEGACY_BIG_FISH: Record<string, string> = {
  koi: 'raigyo',
  sogyo: 'unagi',
  sakuramasu: 'osansho',
  ishidai: 'kue',
};

/** 壊れた・古いデータでも止まらない。読める部分は残す */
export function parseSave(raw: string | null): SaveData {
  if (raw === null) return emptySave();
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return emptySave();
  }
  if (!isObj(v) || (v.version !== 1 && v.version !== 2)) return emptySave();

  const out = emptySave();
  if (isObj(v.caught)) {
    for (const [id, n] of Object.entries(v.caught)) {
      if (fishById(id) && typeof n === 'number' && Number.isInteger(n) && n > 0) out.caught[id] = n;
    }
  }
  if (v.version === 1) {
    for (const [oldId, newId] of Object.entries(LEGACY_BIG_FISH)) {
      const n = isObj(v.caught) ? v.caught[oldId] : undefined;
      if (fishById(newId) && typeof n === 'number' && Number.isInteger(n) && n > 0) {
        out.caught[newId] = Math.max(out.caught[newId] ?? 0, n);
      }
    }
  }
  out.requestsDone = readAreas(v.requestsDone) ?? [];
  // 欄の無いセーブは、釣った大物をすべて見せたことにする（開いていた場所が閉じて、開始位置へ戻されないように）。
  // しんかい は開く場所が無く、博士の会話を飛ばさないように、見せたことにしない
  out.shown = readAreas(v.shown) ?? AREA_ORDER.filter((a) => a !== 'deep' && (out.caught[bigFishOf(a).id] ?? 0) > 0);
  out.met = readAreas(v.met) ?? [...out.requestsDone];
  if (isObj(v.player) && Number.isFinite(v.player.x) && Number.isFinite(v.player.y) && typeof v.player.x === 'number' && typeof v.player.y === 'number') {
    out.player = { x: v.player.x, y: v.player.y };
  }
  if (typeof v.introSeen === 'boolean') out.introSeen = v.introSeen;
  if (typeof v.clearSeen === 'boolean') out.clearSeen = v.clearSeen;
  if (typeof v.allClearSeen === 'boolean') out.allClearSeen = v.allClearSeen;
  if (typeof v.legendSeen === 'boolean') out.legendSeen = v.legendSeen;
  if (v.look === 'boy' || v.look === 'girl') out.look = v.look;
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

/** 書き込む。書けたら true。保存できなくても遊びは続ける（false を返すだけ） */
export function writeSave(storage: Pick<Storage, 'setItem'>, data: SaveData): boolean {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

/**
 * いま保存されている最新のセーブ（別のタブで進んだ分を上書きしないために、書き足す前に読み直す）。
 * 読めない・何も保存されていない・直前の書き込みが失敗していた（保存より memory の方が新しい）ときは、空のセーブにせず memory を返す
 */
export function latestSave(storage: Pick<Storage, 'getItem'>, memory: SaveData, lastWriteFailed: boolean): SaveData {
  if (lastWriteFailed) return memory;
  try {
    const raw = storage.getItem(SAVE_KEY);
    return raw === null ? memory : parseSave(raw);
  } catch {
    return memory;
  }
}
