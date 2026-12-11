import { describe, expect, it } from 'vitest';
import { fishScale, fishSprite, spriteNameFromUrl, type FishView } from './fish-sprites';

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
