// 歩く画面の絵を選ぶための、地図の読み方（純粋な関数）。tile-art.ts（地面と水）と stand-art.ts（木・家など）が使う。
import type { AreaId } from '../core/types';
import { AREAS } from '../data/areas';
import type { WorldMap } from '../world/map';

export type Ground = 'grass' | 'sand' | 'mud' | 'reef' | 'quay';
export type WaterKind = 'shore' | 'current' | 'weed' | 'deep';

/** 数の組から決まる、散らばった 0 以上の整数。同じマスはいつも同じ絵になる */
export function hash(...values: number[]): number {
  let n = 2166136261;
  for (const v of values) {
    n = Math.imul(n ^ (v & 0xffff), 16777619) >>> 0;
    n = (n ^ (n >>> 13)) >>> 0;
  }
  return n;
}

const WATER_KIND: Record<string, WaterKind> = { '~': 'shore', w: 'deep', v: 'weed', c: 'current' };
/** 浅い方から。さかい目は、深い方のマスに描く */
export const WATER_RANK: Record<WaterKind, number> = { shore: 0, current: 1, weed: 2, deep: 3 };
const KINDS_DEEP_FIRST: WaterKind[] = ['deep', 'weed', 'current', 'shore'];
const NEAR4: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0]];
const NEAR8: [number, number][] = [...NEAR4, [-1, -1], [1, -1], [-1, 1], [1, 1]];

/** 絵の上で水として扱うマス。橋・桟橋・門・船の下も水 */
export function isWater(map: WorldMap, x: number, y: number): boolean {
  const kind = map.tile(x, y)?.kind;
  return kind === 'water' || kind === 'bridge' || kind === 'gate' || map.glyph(x, y) === 'B';
}

/** 崖。地図の外も崖として扱う（端で絵が切れて見えない） */
export function isCliff(map: WorldMap, x: number, y: number): boolean {
  const g = map.glyph(x, y);
  return g === 'C' || g === '';
}

/** サンゴのマス（さんごのうみ の水の中の岩）。立つ物ではなく、浅い水の上に敷く絵で描く */
export function isCoral(map: WorldMap, x: number, y: number): boolean {
  return map.glyph(x, y) === 'r' && map.tile(x, y)?.area === 'coral';
}

/** 海の底の岩山のマス（しんかい の水の中の岩）。立つ物ではなく、暗い水の上に敷く絵で描く */
export function isSeamount(map: WorldMap, x: number, y: number): boolean {
  return map.glyph(x, y) === 'r' && map.tile(x, y)?.area === 'deep';
}

/** 数の多い種類。同じ数なら深い方。1 つも無ければ null */
function mostKind(kinds: (WaterKind | undefined)[]): WaterKind | null {
  const count = (k: WaterKind) => kinds.filter((n) => n === k).length;
  const best = KINDS_DEEP_FIRST.reduce((a, b) => (count(b) > count(a) ? b : a));
  return count(best) > 0 ? best : null;
}

/** 上下左右につながった桟橋と船の全体を囲む水のうち、多い種類。陸ごしの水は見ない */
function waterAroundDeck(map: WorldMap, x: number, y: number): WaterKind | null {
  const isDeck = (cx: number, cy: number) => map.glyph(cx, cy) === 'd' || map.glyph(cx, cy) === 'B';
  if (!isDeck(x, y)) return null;
  const seen = new Set<string>([`${x},${y}`]);
  const queue: [number, number][] = [[x, y]];
  const kinds: (WaterKind | undefined)[] = [];
  for (const [cx, cy] of queue) {
    for (const [dx, dy] of NEAR4) {
      const next: [number, number] = [cx + dx, cy + dy];
      if (seen.has(next.join())) continue;
      seen.add(next.join());
      if (isDeck(...next)) queue.push(next);
      else kinds.push(WATER_KIND[map.glyph(...next)]);
    }
  }
  return mostKind(kinds);
}

/** 水のマスの見え方の種類。サンゴは浅い水。ほかの岩・橋・桟橋・門・船は、まわりの水のうち多い種類（同じ数なら深い方）。
 * となりに水が無い桟橋・船は、つながった全体を囲む水に合わせる */
