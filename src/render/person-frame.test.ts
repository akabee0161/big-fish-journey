import { describe, expect, test } from 'vitest';
import type { AreaId } from '../core/types';
import { AREAS } from '../data/areas';
import { personFrame, standingOrder } from './person-frame';

describe('頼む人のコマ', () => {
  test('コマは 500 ミリ秒ごとに 0 と 1 を繰り返す', () => {
    expect([0, 499, 500, 999, 1000, 3_600_500].map(personFrame)).toEqual([0, 0, 1, 1, 0, 1]);
  });
});

describe('描く順', () => {
  const y = AREAS.pond.requester.y;
  const names = (playerY: number, open: AreaId[]) =>
    standingOrder(playerY, open).map((s) => (s.kind === 'player' ? 'player' : s.area));

  test('主人公が後ろなら頼む人が手前', () => expect(names(y - 1, ['pond'])).toEqual(['player', 'pond']));
  test('歩いている途中の位置でも同じ', () => expect(names(y - 0.1, ['pond'])).toEqual(['player', 'pond']));
  test('主人公が前か真横なら主人公が手前', () => {
    expect(names(y + 1, ['pond'])).toEqual(['pond', 'player']);
    expect(names(y, ['pond'])).toEqual(['pond', 'player']);
  });
  test('開いていない場所の人は入らない', () => expect(names(y, [])).toEqual(['player']));
});
