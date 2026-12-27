import type { AreaId, Fish } from '../core/types';
import { AREA_ORDER } from '../data/areas';
import { FISH } from '../data/fish';
import { LOGICAL_W } from '../render/viewport';

/** 上の帯（本の絵と ×）と、その下の空き */
export const HEADER_H = 50;
/** 魚が並ぶ見える範囲（論理座標）。上は帯と進み具合 */
export const VIEW = { y: 118, h: 362 };
export const CELL_W = 120;
export const CELL_H = 56;
const COL_X = [10, 140];
/** 横幅いっぱいのマス（隠しボス） */
const WIDE_W = 250;
const ROW_GAP = 4;
const SECTION_HEAD = 24;
const SECTION_GAP = 8;

export type ZukanCell = { fish: Fish; x: number; y: number; w: number };
export type ZukanSection = { area: AreaId; headerY: number; cells: ZukanCell[] };

const rank = (f: Fish) => (f.legend ? 3 : f.big ? 2 : f.rare ? 1 : 0);

/**
 * 全部の魚を、場所ごとに 2 列で並べた位置（内容の座標。見える範囲の上端が 0）。
 * 隠しボスは、釣ったあとだけ、その場所の最後の行に横幅いっぱいの 1 マスで並べる
 */
export function layoutZukan(caught: Record<string, number>): { sections: ZukanSection[]; contentH: number } {
  let y = 0;
  const sections: ZukanSection[] = [];
  for (const area of AREA_ORDER) {
    const fish = FISH.filter((f) => f.area === area && (!f.legend || (caught[f.id] ?? 0) > 0)).sort((a, b) => rank(a) - rank(b));
    const headerY = y;
    let slot = 0; // つぎに置くマスの番号（左右 2 つで 1 行）
    const cells = fish.map((f) => {
      if (f.legend) slot = Math.ceil(slot / 2) * 2; // 行の頭から
      const cell = {
        fish: f,
        x: COL_X[slot % 2]!,
        y: headerY + SECTION_HEAD + Math.floor(slot / 2) * (CELL_H + ROW_GAP),
        w: f.legend ? WIDE_W : CELL_W,
      };
      slot += f.legend ? 2 : 1;
      return cell;
    });
    const rows = Math.ceil(slot / 2);
    y = headerY + SECTION_HEAD + rows * (CELL_H + ROW_GAP) + SECTION_GAP;
    sections.push({ area, headerY, cells });
  }
  return { sections, contentH: y };
}

export const SECTION_HEAD_H = SECTION_HEAD;

/** 上の進み具合の、1 段に並べる場所の数。2 段で 10 か所まで置ける */
const PROGRESS_COLS = 5;
/** 上の進み具合の、1 場所分の枠の大きさ */
export const PROGRESS_W = LOGICAL_W / PROGRESS_COLS;
export const PROGRESS_H = 32;

/** 上の進み具合の、場所の枠（番号 0〜4 が上の段、5〜9 が下の段） */
export function progressCell(areaIndex: number): { x: number; y: number; w: number; h: number } {
  const x = (areaIndex % PROGRESS_COLS) * PROGRESS_W;
  const y = HEADER_H + Math.floor(areaIndex / PROGRESS_COLS) * PROGRESS_H;
  return { x, y, w: PROGRESS_W, h: PROGRESS_H };
}

/** 上の進み具合の、魚の印の位置（場所の番号と、その場所の中の魚の番号）。12 匹いる場所でも、隣の場所の印と重ならない幅にする */
export function progressMark(areaIndex: number, fishIndex: number): { x: number; y: number; w: number; h: number } {
  const c = progressCell(areaIndex);
  return { x: c.x + 4 + fishIndex * 4, y: c.y + 24, w: 3, h: 6 };
}

/** 上の進み具合の、押した位置の場所の番号。場所の無い所は null */
export function progressAt(x: number, y: number, areaCount: number): number | null {
  for (let i = 0; i < areaCount; i++) {
    const c = progressCell(i);
    if (x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h) return i;
  }
  return null;
}

/** 一覧の、押した所の魚。x・y は画面の座標。マスの間と、一覧の見える範囲の外は null */
export function cellAt(sections: ZukanSection[], x: number, y: number, scroll: number): Fish | null {
  if (y < VIEW.y || y >= VIEW.y + VIEW.h) return null;
  const cy = y - VIEW.y + scroll;
  const cell = sections.flatMap((s) => s.cells)
    .find((c) => x >= c.x && x < c.x + c.w && cy >= c.y && cy < c.y + CELL_H);
  return cell?.fish ?? null;
}

export function clampScroll(scroll: number, contentH: number, viewH: number): number {
  return Math.min(Math.max(scroll, 0), Math.max(0, contentH - viewH));
}

/** 指が動いた距離（px。縦も横も）が小さければ、ドラッグでなくタップ */
export function isTap(startX: number, startY: number, endX: number, endY: number): boolean {
  return Math.hypot(endX - startX, endY - startY) < 8;
}
