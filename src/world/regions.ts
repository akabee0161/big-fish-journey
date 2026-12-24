// 地図の区画。陸と、船で行く海の場所は、1 枚の地図の離れた所に置く。画面は区画の端で止め、隣の区画を映さない。

/** マスの単位の四角 */
export type Region = { x: number; y: number; w: number; h: number };

export const REGIONS: Region[] = [
  { x: 0, y: 0, w: 84, h: 133 }, // 陸
  { x: 0, y: 133, w: 24, h: 44 }, // おき
];

/** マス (x, y) の入っている区画。どれにも入らなければ 1 つ目 */
export function regionAt(x: number, y: number, regions: Region[] = REGIONS): Region {
  return regions.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? regions[0]!;
}
