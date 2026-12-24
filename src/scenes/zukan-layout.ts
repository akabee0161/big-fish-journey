import type { AreaId, Fish } from '../core/types';
import { AREA_ORDER } from '../data/areas';
import { FISH } from '../data/fish';
import { LOGICAL_W } from '../render/viewport';

/** 魚が並ぶ見える範囲（論理座標）。上は進み具合、下は「もどる」 */
export const VIEW = { y: 56, h: 384 };
export const CELL_W = 120;
export const CELL_H = 56;
const COL_X = [10, 140];
const ROW_GAP = 4;
const SECTION_HEAD = 24;
const SECTION_GAP = 8;

export type ZukanCell = { fish: Fish; x: number; y: number };
export type ZukanSection = { area: AreaId; headerY: number; cells: ZukanCell[] };

const rank = (f: Fish) => (f.big ? 2 : f.rare ? 1 : 0);

/** 全部の魚を、場所ごとに 2 列で並べた位置（内容の座標。見える範囲の上端が 0） */
export function layoutZukan(): { sections: ZukanSection[]; contentH: number } {
  let y = 0;
  const sections: ZukanSection[] = [];
  for (const area of AREA_ORDER) {
    const fish = FISH.filter((f) => f.area === area).sort((a, b) => rank(a) - rank(b));
    const headerY = y;
    const cells = fish.map((f, i) => ({
      fish: f,
      x: COL_X[i % 2]!,
      y: headerY + SECTION_HEAD + Math.floor(i / 2) * (CELL_H + ROW_GAP),
    }));
    const rows = Math.ceil(fish.length / 2);
    y = headerY + SECTION_HEAD + rows * (CELL_H + ROW_GAP) + SECTION_GAP;
    sections.push({ area, headerY, cells });
  }
  return { sections, contentH: y };
}

export const SECTION_HEAD_H = SECTION_HEAD;

/** 上の進み具合の、1 場所分の幅 */
export const PROGRESS_W = LOGICAL_W / AREA_ORDER.length;

/** 上の進み具合の、魚の印の位置（場所の番号と、その場所の中の魚の番号）。10 匹いる場所でも、隣の場所の印と重ならない幅にする */
export function progressMark(areaIndex: number, fishIndex: number): { x: number; y: number; w: number; h: number } {
  return { x: areaIndex * PROGRESS_W + 4 + fishIndex * 4, y: 24, w: 3, h: 6 };
}

export function clampScroll(scroll: number, contentH: number, viewH: number): number {
  return Math.min(Math.max(scroll, 0), Math.max(0, contentH - viewH));
}

/** 指が動いた距離（px。縦も横も）が小さければ、ドラッグでなくタップ */
export function isTap(startX: number, startY: number, endX: number, endY: number): boolean {
  return Math.hypot(endX - startX, endY - startY) < 8;
}
