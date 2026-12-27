import { describe, expect, test } from 'vitest';
import { AREA_ORDER } from '../data/areas';
import { FISH, LEGEND } from '../data/fish';
import { LOGICAL_W } from '../render/viewport';
import {
  CELL_H,
  CELL_W,
  HEADER_H,
  PROGRESS_H,
  PROGRESS_W,
  VIEW,
  cellAt,
  clampScroll,
  isTap,
  layoutZukan,
  progressAt,
  progressCell,
  progressMark,
} from './zukan-layout';

describe('layoutZukan', () => {
  const layout = layoutZukan({ [LEGEND.id]: 1 });

  test('全部の魚がちょうど 1 回ずつ並ぶ', () => {
    const ids = layout.sections.flatMap((s) => s.cells.map((c) => c.fish.id));
    expect(ids.sort()).toEqual(FISH.map((f) => f.id).sort());
  });

  test('場所は開く順に並び、その場所の魚だけが入る', () => {
    expect(layout.sections.map((s) => s.area)).toEqual(AREA_ORDER);
    for (const s of layout.sections) for (const c of s.cells) expect(c.fish.area).toBe(s.area);
  });

  test('場所の中は、普通の魚・珍しい魚・大物・隠しボスの順', () => {
    for (const s of layout.sections) {
      const rank = (f: { big: boolean; rare: boolean; legend?: boolean }) => (f.legend ? 3 : f.big ? 2 : f.rare ? 1 : 0);
      const ranks = s.cells.map((c) => rank(c.fish));
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    }
  });

  test('枠は画面の幅に収まり、重ならず、全体の高さに収まる', () => {
    const boxes = layout.sections.flatMap((s) => s.cells);
    for (const c of boxes) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(LOGICAL_W);
      expect(c.y + CELL_H).toBeLessThanOrEqual(layout.contentH);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + CELL_H && b.y < a.y + CELL_H;
        expect(overlap, `${a.fish.id} と ${b.fish.id}`).toBe(false);
      }
    }
  });

  test('隠しボスは、釣るまでマスが無い。ほかのマスの位置は、釣っても おき より前は変わらない', () => {
    const before = layoutZukan({});
    const ids = before.sections.flatMap((s) => s.cells.map((c) => c.fish.id));
    expect(ids).toHaveLength(FISH.length - 1);
    expect(ids).not.toContain(LEGEND.id);
    const i = before.sections.findIndex((s) => s.area === 'offshore');
    expect(layout.sections.slice(0, i)).toEqual(before.sections.slice(0, i));
    expect(layout.sections[i]!.cells.slice(0, -1)).toEqual(before.sections[i]!.cells);
  });

  test('隠しボスは、おき の最後の行に、横幅いっぱいの 1 マスで並ぶ', () => {
    const cells = layout.sections.find((s) => s.area === 'offshore')!.cells;
    const last = cells[cells.length - 1]!;
    expect(last).toMatchObject({ fish: LEGEND, x: 10, w: 250 });
    expect(cells.filter((c) => c.y === last.y)).toHaveLength(1);
  });

  test('画面に収まらないので、縦にスクロールする', () => {
    expect(layout.contentH).toBeGreaterThan(VIEW.h);
  });

  test('押せる枠は指で押せる大きさ（論理 24px 以上）', () => {
    expect(CELL_W).toBeGreaterThanOrEqual(24);
    expect(CELL_H).toBeGreaterThanOrEqual(24);
  });
});

/** 場所は 5 か所 × 2 段まで置く */
const PLACES = Array.from({ length: 10 }, (_, i) => i);

describe('progressCell', () => {
  test('10 か所の枠が画面の幅と一覧の上に収まり、重ならない', () => {
    const cells = PLACES.map((i) => progressCell(i));
    for (const c of cells) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(LOGICAL_W);
      expect(c.y).toBeGreaterThanOrEqual(0);
      expect(c.y + c.h).toBeLessThanOrEqual(VIEW.y);
    }
    cells.forEach((a, i) => {
      for (const b of cells.slice(i + 1)) {
        expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
      }
    });
  });
});

describe('progressMark', () => {
  test('12 匹いる場所でも、印がその場所の枠に収まり、隣の印と離れている', () => {
    for (const i of PLACES) {
      const c = progressCell(i);
      const marks = Array.from({ length: 12 }, (_, k) => progressMark(i, k));
      for (const m of marks) {
        expect(m.x).toBeGreaterThanOrEqual(c.x);
        expect(m.x + m.w).toBeLessThan(c.x + c.w);
        expect(m.y).toBeGreaterThanOrEqual(c.y);
        expect(m.y + m.h).toBeLessThanOrEqual(c.y + c.h);
      }
      marks.slice(1).forEach((m, k) => expect(m.x).toBeGreaterThan(marks[k]!.x + marks[k]!.w));
    }
  });
});

