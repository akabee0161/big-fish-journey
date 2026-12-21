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

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const USED = new Set(FISH.flatMap((f) => Object.keys(f.weights).map((spot) => `${f.area} ${spot}`)));

/** その場所の魚の表に無い位置の種類は、岸と同じにする */
export function usedSpot(area: AreaId, spot: SpotKind): SpotKind {
  return USED.has(`${area} ${spot}`) ? spot : 'shore';
}

/** 水面から底までの深さ（負は陸） */
export function waterDepth(area: AreaId, spot: SpotKind, x: number): number {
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
  return depth;
}

/** 底の画面の y */
export function floorY(area: AreaId, spot: SpotKind, x: number): number {
  return SHORES[area].surfaceY + waterDepth(area, spot, x);
}

/** 魚の中心（世界の座標）。half は影の高さの半分 */
export function fishPos(area: AreaId, spot: SpotKind, depth: number, half: number): Vec2 {
  const { surfaceY, distance, rise } = SHORES[area];
  const x = CATCH_X + distance * depth;
  const k = Math.min(1, depth / rise);
  const y = surfaceY + 12 + k * (waterDepth(area, spot, x) - half - 14);
  return { x, y: Math.min(y, floorY(area, spot, x) - half) };
}

/** 画面の左端の x。背景のドットがずれないように 2 の倍数にそろえる */
export function cameraX(area: AreaId, fishX: number, big = false): number {
  const x = clamp(fishX - FISH_SCREEN_X + (big ? BIG_SHIFT : 0), 0, SHORES[area].width - LOGICAL_W);
  return Math.floor(x / 2) * 2;
}

/** 水ぎわから始まりまでの急さ（水の通り道は除く） */
export function steepness(area: AreaId): number {
  const { waterlineX, distance, channel } = SHORES[area];
  const end = CATCH_X + distance;
  let max = 0;
  for (let x = waterlineX; x <= end; x++) {
    if (channel && x >= channel[0] && x <= channel[1]) continue;
    max = Math.max(max, waterDepth(area, 'shore', x));
  }
  return max / (end - waterlineX);
}
