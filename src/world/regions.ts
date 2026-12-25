// 地図の区画。陸と、船で行く海の場所は、1 枚の地図の離れた所に置く。画面は区画の端で止め、隣の区画を映さない。

import type { WorldMap } from './map';

/** マスの単位の四角 */
export type Region = { x: number; y: number; w: number; h: number };

export const REGIONS: Region[] = [
  { x: 0, y: 0, w: 84, h: 133 }, // 陸
  { x: 0, y: 133, w: 24, h: 44 }, // おき
  { x: 24, y: 133, w: 36, h: 44 }, // さんごのうみ
  { x: 60, y: 133, w: 24, h: 44 }, // しんかい
];

/** マス (x, y) の入っている区画。どれにも入らなければ 1 つ目 */
export function regionAt(x: number, y: number, regions: Region[] = REGIONS): Region {
  return regions.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? regions[0]!;
}

/** 区画の外を地図の外と同じに見せた地図。絵を選ぶときに使い、離れた区画のマスで端の絵が変わらないようにする */
export function regionMap(map: WorldMap, r: Region): WorldMap {
  const inside = (x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  return {
    width: map.width,
    height: map.height,
    tile: (x, y) => (inside(x, y) ? map.tile(x, y) : null),
    glyph: (x, y) => (inside(x, y) ? map.glyph(x, y) : ''),
  };
}
