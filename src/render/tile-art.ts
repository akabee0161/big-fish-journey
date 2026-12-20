// マスに重ねるタイルの絵を、隣のマスから選ぶ規則（純粋な関数。描くのは placeholder.ts の drawMapCell）。
// 絵の名前は pixel-asset-forge/assets/tile/<名前>.txt と同じ。
import type { AreaId } from '../core/types';
import { AREAS } from '../data/areas';
import type { Tile, WorldMap } from '../world/map';

/** 8×8 の 4 つの位置 */
export type Quarter = 'nw' | 'ne' | 'sw' | 'se';
/** 岸の 8×8 の形。open=水だけ、h=北か南が陸、v=西か東が陸、outer=2 辺が陸、inner=斜めだけが陸 */
export type ShoreShape = 'open' | 'h' | 'v' | 'outer' | 'inner';
/** 1 枚の 16×16 の絵の名前。quarter があれば、その 8×8 だけを同じ位置に描く */
export type Layer = { art: string; quarter?: Quarter };

const QUARTERS: Quarter[] = ['nw', 'ne', 'sw', 'se'];

/** 8×8 の quarter が見る 3 マス（縦・横・斜め）の向き */
function sides(quarter: Quarter): { sx: -1 | 1; sy: -1 | 1 } {
  return { sx: quarter.endsWith('w') ? -1 : 1, sy: quarter.startsWith('n') ? -1 : 1 };
}

/** isLand(dx, dy) は、このマスから見た隣のマスが陸かどうか */
export function shoreShape(quarter: Quarter, isLand: (dx: number, dy: number) => boolean): ShoreShape {
  const { sx, sy } = sides(quarter);
  const v = isLand(0, sy);
  const h = isLand(sx, 0);
  if (v && h) return 'outer';
  if (v) return 'h';
  if (h) return 'v';
  return isLand(sx, sy) ? 'inner' : 'open';
}

const isWaterLike = (t: Tile | null) => t !== null && (t.kind === 'water' || t.kind === 'bridge' || t.kind === 'gate');

/** 水・橋・門のどれでもないマスと、範囲の外が陸 */
function landAt(map: WorldMap, x: number, y: number): boolean {
  return !isWaterLike(map.tile(x, y));
}

function isSalt(tile: Tile): boolean {
  // 流れ（川の水）は、海の場所の中でも淡水
  return tile.kind === 'water' && tile.spot !== 'current' && tile.area !== null && AREAS[tile.area].water === 'salt';
}

const LAND_OF_AREA: Record<AreaId, string> = {
  pond: 'grass', brook: 'grass', stream: 'grass', beach: 'sand', tideflat: 'mud', rocky: 'rock',
};

const LAND_ART: Record<string, string> = {
  '.': 'plain', s: 'sand', m: 'mud', k: 'rock_shore', T: 'tree', P: 'pine', Y: 'reeds', R: 'rock', H: 'village', C: 'cliff', X: 'exit',
};

const DIRS: [number, number][] = [[0, -1], [0, 1], [-1, 0], [1, 0]]; // 北・南・西・東

/** 橋・門のマスの水の種類は、上下左右の水のうち最初に見つかったもの（北・南・西・東の順）で決める */
function neighbourWater(map: WorldMap, x: number, y: number): Tile | null {
  for (const [dx, dy] of DIRS) {
    const t = map.tile(x + dx, y + dy);
    if (t?.kind === 'water') return t;
  }
  return null;
}

function shoreLayers(map: WorldMap, x: number, y: number, land: string): Layer[] {
  const out: Layer[] = [];
  for (const quarter of QUARTERS) {
    const shape = shoreShape(quarter, (dx, dy) => landAt(map, x + dx, y + dy));
    if (shape !== 'open') out.push({ art: `shore_${land}_${shape}`, quarter });
  }
  return out;
}

/** マス (x, y) に下から順に重ねる絵。範囲の外は空 */
export function cellLayers(map: WorldMap, x: number, y: number, gateOpen: boolean): Layer[] {
  const tile = map.tile(x, y);
  if (!tile) return [];
  if (tile.kind === 'water') {
    const land = LAND_OF_AREA[tile.area ?? 'pond'];
    const water = { art: `water_${tile.spot}_${isSalt(tile) ? 'salt' : 'fresh'}` };
    return [water, ...shoreLayers(map, x, y, land)];
  }
  if (tile.kind === 'bridge' || tile.kind === 'gate') {
    const near = neighbourWater(map, x, y);
    const salt = near ? isSalt(near) : false;
    const land = LAND_OF_AREA[near?.area ?? 'pond'];
    const deck = tile.kind === 'gate' && !gateOpen ? 'bridge_broken' : 'bridge';
    return [{ art: `water_shore_${salt ? 'salt' : 'fresh'}` }, ...shoreLayers(map, x, y, land), { art: deck }];
  }
  return [{ art: LAND_ART[map.glyph(x, y)] ?? 'plain' }];
}
