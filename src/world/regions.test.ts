import { describe, expect, test } from 'vitest';
import { AREA_ORDER } from '../data/areas';
import worldJson from '../data/world.json';
import { bigFishOf } from '../game/progress';
import { LOGICAL_H, LOGICAL_W, TILE } from '../render/viewport';
import { cameraFor } from './camera';
import { loadWorld } from './map';
import { REGIONS, regionAt, type Region } from './regions';
import { reachableBySea } from './sail';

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

describe('本物の地図の区画', () => {
  const world = loadWorld(worldJson);

  test('区画は、陸と船で行く 3 か所の 4 つで、重ならず、地図の中にある', () => {
    expect(REGIONS).toHaveLength(4);
    REGIONS.forEach((a, i) => {
      expect(a.x >= 0 && a.y >= 0 && a.x + a.w <= world.width && a.y + a.h <= world.height, `${i}`).toBe(true);
      for (const b of REGIONS.slice(i + 1)) {
        expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
      }
    });
  });

  test('行けるどのマスに立っても、画面の中に別の区画のマスが入らない', () => {
    const cells = reachableBySea(world, Object.fromEntries(AREA_ORDER.map((id) => [bigFishOf(id).id, 1])));
    const seen = new Set<Region>();
    for (const k of cells) {
      const x = k % world.width;
      const y = Math.floor(k / world.width);
      const r = regionAt(x, y);
      seen.add(r);
      const cam = cameraFor({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE }, r);
      const inside = cam.x >= r.x * TILE && cam.y >= r.y * TILE
        && cam.x + LOGICAL_W <= (r.x + r.w) * TILE && cam.y + LOGICAL_H <= (r.y + r.h) * TILE;
      if (!inside) expect.fail(`${x},${y}`);
    }
    expect(seen.size).toBe(REGIONS.length); // どの区画にも行ける
  });
});
