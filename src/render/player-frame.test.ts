import { describe, expect, test } from 'vitest';
import {
  CAST_HIT_MS, CAST_WIND_MS, REEL_HAND, STAND_FRAME_MS, WALK_FRAME_MS, playerFrame, reelHandLevel, reelRodBase,
} from './player-frame';

describe('playerFrame', () => {
  test('待機の down は 0 行', () => expect(playerFrame('stand', 'down', 0, 0).row).toBe(0));
  test('歩きの right は 7 行', () => expect(playerFrame('walk', 'right', 0, 0).row).toBe(7));
  test('投げるの left は 10 行', () => expect(playerFrame('cast', 'left', 0, 0).row).toBe(10));
  test('待機は 2 列を行き来する', () => {
    expect(playerFrame('stand', 'down', 0, 0).col).toBe(0);
    expect(playerFrame('stand', 'down', STAND_FRAME_MS, 0).col).toBe(1);
    expect(playerFrame('stand', 'down', STAND_FRAME_MS * 2, 0).col).toBe(0);
  });
  test('歩きは 4 列を回る', () => {
    const cols = [0, 1, 2, 3, 4].map((i) => playerFrame('walk', 'up', i * WALK_FRAME_MS, 0).col);
    expect(cols).toEqual([0, 1, 2, 3, 0]);
  });
  test('投げるは 振りかぶる→投げる→待つ で、待つ（2 列）で止まる', () => {
    expect(playerFrame('cast', 'down', 0, 0).col).toBe(0);
    expect(playerFrame('cast', 'down', 0, CAST_WIND_MS).col).toBe(1);
    expect(playerFrame('cast', 'down', 0, CAST_WIND_MS + CAST_HIT_MS).col).toBe(2);
    expect(playerFrame('cast', 'down', 0, 10_000).col).toBe(2);
  });
  test('投げるのコマの進みは時刻でなく投げ始めからの時間で決まる', () => {
    expect(playerFrame('cast', 'down', 99_999, 0).col).toBe(0);
  });
});

test('reelRodBase は REEL_HAND を scale 倍した位置（足元は x=16・y=30）', () => {
  const b = reelRodBase(42, 150, 2);
  expect(b).toEqual({ x: 42 + (REEL_HAND.x - 16) * 2, y: 150 + (REEL_HAND.y - 30) * 2 });
});

describe('reelHandLevel（糸の張りで前の手を下げる段）', () => {
  test('ゆるいと 0、半分で 1、強く張ると 2', () => {
    expect(reelHandLevel(0)).toBe(0);
    expect(reelHandLevel(0.2)).toBe(0);
    expect(reelHandLevel(0.5)).toBe(1);
    expect(reelHandLevel(0.9)).toBe(2);
    expect(reelHandLevel(1)).toBe(2);
  });
  test('範囲の外でも 0〜2', () => {
    expect(reelHandLevel(-1)).toBe(0);
    expect(reelHandLevel(5)).toBe(2);
  });
});