describe('progressAt', () => {
  test('上の帯の中は、場所ではない', () => {
    expect(progressAt(10, HEADER_H - 1, 10)).toBeNull();
  });

  test('枠の左上の角は、その場所', () => {
    for (const i of PLACES) {
      const c = progressCell(i);
      expect(progressAt(c.x, c.y, 10)).toBe(i);
    }
  });

  test('右端の外は、隣の場所', () => {
    const c = progressCell(1);
    expect(progressAt(c.x + c.w - 0.5, c.y, 10)).toBe(1);
    expect(progressAt(c.x + c.w, c.y, 10)).toBe(2);
  });

  test('上の段と下の段の境目は、下の段の 1 か所だけ', () => {
    expect(progressAt(10, progressCell(0).y + PROGRESS_H - 0.5, 10)).toBe(0);
    expect(progressAt(10, progressCell(0).y + PROGRESS_H, 10)).toBe(5);
  });

  test('場所の数を超えた枠と、枠の外は null', () => {
    const empty = progressCell(6);
    expect(progressAt(empty.x, empty.y, 6)).toBeNull();
    expect(progressAt(-1, progressCell(0).y, 10)).toBeNull();
    expect(progressAt(PROGRESS_W * 5, progressCell(0).y, 10)).toBeNull();
    expect(progressAt(10, progressCell(0).y + PROGRESS_H * 2, 10)).toBeNull();
  });
});

describe('cellAt', () => {
  const { sections, contentH } = layoutZukan({ [LEGEND.id]: 1 });
  const cells = sections.flatMap((s) => s.cells);
  const first = cells[0]!;
  const last = cells[cells.length - 1]!;
  /** スクロールが scroll のとき、マスの左上から dx・dy の所を押す */
  const at = (cell: typeof first, scroll: number, dx = CELL_W / 2, dy = CELL_H / 2) =>
    cellAt(sections, cell.x + dx, VIEW.y + cell.y - scroll + dy, scroll);

  test('1 匹目', () => expect(at(first, 0)).toBe(first.fish));
  test('横幅いっぱいのマスは、右の端まで押せる', () => {
    const wide = cells.find((c) => c.fish === LEGEND)!;
    expect(at(wide, wide.y - 100, 249)).toBe(LEGEND);
    expect(at(wide, wide.y - 100, 250)).toBeNull();
  });
  test('いちばん下までスクロールした、最後の魚', () => {
    expect(at(last, clampScroll(contentH, contentH, VIEW.h))).toBe(last.fish);
  });
  test('途中までスクロールした魚。同じ所を押しても、スクロールで別の魚になる', () => {
    const cell = cells[20]!;
    expect(at(cell, cell.y - 100)).toBe(cell.fish);
    expect(cellAt(sections, cell.x + 5, VIEW.y + 105, 0)).not.toBe(cell.fish);
  });
  test('マスの端はそのマス、マスとマスの間は null', () => {
    expect(at(first, 0, 0, 0)).toBe(first.fish);
    expect(at(first, 0, CELL_W - 1, CELL_H - 1)).toBe(first.fish);
    expect(at(first, 0, CELL_W, 5)).toBeNull();
    expect(at(first, 0, 5, CELL_H)).toBeNull();
  });
  test('一覧の見える範囲の外（上の進み具合・画面の下）は、下に魚があっても null', () => {
    const cell = cells[20]!;
    expect(at(cell, cell.y + 30, 5, 29)).toBeNull(); // 上の端の 1 ドット上
    expect(at(cell, cell.y + 30, 5, 30)).toBe(cell.fish);
    expect(at(cell, cell.y + 30 - VIEW.h, 5, 29)).toBe(cell.fish); // 下の端
    expect(at(cell, cell.y + 30 - VIEW.h, 5, 30)).toBeNull();
  });
});

describe('clampScroll', () => {
  test('0 から 全体 − 見える高さ の間に収める', () => {
    expect(clampScroll(-30, 1000, 400)).toBe(0);
    expect(clampScroll(200, 1000, 400)).toBe(200);
    expect(clampScroll(900, 1000, 400)).toBe(600);
  });
  test('全体が見える高さより小さければ 0', () => {
    expect(clampScroll(50, 300, 400)).toBe(0);
  });
});

describe('isTap', () => {
  test('ほとんど動かなければタップ、大きく動けばドラッグ', () => {
    expect(isTap(30, 100, 30, 103)).toBe(true);
    expect(isTap(30, 100, 30, 140)).toBe(false);
    expect(isTap(30, 100, 180, 100)).toBe(false); // 横のスワイプ
  });
});
