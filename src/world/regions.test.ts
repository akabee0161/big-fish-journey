import { describe, expect, test } from 'vitest';
import { REGIONS, regionAt, type Region } from './regions';

const land: Region = { x: 0, y: 0, w: 84, h: 133 };
const sea: Region = { x: 0, y: 133, w: 24, h: 44 };

describe('regionAt（画面を止める区画）', () => {
  test('マスの入っている区画が返る', () => {
    expect(regionAt(5, 132, [land, sea])).toEqual(land);
    expect(regionAt(5, 133, [land, sea])).toEqual(sea);
    expect(regionAt(23, 176, [land, sea])).toEqual(sea);
  });
  test('どれにも入らなければ 1 つ目', () => {
    expect(regionAt(24, 140, [land, sea])).toEqual(land);
    expect(regionAt(-1, -1)).toEqual(REGIONS[0]);
  });
});
