import { expect, test } from 'vitest';
import { AREA_ORDER } from '../data/areas';
import worldJson from '../data/world.json';
import { isWalkable, loadWorld } from '../world/map';
import { AREA_MARKS } from './area-marks';

test('10 か所すべてに、互いに違う印がある', () => {
  expect(Object.keys(AREA_MARKS).sort()).toEqual([...AREA_ORDER].sort());
  expect(new Set(AREA_ORDER.map((a) => AREA_MARKS[a].fill)).size).toBe(10);
});

test('歩けるマスは、必ずどれかの場所に入っている（札が空にならない）', () => {
  const map = loadWorld(worldJson);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (isWalkable(map, x, y, AREA_ORDER)) expect(map.tile(x, y)?.area, `${x},${y}`).not.toBeNull();
    }
  }
});
