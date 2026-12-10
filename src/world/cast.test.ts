import { describe, expect, test } from 'vitest';
import { CAST_RANGE, findCastSpot } from './cast';
import { loadWorld } from './map';

const mk = (terrain: string[]) => loadWorld({ terrain, areas: terrain.map((r) => '0'.repeat(r.length)) });

describe('findCastSpot', () => {
  test('今の場所から届くなら、その場で投げる', () => {
    const m = mk(['...~~~~~~~~~~']);
    expect(findCastSpot(m, { x: 0, y: 0 }, { x: 4, y: 0 }, {})).toEqual({
      kind: 'cast', stand: { x: 0, y: 0 }, target: { x: 4, y: 0 },
    });
  });

  test('岸のそばの水を押すと、届く中でいちばん近い岸に立って投げる', () => {
    const m = mk(['...~~~~~~~~~~']);
    expect(findCastSpot(m, { x: 0, y: 0 }, { x: 7, y: 0 }, {})).toEqual({
      kind: 'cast', stand: { x: 2, y: 0 }, target: { x: 7, y: 0 },
    });
  });

  test('findCastSpot returns walk-only when no stand tile is in range', () => {
    const m = mk(['...~~~~~~~~~~']);
    expect(findCastSpot(m, { x: 0, y: 0 }, { x: 12, y: 0 }, {})).toEqual({ kind: 'walk', to: { x: 2, y: 0 } });
  });

  test('壁の向こうの岸には立たない', () => {
    const m = mk(['..T.~~~~~~~~~']);
    // 目標 (4,0) の岸 (3,0) は壁の向こうで行けない。行ける (0,0) からは 4 マスで届くので、そこから投げる
    expect(findCastSpot(m, { x: 0, y: 0 }, { x: 4, y: 0 }, {})).toEqual({
      kind: 'cast', stand: { x: 0, y: 0 }, target: { x: 4, y: 0 },
    });
    // 届かない水なら、行ける中で最も近い (1,0) まで歩く
    expect(findCastSpot(m, { x: 0, y: 0 }, { x: 12, y: 0 }, {})).toEqual({ kind: 'walk', to: { x: 1, y: 0 } });
  });

  test('周りを壁で囲まれて、行ける所が無ければ null', () => {
    const m = mk(['.TT~~~~~~~~']);
    expect(findCastSpot(m, { x: 0, y: 0 }, { x: 10, y: 0 }, {})).toBeNull();
  });

  test('押したマスが水でなければ null', () => {
    const m = mk(['.....~']);
    expect(findCastSpot(m, { x: 0, y: 0 }, { x: 2, y: 0 }, {})).toBeNull();
  });

  test('出発点が歩けなければ null', () => {
    const m = mk(['T..~~~']);
    expect(findCastSpot(m, { x: 0, y: 0 }, { x: 3, y: 0 }, {})).toBeNull();
  });

  test('CAST_RANGE は 5', () => {
    expect(CAST_RANGE).toBe(5);
  });
});
