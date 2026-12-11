import { describe, expect, test } from 'vitest';
import { seededRng } from '../core/rng';
import { AREAS } from '../data/areas';
import { FISH } from '../data/fish';
import { BIG_CHANCE, pickFish } from './pick';
import { bigFishOf, bigThreshold, regularFishOf } from './progress';

const NONE = {};
/** 大物が出る条件を満たした pond の記録 */
const pondReady = Object.fromEntries(regularFishOf('pond').slice(0, bigThreshold('pond')).map((f) => [f.id, 1]));
const far = { x: 0, y: 0 };

describe('pickFish', () => {
  test('BIG_CHANCE は 0.4', () => {
    expect(BIG_CHANCE).toBe(0.4);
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

    test('出る状態で bigSpot に投げ、rng が 0.39 なら大物、0.41 なら大物でない', () => {
      expect(pickFish('pond', 'deep', spot, pondReady, () => 0.39).id).toBe(big.id);
      expect(pickFish('pond', 'deep', spot, pondReady, () => 0.41).big).toBe(false);
    });

    test('bigSpot から 1 マス以内（斜めも）なら対象', () => {
      const near = { x: spot.x + 1, y: spot.y + 1 };
      expect(pickFish('pond', 'deep', near, pondReady, () => 0.1).id).toBe(big.id);
    });

    test('bigSpot から 2 マス離れると大物は出ない', () => {
      const away = { x: spot.x + 2, y: spot.y };
      expect(pickFish('pond', 'deep', away, pondReady, () => 0).big).toBe(false);
    });
  });
});
