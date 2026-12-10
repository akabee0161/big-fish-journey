import { describe, expect, test } from 'vitest';
import { seededRng } from '../core/rng';
import { AREAS } from '../data/areas';
import { FISH } from '../data/fish';
import { BIG_CHANCE, pickFish } from './pick';
import { bigFishOf, regularFishOf } from './progress';

const NONE = {};
/** 大物が出る条件を満たした pond の記録 */
const pondReady = Object.fromEntries(regularFishOf('pond').slice(0, 2).map((f) => [f.id, 1]));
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

  test('1 万回の抽選で、重み 3 と 1 の魚がおよそ 3:1（±5%）', () => {
    // pond の deep: namazu 3、funa 1、medaka は 0
    const rng = seededRng(42);
    let namazu = 0;
    let funa = 0;
    for (let i = 0; i < 10000; i++) {
      const id = pickFish('pond', 'deep', far, NONE, rng).id;
      if (id === 'namazu') namazu++;
      else if (id === 'funa') funa++;
      else throw new Error(`重み 0 の魚が出た: ${id}`);
    }
    const share = namazu / (namazu + funa);
    expect(share).toBeGreaterThan(0.7);
    expect(share).toBeLessThan(0.8);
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
