import { describe, expect, test } from 'vitest';
import { fitFont, fitFontSize } from './fit-text';

/** 1 文字が文字の大きさと同じ幅（カタカナ）の測り方 */
const widthOf = (chars: number) => (px: number) => chars * px;

describe('fitFontSize', () => {
  test('基本の大きさで収まるなら、基本の大きさのまま', () => {
    expect(fitFontSize(widthOf(4), 40, 250)).toBe(40);
    expect(fitFontSize(widthOf(6), 40, 250)).toBe(40);
  });

  test('収まらないなら、収まる最大の整数の大きさにする', () => {
    // 9 文字 × 27 = 243 ≤ 250、9 × 28 = 252 > 250
    expect(fitFontSize(widthOf(9), 40, 250)).toBe(27);
  });

  test('小さくしすぎず、下限で止める', () => {
    expect(fitFontSize(widthOf(100), 40, 250, 8)).toBe(8);
  });

  test('幅がちょうど収まる大きさは、そのまま使える', () => {
    expect(fitFontSize(widthOf(5), 50, 250)).toBe(50);
  });
});

describe('fitFont', () => {
  test('何もしない描画先（図鑑の詳細を開いている間の一覧）でも落ちず、基本の大きさになる', () => {
    const noop = new Proxy({}, { get: () => () => {}, set: () => true }) as unknown as CanvasRenderingContext2D;
    expect(fitFont(noop, 'オオサンショウウオ', 14, 52)).toBe(14);
  });
});
