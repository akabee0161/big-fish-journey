// 釣る画面の地形（data/shores.ts）から、魚の位置・画面の位置・急さを求める。
// 釣りの規則（game/reel.ts）の depth を「始まりから釣れる所までの割合」と読み、見た目だけを決める。
import type { AreaId, SpotKind, Vec2 } from '../core/types';
import { FISH } from '../data/fish';
import { SHORES } from '../data/shores';
import { LOGICAL_W } from '../render/viewport';

/** 釣れる所の魚の x */
export const CATCH_X = 170;
/** 主人公の足もとの x */
export const ANGLER_X = 42;
/** 画面の中で魚を置く x（世界の端では止まる） */
export const FISH_SCREEN_X = 215;
/** 大物の影の高さの半分 */
export const BIG_HALF = 22;
export const SMALL_HALF = 16;
/** 大物は横に長いので、その分だけ画面の左に置く */
export const BIG_SHIFT = 36;

/** 深い位置で底を下げる量と、下げ切る幅・もとに戻す幅（始まりの x から） */
const DEEP_DROP = 30;
const DEEP_FLAT = 60;
const DEEP_SLOPE = 180;

/** 体の中心から頭の側へ、底の高まりを見る幅 */
const HEAD_REACH = 44;
/** 底の形を変えるのは、始まりからこの幅の内側 */
const SHAPE_REACH = 140;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const USED = new Set(FISH.flatMap((f) => Object.keys(f.weights).map((spot) => `${f.area} ${spot}`)));

/** その場所の魚の表に無い位置の種類は、岸と同じにする */
export function usedSpot(area: AreaId, spot: SpotKind): SpotKind {
  return USED.has(`${area} ${spot}`) ? spot : 'shore';
}

/** その場所と位置の種類で選べる底の形の数 */
export function shapeCount(area: AreaId, spot: SpotKind): number {
  return 1 + (SHORES[area].shapes?.[usedSpot(area, spot)]?.length ?? 0);
}

export function pickShape(area: AreaId, spot: SpotKind, rng: () => number): number {
  return Math.floor(rng() * shapeCount(area, spot));
}

/** 折れ線の x の位置の値。両端の外は端の値 */
function along(line: [number, number][], x: number): number {
  let i = 1;
  while (i < line.length - 1 && x > line[i]![0]) i++;
  const [x0, y0] = line[i - 1]!;
  const [x1, y1] = line[i]!;
  return y0 + ((y1 - y0) * (clamp(x, x0, x1) - x0)) / (x1 - x0);
}

/** 底の形の違いで足す深さ。shape 0 は足さない */
function shapeOffset(area: AreaId, spot: SpotKind, x: number, shape: number): number {
  const line = SHORES[area].shapes?.[usedSpot(area, spot)]?.[shape - 1];
  return line ? along(line, x - (CATCH_X + SHORES[area].distance)) : 0;
}

/** 水面から底までの深さ（負は陸） */
export function waterDepth(area: AreaId, spot: SpotKind, x: number, shape = 0): number {
  const { floor, distance } = SHORES[area];
  let i = 1;
  while (i < floor.length - 1 && x > floor[i]![0]) i++;
  const [x0, d0] = floor[i - 1]!;
  const [x1, d1] = floor[i]!;
  let depth = d0 + ((d1 - d0) * (clamp(x, x0, x1) - x0)) / (x1 - x0);
  if (usedSpot(area, spot) === 'deep') {
    const away = Math.abs(x - (CATCH_X + distance)) - DEEP_FLAT;
    depth += DEEP_DROP * clamp(1 - away / DEEP_SLOPE, 0, 1);
  }
  return depth + shapeOffset(area, spot, x, shape);
}

/** 底の画面の y */
export function floorY(area: AreaId, spot: SpotKind, x: number, shape = 0): number {
  return SHORES[area].surfaceY + waterDepth(area, spot, x, shape);
}

/** 魚の中心（世界の座標）。half は影の高さの半分 */
export function fishPos(area: AreaId, spot: SpotKind, depth: number, half: number, shape = 0): Vec2 {
  const { surfaceY, distance, rise } = SHORES[area];
  const x = CATCH_X + distance * depth;
  const k = Math.min(1, depth / rise);
  const y = surfaceY + 12 + k * (waterDepth(area, spot, x, shape) - half - 14);
  let low = floorY(area, spot, x, shape);
  // 形を変えた底は、体の頭の側（糸が付く所まで）でいちばん高い所の上に乗せる。
  // 形を変えた範囲より岸の側は、離れるほど効かなくする（魚の高さを飛ばさないため）
  if (shape > 0) {
    const from = CATCH_X + distance - SHAPE_REACH;
    for (let dx = 2; dx <= HEAD_REACH; dx += 2) {
      low = Math.min(low, floorY(area, spot, x - dx, shape) + Math.max(0, from - (x - dx)));
    }
  }
  return { x, y: Math.min(y, low - half) };
}

/** 画面の左端の x。背景のドットがずれないように 2 の倍数にそろえる */
export function cameraX(area: AreaId, fishX: number, big = false): number {
  const x = clamp(fishX - FISH_SCREEN_X + (big ? BIG_SHIFT : 0), 0, SHORES[area].width - LOGICAL_W);
  return Math.floor(x / 2) * 2;
}

/** 水ぎわから始まりまでの急さ（水の通り道は除く） */
export function steepness(area: AreaId, shape = 0): number {
  const { waterlineX, distance, channel } = SHORES[area];
  const end = CATCH_X + distance;
  let max = 0;
  for (let x = waterlineX; x <= end; x++) {
    if (channel && x >= channel[0] && x <= channel[1]) continue;
    max = Math.max(max, waterDepth(area, 'shore', x, shape));
  }
  return max / (end - waterlineX);
}
