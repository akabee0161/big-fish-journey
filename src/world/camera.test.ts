import { describe, expect, test } from 'vitest';
import { cameraFor } from './camera';

const MAP_W = 768; // 48 マス × 16
const MAP_H = 1920; // 120 マス × 16

describe('cameraFor', () => {
  test('マップの真ん中では、主人公が画面の中央に来る', () => {
    expect(cameraFor({ x: 400, y: 900 }, MAP_W, MAP_H)).toEqual({ x: 400 - 135, y: 900 - 240 });
  });

  test('左上の隅では { 0, 0 }（マップの外を映さない）', () => {
    expect(cameraFor({ x: 8, y: 8 }, MAP_W, MAP_H)).toEqual({ x: 0, y: 0 });
  });

  test('右下の隅では { mapW - 270, mapH - 480 }', () => {
    expect(cameraFor({ x: MAP_W - 8, y: MAP_H - 8 }, MAP_W, MAP_H)).toEqual({ x: MAP_W - 270, y: MAP_H - 480 });
  });

  test('マップが画面より小さければ { 0, 0 }', () => {
    expect(cameraFor({ x: 50, y: 50 }, 100, 100)).toEqual({ x: 0, y: 0 });
  });
});
