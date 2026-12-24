import { describe, expect, test } from 'vitest';
import { AREA_ORDER } from '../data/areas';
import { FISH } from '../data/fish';
import { LOGICAL_W } from '../render/viewport';
import { CELL_H, CELL_W, PROGRESS_W, VIEW, clampScroll, isTap, layoutZukan, progressMark } from './zukan-layout';

describe('layoutZukan', () => {
  const layout = layoutZukan();

  test('全部の魚がちょうど 1 回ずつ並ぶ', () => {
    const ids = layout.sections.flatMap((s) => s.cells.map((c) => c.fish.id));
    expect(ids.sort()).toEqual(FISH.map((f) => f.id).sort());
  });

  test('場所は開く順に並び、その場所の魚だけが入る', () => {
    expect(layout.sections.map((s) => s.area)).toEqual(AREA_ORDER);
    for (const s of layout.sections) for (const c of s.cells) expect(c.fish.area).toBe(s.area);
  });

  test('場所の中は、普通の魚・珍しい魚・大物の順', () => {
    for (const s of layout.sections) {
      const rank = (f: { big: boolean; rare: boolean }) => (f.big ? 2 : f.rare ? 1 : 0);
      const ranks = s.cells.map((c) => rank(c.fish));
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    }
  });

  test('枠は画面の幅に収まり、重ならず、全体の高さに収まる', () => {
    const boxes = layout.sections.flatMap((s) => s.cells);
    for (const c of boxes) {
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + CELL_W).toBeLessThanOrEqual(LOGICAL_W);
      expect(c.y + CELL_H).toBeLessThanOrEqual(layout.contentH);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlap = a.x < b.x + CELL_W && b.x < a.x + CELL_W && a.y < b.y + CELL_H && b.y < a.y + CELL_H;
        expect(overlap, `${a.fish.id} と ${b.fish.id}`).toBe(false);
      }
    }
  });

  test('画面に収まらないので、縦にスクロールする', () => {
    expect(layout.contentH).toBeGreaterThan(VIEW.h);
  });

  test('押せる枠は指で押せる大きさ（論理 24px 以上）', () => {
    expect(CELL_W).toBeGreaterThanOrEqual(24);
    expect(CELL_H).toBeGreaterThanOrEqual(24);
  });
});

describe('progressMark', () => {
  test('どの場所の魚の印も、その場所の幅に収まり、隣の印と離れている', () => {
    AREA_ORDER.forEach((area, i) => {
      const marks = FISH.filter((f) => f.area === area).map((_, k) => progressMark(i, k));
      for (const m of marks) {
        expect(m.x, area).toBeGreaterThanOrEqual(i * PROGRESS_W);
        expect(m.x + m.w, area).toBeLessThan((i + 1) * PROGRESS_W);
      }
      marks.slice(1).forEach((m, k) => expect(m.x, area).toBeGreaterThan(marks[k]!.x + marks[k]!.w));
    });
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
