import { describe, expect, test } from 'vitest';
import { bigFishOf } from '../game/progress';
import { loadWorld } from './map';
import { findPath, nearestWalkable } from './path';

const mk = (terrain: string[], areas?: string[]) =>
  loadWorld({ terrain, areas: areas ?? terrain.map((r) => '0'.repeat(r.length)) });

describe('findPath', () => {
  test('壁を回り込む道を返す（出発点を含まず、到着点を含む）', () => {
    const m = mk(['.....', '.TTT.', '.....']);
    const p = findPath(m, { x: 0, y: 1 }, { x: 4, y: 1 }, {});
    expect(p).not.toBeNull();
    expect(p!).toHaveLength(6);
    expect(p![p!.length - 1]).toEqual({ x: 4, y: 1 });
    // 1 歩ずつ上下左右にだけ動く
    let prev = { x: 0, y: 1 };
    for (const c of p!) {
      expect(Math.abs(c.x - prev.x) + Math.abs(c.y - prev.y)).toBe(1);
      prev = c;
    }
  });

  test('同じマスへは空の道', () => {
    const m = mk(['...']);
    expect(findPath(m, { x: 1, y: 0 }, { x: 1, y: 0 }, {})).toEqual([]);
  });

  test('歩けない所・行けない所は null', () => {
    const m = mk(['..T..', '..T..', '..T..']);
    expect(findPath(m, { x: 0, y: 0 }, { x: 4, y: 0 }, {})).toBeNull();
    expect(findPath(m, { x: 0, y: 0 }, { x: 2, y: 0 }, {})).toBeNull();
  });

  test('閉じた門は通れず、開いた門は通れる', () => {
    const m = mk(['..g..'], ['00200']);
    expect(findPath(m, { x: 0, y: 0 }, { x: 4, y: 0 }, {})).toBeNull();
    const open = { [bigFishOf('pond').id]: 1 };
    expect(findPath(m, { x: 0, y: 0 }, { x: 4, y: 0 }, open)).toHaveLength(4);
  });
});

describe('nearestWalkable', () => {
  test('歩いて行けるマスのうち、目標にいちばん近いもの', () => {
    const m = mk(['...~~~~']);
    expect(nearestWalkable(m, { x: 0, y: 0 }, { x: 6, y: 0 }, {})).toEqual({ x: 2, y: 0 });
  });
  test('壁の向こうは選ばない', () => {
    const m = mk(['..T..']);
    expect(nearestWalkable(m, { x: 0, y: 0 }, { x: 4, y: 0 }, {})).toEqual({ x: 1, y: 0 });
  });
  test('出発点が歩けなければ null', () => {
    const m = mk(['.T.']);
    expect(nearestWalkable(m, { x: 1, y: 0 }, { x: 2, y: 0 }, {})).toBeNull();
  });
});
