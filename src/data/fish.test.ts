import { describe, expect, test } from 'vitest';
import { seededRng } from '../core/rng';
import { AREA_ORDER, AREAS } from './areas';
import { FISH, fishById, validateFish } from './fish';

describe('FISH（仮の魚）', () => {
  test('26 種類で、ID は重ならない', () => {
    expect(FISH).toHaveLength(26);
    expect(new Set(FISH.map((f) => f.id)).size).toBe(26);
  });

  test('場所ごとに大物はちょうど 1 匹、普通の魚は 3 種類', () => {
    for (const area of AREA_ORDER) {
      const inArea = FISH.filter((f) => f.area === area);
      expect(inArea.filter((f) => f.big)).toHaveLength(1);
      expect(inArea.filter((f) => !f.big && !f.rare)).toHaveLength(3);
    }
  });

  test('珍しい魚は stream と tideflat に 1 種類ずつ', () => {
    const rare = FISH.filter((f) => f.rare);
    expect(rare.map((f) => f.area).sort()).toEqual(['stream', 'tideflat']);
  });

  test('大物でない魚は、どれか 1 つの位置の重みが 0 より大きい', () => {
    for (const f of FISH.filter((x) => !x.big)) {
      const total = Object.values(f.weights).reduce((a, b) => a + (b ?? 0), 0);
      expect(total, f.id).toBeGreaterThan(0);
    }
  });

  test('名前はカタカナと長音符だけ', () => {
    for (const f of FISH) expect(f.name, f.id).toMatch(/^[ァ-ヶー]+$/);
  });

  test('暴れ方の値が範囲に収まっている', () => {
    for (const f of FISH) {
      expect(f.fight.strength).toBeGreaterThanOrEqual(0);
      expect(f.fight.strength).toBeLessThanOrEqual(1);
      expect(f.fight.interval[0]).toBeLessThanOrEqual(f.fight.interval[1]);
      expect(f.fight.duration[0]).toBeLessThanOrEqual(f.fight.duration[1]);
      expect(f.fight.reelSpeed).toBeGreaterThan(0);
    }
  });

  test('reelSpeed は 0.8 以上（暴れていないとき、押し続けても張りが 1 に届く前に釣れる）', () => {
    // 暴れていないとき、張りは毎秒 0.10 ずつ上がり、水底から上がるのに 1 / (0.14 × reelSpeed) 秒かかる。
    // reelSpeed が 0.71 未満だと、押し続けるだけで糸が切れる
    for (const f of FISH) expect(f.fight.reelSpeed, f.id).toBeGreaterThanOrEqual(0.8);
  });

  test('fishById は ID で引ける', () => {
    expect(fishById(FISH[0]!.id)).toBe(FISH[0]);
    expect(fishById('nothing')).toBeUndefined();
  });

  test('頼む人が頼む魚は存在する', () => {
    for (const a of AREA_ORDER) expect(fishById(AREAS[a].requester.wantFishId), a).toBeDefined();
  });
});

describe('validateFish', () => {
  test("{ id: 'x' } は魚の ID と欠けた欄の名前を含む Error を投げる", () => {
    expect(() => validateFish([{ id: 'x' }])).toThrowError(/x.*name/s);
  });
  test('配列でなければ Error', () => {
    expect(() => validateFish({})).toThrowError();
  });
});

describe('seededRng', () => {
  test('同じ種からは同じ列', () => {
    const a = seededRng(1);
    const b = seededRng(1);
    for (let i = 0; i < 5; i++) expect(a()).toBe(b());
  });
  test('0 以上 1 未満', () => {
    const r = seededRng(7);
    for (let i = 0; i < 100; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
