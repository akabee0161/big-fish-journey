import { describe, expect, test } from 'vitest';
import { seededRng } from '../core/rng';
import { AREAS, AREA_ORDER } from '../data/areas';
import { FISH } from '../data/fish';
import worldJson from '../data/world.json';
import { CAST_RANGE } from '../world/cast';
import { loadWorld } from '../world/map';
import { reachable } from '../world/path';
import { BIG_CHANCE, BIG_RANGE, pickFish } from './pick';
import { bigFishOf, bigThreshold, regularFishOf } from './progress';

const NONE = { caught: {}, shown: [] };
/** 大物が出る条件を満たした pond の記録 */
const pondReady = { caught: Object.fromEntries(regularFishOf('pond').slice(0, bigThreshold('pond')).map((f) => [f.id, 1])), shown: [] };
const far = { x: 0, y: 0 };

describe('pickFish', () => {
  test('大物の割合は 60%、範囲は 2 マス', () => {
    expect([BIG_CHANCE, BIG_RANGE]).toEqual([0.6, 2]);
  });

  test('重みが deep と weed だけの魚は、shore に投げても選ばれない', () => {
    const rng = seededRng(1);
    for (let i = 0; i < 2000; i++) {
      expect(pickFish('pond', 'shore', far, NONE, rng).id).not.toBe('namazu');
    }
  });

  test('2 万回の抽選で、どの魚の出る割合も、重みの割合から ±3% 以内（重み 0 の魚は出ない）', () => {
    // pond の deep の重み（fish.json から数える）
    const pool = FISH.filter((f) => f.area === 'pond' && !f.big);
    const total = pool.reduce((a, f) => a + (f.weights.deep ?? 0), 0);
    const rng = seededRng(42);
    const n = 20000;
    const count: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const id = pickFish('pond', 'deep', far, NONE, rng).id;
      count[id] = (count[id] ?? 0) + 1;
    }
    for (const f of pool) {
      const w = f.weights.deep ?? 0;
      if (w === 0) expect(count[f.id] ?? 0, f.id).toBe(0);
      else expect(Math.abs((count[f.id] ?? 0) / n - w / total), f.id).toBeLessThan(0.03);
    }
  });

  test('別の場所の魚は選ばれない', () => {
    const rng = seededRng(3);
    for (const spot of ['shore', 'deep', 'weed', 'rock', 'current'] as const) {
      for (let i = 0; i < 300; i++) expect(pickFish('stream', spot, far, NONE, rng).area).toBe('stream');
    }
  });

  test('大物は抽選に入らない（bigSpot の外では出ない）', () => {
    const rng = seededRng(5);
    for (let i = 0; i < 2000; i++) expect(pickFish('pond', 'weed', far, pondReady, rng).big).toBe(false);
  });

  test('隠しボスは、どの位置の抽選にも出ない（重みの合計が 0 の位置も）', () => {
    const rng = seededRng(11);
    for (const spot of ['shore', 'deep', 'weed', 'rock', 'current'] as const) {
      for (let i = 0; i < 2000; i++) expect(pickFish('offshore', spot, far, NONE, rng).legend).toBeUndefined();
    }
  });

  test('重みの合計が 0 なら、大物以外から等しい確率で', () => {
    // pond の rock の重みを持つ魚は無い
    const rng = seededRng(9);
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const f = pickFish('pond', 'rock', far, NONE, rng);
      expect(f.big).toBe(false);
      seen.add(f.id);
    }
    expect(seen.size).toBe(FISH.filter((f) => f.area === 'pond' && !f.big).length);
  });

  describe('大物', () => {
    const spot = AREAS.pond.bigSpot;
    const big = bigFishOf('pond');

    test('まだ出ない状態では、bigSpot に投げても大物は出ない', () => {
      expect(pickFish('pond', 'deep', spot, NONE, () => 0).big).toBe(false);
    });

    test('出る状態で bigSpot に投げ、rng が 0.59 なら大物、0.6 なら大物でない', () => {
      expect(pickFish('pond', 'deep', spot, pondReady, () => 0.59).id).toBe(big.id);
      expect(pickFish('pond', 'deep', spot, pondReady, () => 0.6).big).toBe(false);
    });

    test('bigSpot から 2 マス以内（斜めも）なら対象', () => {
      const near = { x: spot.x + 2, y: spot.y + 2 };
      expect(pickFish('pond', 'deep', near, pondReady, () => 0.1).id).toBe(big.id);
    });

    test('bigSpot から 3 マス離れると大物は出ない', () => {
      const away = { x: spot.x + 3, y: spot.y };
      expect(pickFish('pond', 'deep', away, pondReady, () => 0).big).toBe(false);
    });

    test.each(AREA_ORDER)('%s の範囲の中に、投げられる水が 20 マス以上ある', (area) => {
      const world = loadWorld(worldJson);
      const { bigSpot, requester } = AREAS[area];
      const stands = [...reachable(world, requester, AREA_ORDER).keys()].map((k) => ({ x: k % world.width, y: Math.floor(k / world.width) }));
      let n = 0;
      for (let y = bigSpot.y - BIG_RANGE; y <= bigSpot.y + BIG_RANGE; y++) {
        for (let x = bigSpot.x - BIG_RANGE; x <= bigSpot.x + BIG_RANGE; x++) {
          const t = world.tile(x, y);
          if (t?.kind === 'water' && t.area === area && stands.some((s) => Math.hypot(s.x - x, s.y - y) <= CAST_RANGE)) n++;
        }
      }
      expect(n).toBeGreaterThanOrEqual(20);
    });
  });
});
