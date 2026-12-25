import { describe, expect, test } from 'vitest';
import { cameraFor } from './camera';

const LAND = { x: 0, y: 0, w: 48, h: 120 };
const MAP_W = LAND.w * 16;
const MAP_H = LAND.h * 16;

describe('cameraFor', () => {
  test('区画の真ん中では、主人公が画面の中央に来る', () => {
    expect(cameraFor({ x: 400, y: 900 }, LAND)).toEqual({ x: 400 - 135, y: 900 - 240 });
  });

  test('左上の隅では { 0, 0 }（区画の外を映さない）', () => {
    expect(cameraFor({ x: 8, y: 8 }, LAND)).toEqual({ x: 0, y: 0 });
  });

  test('右下の隅では、区画の右下に合わせる', () => {
    expect(cameraFor({ x: MAP_W - 8, y: MAP_H - 8 }, LAND)).toEqual({ x: MAP_W - 270, y: MAP_H - 480 });
  });

  test('区画が画面より小さければ、区画の左上に合わせる', () => {
    expect(cameraFor({ x: 50, y: 50 }, { x: 0, y: 0, w: 6, h: 6 })).toEqual({ x: 0, y: 0 });
    expect(cameraFor({ x: 200, y: 200 }, { x: 10, y: 10, w: 6, h: 6 })).toEqual({ x: 160, y: 160 });
  });

  test('画面は区画の端で止まる', () => {
    const sea = { x: 0, y: 133, w: 24, h: 44 };
    expect(cameraFor({ x: 8, y: 134 * 16 }, sea)).toEqual({ x: 0, y: 133 * 16 });
    expect(cameraFor({ x: 23 * 16, y: 176 * 16 }, sea)).toEqual({ x: 24 * 16 - 270, y: 177 * 16 - 480 });
  });
});
