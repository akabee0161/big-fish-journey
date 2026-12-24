import { describe, expect, test } from 'vitest';
import { AREA_ORDER, AREAS } from '../data/areas';
import { LOGICAL_H, LOGICAL_W, TILE } from '../render/viewport';
import worldJson from '../data/world.json';
import { cameraFor } from './camera';
import { loadWorld } from './map';
import { regionAt } from './regions';

describe('頼む人と話したとき、ヒントの印（bigSpot）が画面に映る', () => {
  const world = loadWorld(worldJson);
  for (const area of AREA_ORDER) {
    test(area, () => {
      const r = AREAS[area].requester;
      const s = AREAS[area].bigSpot;
      const cam = cameraFor({ x: (r.x + 0.5) * TILE, y: (r.y + 0.5) * TILE }, regionAt(r.x, r.y));
      const sx = (s.x + 0.5) * TILE - cam.x;
      const sy = (s.y + 0.5) * TILE - cam.y;
      expect(sx).toBeGreaterThanOrEqual(4);
      expect(sx).toBeLessThanOrEqual(LOGICAL_W - 4);
      expect(sy).toBeGreaterThanOrEqual(4);
      expect(sy).toBeLessThanOrEqual(LOGICAL_H - 4);
    });
  }
});
