// マスからはみ出す物（木・葦・家・岩など）を、まわりのマスとマスの番号から選ぶ規則と、描く位置（純粋な関数）。
// 絵の名前は pixel-asset-forge/assets/stand/<名前>.txt と同じ。
import type { WorldMap } from '../world/map';
import { SHIP_COLS, SHIP_ROWS, boatRect, hash, isCliffTop, isCoral, isSalt, isSeamount, isShipRect } from './field';

export { SHIP_COLS, SHIP_ROWS };
import { TILE } from './viewport';

/**
 * 立っている物 1 つ。x, y は根元の左上のマス、cols × rows は根元のマスの数、dx, dy はずらす量（px）。
 * foot は並べる順の足もとの行。小さいほど奥（先に描く）
 */
export type Stand = { art: string; x: number; y: number; cols: number; rows: number; dx: number; dy: number; foot: number };

/** 絵の下の端は、根元のマスの下の端よりこれだけ下（影と踏み石のぶん。types/stand/SPEC.md） */
export const BELOW_FOOT = 4;

/** 家の大きさ（マス）。地図の H は、この大きさの四角で置く */
export const HOUSE_COLS = 4;
export const HOUSE_ROWS = 2;
/** 桟橋の小さな船の大きさ（マス）。地図の B は、この大きさの四角か、大きな船（field.ts の SHIP_COLS×SHIP_ROWS）の船べりの形で置く */
export const BOAT_COLS = 3;
export const BOAT_ROWS = 4;

function stand(art: string, x: number, y: number, more: Partial<Stand> = {}): Stand {
  const rows = more.rows ?? 1;
  return { art, x, y, cols: 1, rows, dx: 0, dy: 0, foot: y + rows - 1, ...more };
}

/** 偶数のマスから始まる 2×2 が全部同じ木なら、大きな木 1 本にまとめる。その左上のマス。まとめないなら null */
export function bigTreeOrigin(map: WorldMap, x: number, y: number): { x: number; y: number } | null {
  const g = map.glyph(x, y);
  const ox = x - (x & 1);
  const oy = y - (y & 1);
  const same = [[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dy]) => map.glyph(ox + dx!, oy + dy!) === g);
  return (g === 'T' || g === 'P') && same ? { x: ox, y: oy } : null;
}

/** 同じ文字の四角（家）の左上のマス */
function blockOrigin(map: WorldMap, x: number, y: number): { x: number; y: number } {
  const g = map.glyph(x, y);
  let ox = x;
  let oy = y;
  while (map.glyph(ox - 1, y) === g) ox--;
  while (map.glyph(x, oy - 1) === g) oy--;
  return { x: ox, y: oy };
}

/** マス (x, y) を占めている物。大きな木・家は、根元のどのマスからも同じ物を返す。何も無ければ null */
export function standAt(map: WorldMap, x: number, y: number): Stand | null {
  const s = hash(x, y, 71);
  switch (map.glyph(x, y)) {
    case 'T':
    case 'P': {
      const name = map.glyph(x, y) === 'T' ? 'tree' : 'pine';
      const big = bigTreeOrigin(map, x, y);
      if (!big) return stand(`${name}_${(s >>> 6) % 3}`, x, y);
      // まとまって生えても列に見えないよう、少しずつずらす
      const q = hash(big.x, big.y + 1, 72);
      return stand(`${name}_big_${(q >>> 8) % 3}`, big.x, big.y, { cols: 2, rows: 2, dx: (q % 7) - 3, dy: 0 - ((q >>> 4) % 6) });
    }
    case 'L': return stand(`palm_${(s >>> 6) % 3}`, x, y);
    case 'R': return stand(`rock_grass_${s % 2}`, x, y);
    case 'Y': return stand(`reeds_${s % 3}`, x, y);
    case 'r':
      if (isCoral(map, x, y) || isSeamount(map, x, y)) return null; // サンゴと岩山は tile-art.ts が水の上に敷く
      if (map.tile(x, y)?.area === 'port') return stand(`tetrapod_${s % 3}`, x, y);
      return stand(`water_rock_${isSalt(map, x, y) ? 'salt' : 'fresh'}_${s % 3}`, x, y);
    case 'H': {
      const o = blockOrigin(map, x, y);
      const area = map.tile(x, y)?.area ?? 'pond';
      // みなと の 3 軒は左上の列（63・69・75）で描き分ける
      const kind = area === 'port' ? `port_${Math.floor(o.x / 6) % 3}` : area;
      return stand(`house_${kind}`, o.x, o.y, { cols: HOUSE_COLS, rows: HOUSE_ROWS });
    }
    case 'B': {
      const r = boatRect(map, x, y);
      // 甲板に立つ人がいつも船より手前に来るよう、大きな船の足もとは船首の行
      if (isShipRect(r)) return stand('ship', r.x, r.y, { cols: SHIP_COLS, rows: SHIP_ROWS, foot: r.y });
      return stand('boat', r.x, r.y, { cols: BOAT_COLS, rows: BOAT_ROWS });
    }
    case 'C': return cliffTopStand(map, x, y, s);
    default: return null;
  }
}

function cliffTopStand(map: WorldMap, x: number, y: number, s: number): Stand | null {
  const inside = [0, -1, 1].every((dy) => isCliffTop(map, x, y + dy)) && map.glyph(x - 1, y) === 'C' && map.glyph(x + 1, y) === 'C';
  if (!inside) return null;
  const k = hash(x, y, 63) % 13;
  if (k <= 1) return stand(`bush_${s % 3}`, x, y);
  return k === 5 ? stand(`rock_cliff_${s % 2}`, x, y) : null;
}

/** 崖の上の苔。地面の絵のすぐ上に描く（人や木の順には入れない） */
export function mossAt(map: WorldMap, x: number, y: number): Stand | null {
  if (hash(x, y, 33) % 9 !== 0) return null;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) if (map.glyph(x + dx, y + dy) !== 'C' || !isCliffTop(map, x + dx, y + dy)) return null;
  }
  return stand(`moss_${hash(x, y, 34) % 3}`, x, y);
}

/** その物を数えるマス。大きな船の左上の角は水なので、となりの船べりで数える */
function countedAt(s: Stand): { x: number; y: number } {
  return { x: s.art === 'ship' ? s.x + 1 : s.x, y: s.y };
}

/** マスの範囲 [x0, x1) × [y0, y1) に、根元の左上（countedAt）がある物。1 つの物は 1 回だけ出る */
export function standsIn(map: WorldMap, x0: number, y0: number, x1: number, y1: number): Stand[] {
  const out: Stand[] = [];
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const s = standAt(map, x, y);
      if (!s) continue;
      const at = countedAt(s);
      if (at.x === x && at.y === y) out.push(s);
    }
  }
  return out;
}

/** 物の絵（w × h px）の左上の位置（地図の px） */
export function standPosition(s: Stand, w: number, h: number): { x: number; y: number } {
  return { x: s.x * TILE + (s.cols * TILE - w) / 2 + s.dx, y: (s.y + s.rows) * TILE + BELOW_FOOT - h + s.dy };
}

/** 画面の外に根元があっても葉や屋根が画面に入る物のために、描く範囲を広げるマスの数（上・左右・下） */
export const STAND_MARGIN = { top: 10, side: 5, bottom: 7 };
