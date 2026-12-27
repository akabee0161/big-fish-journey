import { describe, expect, it } from 'vitest';
import {
  FRAME_MS, STILL_FRAME, fishFrame, fishScale, fishSprite, sheetLayout, headPoint, sheetRect, spriteNameFromUrl,
  type FishView,
} from './fish-sprites';

const VIEWS: FishView[] = ['caught', 'detail', 'zukan', 'reel', 'bubble', 'clear'];
const EXPECTED: Record<FishView, [number, number]> = {
  caught: [4, 3],
  detail: [4, 3],
  zukan: [1, 1],
  reel: [2, 2],
  bubble: [2, 2],
  clear: [1, 1],
};

describe('fishScale', () => {
  it('どの画面でも整数（にじまない）', () => {
    for (const view of VIEWS) {
      for (const big of [false, true]) expect(Number.isInteger(fishScale(view, { big }))).toBe(true);
    }
  });

  it('画面ごとの値は決まりどおり（釣れた画面は普通 4・大物 3）', () => {
    for (const view of VIEWS) {
      expect(fishScale(view, { big: false })).toBe(EXPECTED[view][0]);
      expect(fishScale(view, { big: true })).toBe(EXPECTED[view][1]);
    }
  });
});

describe('fishScale: 魚ごとの caughtScale', () => {
  it('釣れた画面と図鑑の詳しい画面だけに効き、ほかの画面は変わらない', () => {
    for (const view of VIEWS) {
      expect(fishScale(view, { big: false, caughtScale: 3 })).toBe(view === 'caught' || view === 'detail' ? 3 : EXPECTED[view][0]);
    }
  });
});

describe('fishScale: 隠しボス（80×40）', () => {
  it('釣れた画面は 3 倍で横 240、図鑑の詳しい画面は枠（横 230）に収まる 2 倍、吹き出しは 1 倍', () => {
    const legend = { big: false, legend: true };
    expect(VIEWS.map((v) => fishScale(v, legend))).toEqual([3, 2, 1, 2, 1, 1]);
  });
});

describe('spriteNameFromUrl', () => {
  it('ファイル名から拡張子とクエリを除く', () => {
    expect(spriteNameFromUrl('/assets/fish/funa.png')).toBe('funa');
    expect(spriteNameFromUrl('/assets/fish/funa-2.png?v=1')).toBe('funa-2');
    expect(spriteNameFromUrl('/play/big-fish-journey/assets/funa-3a1b2c.png')).toBe('funa-3a1b2c');
  });
});

describe('fishSprite', () => {
  it('読み込む前・無い魚は null', () => {
    expect(fishSprite('存在しない')).toBeNull();
  });
});

describe('fishFrame', () => {
  it('1 コマ 120ms で 4 コマを順に返す（見せるページの「ふつう」と同じ）', () => {
    expect(FRAME_MS[4]).toBe(120);
    expect([0, 120, 240, 360].map((t) => fishFrame(t, 4).frame)).toEqual([0, 1, 2, 3]);
    expect(fishFrame(119, 4).frame).toBe(0);
  });

  it('口は 4 コマを閉じて 1 周、伸ばして 1 周（1 周おきに切り替える）', () => {
    expect(fishFrame(0, 4).mouth).toBe(false);
    expect(fishFrame(479, 4).mouth).toBe(false);
    expect(fishFrame(480, 4)).toEqual({ frame: 0, mouth: true });
    expect(fishFrame(959, 4).mouth).toBe(true);
    expect(fishFrame(960, 4)).toEqual({ frame: 0, mouth: false });
  });

  it('12 コマの魚は 1 コマ 150ms。12 コマを泳いで 1 周、口を開いて 1 周', () => {
    expect(FRAME_MS[12]).toBe(150);
    expect(fishFrame(149, 12)).toEqual({ frame: 0, mouth: false });
    expect(fishFrame(1799, 12)).toEqual({ frame: 11, mouth: false });
    expect(fishFrame(1800, 12)).toEqual({ frame: 0, mouth: true });
    expect(fishFrame(3600, 12)).toEqual({ frame: 0, mouth: false });
  });

  it('止まった 1 コマは c3（3 コマめ・口を閉じる）', () => {
    expect(STILL_FRAME).toEqual({ frame: 2, mouth: false });
  });
});

