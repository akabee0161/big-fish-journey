import { describe, expect, test } from 'vitest';
import { computeViewport, screenToLogical } from './viewport';

describe('viewport', () => {
  test('ちょうど 2 倍の画面では余白が無い', () => {
    expect(computeViewport(540, 960)).toEqual({ scale: 2, offsetX: 0, offsetY: 0 });
  });
  test('横に広い画面では左右に余白が出る', () => {
    expect(computeViewport(1000, 960)).toEqual({ scale: 2, offsetX: 230, offsetY: 0 });
  });
  test('画面の中央は論理座標の中央', () => {
    expect(screenToLogical(computeViewport(540, 960), 270, 480)).toEqual({ x: 135, y: 240 });
  });
});
