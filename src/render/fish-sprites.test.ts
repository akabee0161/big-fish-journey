import { describe, expect, it } from 'vitest';
import {
  FRAME_MS, STILL_FRAME, fishFrame, fishScale, fishSprite, frameSize, headColumn, sheetRect, spriteNameFromUrl,
  type FishView,
} from './fish-sprites';

const VIEWS: FishView[] = ['caught', 'zukan', 'reel', 'bubble', 'clear'];
const EXPECTED: Record<FishView, [number, number]> = {
  caught: [4, 3],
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
    expect(FRAME_MS).toBe(120);
    expect([0, 120, 240, 360].map((t) => fishFrame(t).frame)).toEqual([0, 1, 2, 3]);
    expect(fishFrame(119).frame).toBe(0);
  });

  it('口は 4 コマを閉じて 1 周、伸ばして 1 周（1 周おきに切り替える）', () => {
    expect(fishFrame(0).mouth).toBe(false);
    expect(fishFrame(479).mouth).toBe(false);
    expect(fishFrame(480)).toEqual({ frame: 0, mouth: true });
    expect(fishFrame(959).mouth).toBe(true);
    expect(fishFrame(960)).toEqual({ frame: 0, mouth: false });
  });

  it('止まった 1 コマは c3（3 コマめ・口を閉じる）', () => {
    expect(STILL_FRAME).toEqual({ frame: 2, mouth: false });
  });
});

describe('sheetRect', () => {
  it('シートは 4 列 × 2 段。上の段が口を閉じる、下の段が伸ばす', () => {
    expect(sheetRect(32, 16, { frame: 2, mouth: false })).toEqual({ sx: 64, sy: 0, w: 32, h: 16 });
    expect(sheetRect(32, 16, { frame: 1, mouth: true })).toEqual({ sx: 32, sy: 16, w: 32, h: 16 });
    expect(sheetRect(48, 24, { frame: 3, mouth: true })).toEqual({ sx: 144, sy: 24, w: 48, h: 24 });
  });

  it('シートの大きさから 1 コマの大きさを出す', () => {
    expect(frameSize(128, 32)).toEqual({ w: 32, h: 16 });
    expect(frameSize(192, 48)).toEqual({ w: 48, h: 24 });
  });
});

describe('headColumn', () => {
  it('止まった 1 コマ（c3）で、いちばん左の不透明な画素の列（糸を結ぶ頭の先）', () => {
    // 8×2 のシートを 4 列 × 2 段にした 2×1 のコマ。c3 は x=4〜5 の上の段
    const alpha = new Uint8ClampedArray(8 * 2 * 4);
    const set = (x: number, y: number) => { alpha[(y * 8 + x) * 4 + 3] = 255; };
    set(0, 0); // c1 の左（数えない）
    set(5, 0); // c3 の右の列
    set(4, 1); // o3 の左（下の段は数えない）
    expect(headColumn(alpha, 8, 2)).toBe(1);
  });

  it('c3 が透明なら 0', () => {
    expect(headColumn(new Uint8ClampedArray(8 * 2 * 4), 8, 2)).toBe(0);
  });
});
