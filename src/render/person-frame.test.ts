import { describe, expect, test } from 'vitest';
import type { AreaId } from '../core/types';
import { AREAS } from '../data/areas';
import { personFrame, standingOrder } from './person-frame';
import type { Stand } from './stand-art';

describe('頼む人のコマ', () => {
  const row0 = (cols: number[]) => cols.map((col) => ({ row: 0, col }));

  test('止まっている間は、500 ミリ秒ごとに 0 列目と 1 列目を繰り返す。動きを省けば止まっている', () => {
    const times = [0, 499, 500, 999, 1000, 3_600_500];
    expect(times.map((t) => personFrame(t))).toEqual(row0([0, 0, 1, 1, 0, 1]));
    expect(times.map((t) => personFrame(t, { kind: 'stand' }))).toEqual(row0([0, 0, 1, 1, 0, 1]));
  });
  test('木づちをふるう間は、2 列目（上げた）と 3 列目（下ろした）を 220 ミリ秒ごとに繰り返す', () => {
    expect([0, 219, 220, 439, 440, 880_220].map((t) => personFrame(t, { kind: 'hammer' }))).toEqual(row0([2, 2, 3, 3, 2, 3]));
  });
  test.each([['down', 1], ['up', 2], ['left', 3], ['right', 4]] as const)('%s へ歩く間は、%i 行目の 4 コマを 150 ミリ秒ごとに繰り返す', (dir, row) => {
    expect([0, 149, 150, 300, 450, 599, 600].map((t) => personFrame(t, { kind: 'walk', dir })))
      .toEqual([0, 0, 1, 2, 3, 3, 0].map((col) => ({ row, col })));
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