export function waterKind(map: WorldMap, x: number, y: number): WaterKind {
  const own = WATER_KIND[map.glyph(x, y)];
  if (own) return own;
  if (isCoral(map, x, y)) return 'shore';
  for (const near of [NEAR4, NEAR8]) {
    const best = mostKind(near.map(([dx, dy]) => WATER_KIND[map.glyph(x + dx, y + dy)]));
    if (best) return best;
  }
  return waterAroundDeck(map, x, y) ?? 'deep';
}

/** 大きな船の大きさ（マス）。まわり 1 マスが船べり（B）、中が甲板（d） */
export const SHIP_COLS = 6;
export const SHIP_ROWS = 10;

export type CellRect = { x: number; y: number; w: number; h: number };

/** マス (x, y) の B から、8 方向につながる B の全体を囲む四角 */
export function boatRect(map: WorldMap, x: number, y: number): CellRect {
  const seen = new Set<string>([`${x},${y}`]);
  const queue: [number, number][] = [[x, y]];
  for (const [cx, cy] of queue) {
    for (const [dx, dy] of NEAR8) {
      const next: [number, number] = [cx + dx, cy + dy];
      if (map.glyph(...next) !== 'B' || seen.has(next.join())) continue;
      seen.add(next.join());
      queue.push(next);
    }
  }
  const xs = queue.map(([cx]) => cx);
  const ys = queue.map(([, cy]) => cy);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { x: left, y: top, w: Math.max(...xs) - left + 1, h: Math.max(...ys) - top + 1 };
}

export function isShipRect(r: CellRect): boolean {
  return r.w === SHIP_COLS && r.h === SHIP_ROWS;
}

/** 大きな船の甲板か（桟橋と同じ d のうち、船べりに囲まれたマス） */
export function isShipDeck(map: WorldMap, x: number, y: number): boolean {
  if (map.glyph(x, y) !== 'd') return false;
  let west = x;
  while (map.glyph(west, y) === 'd') west--;
  if (map.glyph(west, y) !== 'B') return false;
  const r = boatRect(map, west, y);
  return isShipRect(r) && x > r.x && x < r.x + r.w - 1 && y > r.y && y < r.y + r.h - 1;
}

/** 流れが川の水（淡水）の、海の場所。ほかの海の場所の流れは、潮の流れ（海水） */
const RIVER_MOUTHS: AreaId[] = ['beach', 'tideflat'];

/** 海水か。すなはま・ひがた の流れは、海へ注ぐ川の水なので淡水。橋・門の場所は開く先を指すので、まわりの水の場所で決める */
export function isSalt(map: WorldMap, x: number, y: number): boolean {
  const own = map.tile(x, y);
  const near = own?.kind === 'bridge' || own?.kind === 'gate'
    ? NEAR8.map(([dx, dy]) => map.tile(x + dx, y + dy)).find((t) => t?.kind === 'water')
    : undefined;
  const area = (near ?? own)?.area;
  if (!area || AREAS[area].water !== 'salt') return false;
  return waterKind(map, x, y) !== 'current' || !RIVER_MOUTHS.includes(area);
}

/** 歩ける地面・物の下の地面の種類。水・崖・地図の外は null。家とヤシの下は、西どなりの地面と同じ */
export function groundAt(map: WorldMap, x: number, y: number): Ground | null {
  const g = map.glyph(x, y);
  if (g === 'H' || g === 'L') {
    let west = x;
    while (map.glyph(west, y) === g) west--;
    return groundAt(map, west, y) ?? 'grass';
  }
  if (g === '') return null;
  if (g === 's') return 'sand';
  if (g === 'm') return 'mud';
  if (g === 'q') return 'quay';
  if (g === 'k') return 'reef';
  return '.TPYR'.includes(g) ? 'grass' : null;
}

/** 崖のマスの見え方。top=上の面、up・low=手前（南）の壁の上の段と下の段。壁が 1 マスしか取れない所は up だけ */
export function cliffPart(map: WorldMap, x: number, y: number): 'top' | 'up' | 'low' {
  const wallRow = (cy: number): 0 | 1 | null => {
    if (!isCliff(map, x, cy + 1)) return 0;
    if (!isCliff(map, x, cy + 2) && isCliff(map, x, cy - 1)) return 1;
    return null;
  };
  const row = wallRow(y);
  if (row === null) return 'top';
  if (row === 1) return 'up';
  return isCliff(map, x, y - 1) && wallRow(y - 1) === 1 ? 'low' : 'up';
}

export function isCliffTop(map: WorldMap, x: number, y: number): boolean {
  return isCliff(map, x, y) && cliffPart(map, x, y) === 'top';
}