describe('sheetRect', () => {
  it('シートは 2 段。上の段が口を閉じる、下の段が伸ばす', () => {
    expect(sheetRect(32, 16, { frame: 2, mouth: false })).toEqual({ sx: 64, sy: 0, w: 32, h: 16 });
    expect(sheetRect(32, 16, { frame: 1, mouth: true })).toEqual({ sx: 32, sy: 16, w: 32, h: 16 });
    expect(sheetRect(48, 24, { frame: 3, mouth: true })).toEqual({ sx: 144, sy: 24, w: 48, h: 24 });
  });

  it('シートの大きさから 1 コマの大きさと列の数を出す（1 コマは横が縦の 2 倍）', () => {
    expect(sheetLayout(128, 32)).toEqual({ w: 32, h: 16, columns: 4 });
    expect(sheetLayout(192, 48)).toEqual({ w: 48, h: 24, columns: 4 });
    expect(sheetLayout(384, 32)).toEqual({ w: 32, h: 16, columns: 12 });
    expect(sheetLayout(576, 48)).toEqual({ w: 48, h: 24, columns: 12 });
    expect(sheetLayout(960, 80)).toEqual({ w: 80, h: 40, columns: 12 });
  });

  it('縦に長い魚の 24×24 のコマは、横と縦が同じ', () => {
    expect(sheetLayout(288, 48)).toEqual({ w: 24, h: 24, columns: 12 });
  });

  it('列の数が 4 でも 12 でもないシートは受け付けない', () => {
    expect(() => sheetLayout(160, 32)).toThrow('160×32');
    expect(() => sheetLayout(130, 32)).toThrow();
    expect(() => sheetLayout(0, 0)).toThrow();
    expect(() => sheetLayout(192, 32)).toThrow(); // 正方形のコマは 24×24 だけ（16×16 の 12 列は無い）
  });
});

describe('headPoint', () => {
  it('止まった 1 コマ（c3）で、いちばん左の不透明な画素（糸を結ぶ頭の先）', () => {
    // 8×2 のシートを 4 列 × 2 段にした 2×1 のコマ。c3 は x=4〜5 の上の段
    const alpha = new Uint8ClampedArray(8 * 2 * 4);
    const set = (x: number, y: number) => { alpha[(y * 8 + x) * 4 + 3] = 255; };
    set(0, 0); // c1 の左（数えない）
    set(5, 0); // c3 の右の列
    set(4, 1); // o3 の左（下の段は数えない）
    expect(headPoint(alpha, 8, 2)).toEqual({ x: 1, y: 0 });
  });

  it('左端の列の画素が中心の高さに無くても、その列の、中心にいちばん近い画素を返す', () => {
    // 64×16 のシートの 16×8 のコマ（中心は y=4）。c3 は x=32〜47
    const alpha = new Uint8ClampedArray(64 * 16 * 4);
    const set = (x: number, y: number) => { alpha[(y * 64 + x) * 4 + 3] = 255; };
    set(33, 6);
    set(33, 7); // 左端の列は低い所だけ（テナガエビのはさみ）
    set(36, 4); // 中心の高さの画素は、もっと右
    expect(headPoint(alpha, 64, 16)).toEqual({ x: 1, y: 6 });
    set(33, 1); // 上にもあるが、中心から遠い
    expect(headPoint(alpha, 64, 16)).toEqual({ x: 1, y: 6 });
    set(33, 4);
    expect(headPoint(alpha, 64, 16)).toEqual({ x: 1, y: 4 });
  });

  it('c3 が透明なら、左端の中心', () => {
    expect(headPoint(new Uint8ClampedArray(64 * 16 * 4), 64, 16)).toEqual({ x: 0, y: 4 });
  });
});
