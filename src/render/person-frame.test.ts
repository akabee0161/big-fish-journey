import { describe, expect, test } from 'vitest';
import type { AreaId } from '../core/types';
import { AREAS } from '../data/areas';
import { personFrame, standingOrder } from './person-frame';
import type { Stand } from './stand-art';

describe('頼む人のコマ', () => {
  test('コマは 500 ミリ秒ごとに 0 と 1 を繰り返す', () => {
    expect([0, 499, 500, 999, 1000, 3_600_500].map((t) => personFrame(t))).toEqual([0, 0, 1, 1, 0, 1]);
  });
  test('木づちをふるう間は、2（上げた）と 3（下ろした）を 220 ミリ秒ごとに繰り返す', () => {
    expect([0, 219, 220, 439, 440, 880_220].map((t) => personFrame(t, true))).toEqual([2, 2, 3, 3, 2, 3]);
  });
});

describe('描く順', () => {
  const y = AREAS.pond.requester.y;
  const names = (playerY: number, open: AreaId[]) =>
    standingOrder(playerY, open).map((s) => (s.kind === 'person' ? s.area : s.kind === 'stand' ? s.stand.art : s.kind));

  test('主人公が後ろなら頼む人が手前', () => expect(names(y - 1, ['pond'])).toEqual(['player', 'pond']));
  test('歩いている途中の位置でも同じ', () => expect(names(y - 0.1, ['pond'])).toEqual(['player', 'pond']));
  test('主人公が前か真横なら主人公が手前', () => {
    expect(names(y + 1, ['pond'])).toEqual(['pond', 'player']);
    expect(names(y, ['pond'])).toEqual(['pond', 'player']);
  });
  test('木や家は、足もとの行で人と並べる。同じ行なら 物・頼む人・主人公の順', () => {
    const at = (art: string, foot: number): Stand => ({ art, x: 0, y: foot, cols: 1, rows: 1, dx: 0, dy: 0, foot });
    const order = (playerY: number) => standingOrder(playerY, ['pond'], [at('front', y + 1), at('same', y), at('back', y - 1)])
      .map((s) => (s.kind === 'person' ? s.area : s.kind === 'stand' ? s.stand.art : s.kind));
    expect(order(y)).toEqual(['back', 'same', 'pond', 'player', 'front']);
    expect(order(y + 0.5)).toEqual(['back', 'same', 'pond', 'player', 'front']); // 木へ歩いている途中は、まだ木の後ろ
    expect(order(y + 1)).toEqual(['back', 'same', 'pond', 'front', 'player']);
  });
  test('大工も足もとの行で並べる。同じ行なら 頼む人・大工・主人公の順', () => {
    const order = (playerY: number, carpenterY: number) => standingOrder(playerY, ['pond'], [], { x: 0, y: carpenterY }).map((s) => s.kind);
    expect(order(y, y)).toEqual(['person', 'carpenter', 'player']);
    expect(order(y - 1, y + 1)).toEqual(['player', 'person', 'carpenter']);
    expect(order(y + 1, y - 1)).toEqual(['carpenter', 'person', 'player']);
  });
  test('開いていない場所の人は入らない', () => expect(names(y, [])).toEqual(['player']));
});
