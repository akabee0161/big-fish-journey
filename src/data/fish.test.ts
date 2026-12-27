import { describe, expect, test } from 'vitest';
import { seededRng } from '../core/rng';
import { AREA_ORDER, AREAS } from './areas';
import { loadWorld } from '../world/map';
import worldJson from './world.json';
import type { AreaId, SpotKind } from '../core/types';
import { FISH, LEGEND, fishById, validateFish } from './fish';

/** 場所ごとに、地図にある水の位置の種類（world.json から数える） */
function spotsOfAreas(): Record<AreaId, Set<SpotKind>> {
  const map = loadWorld(worldJson);
  const out = Object.fromEntries(AREA_ORDER.map((a) => [a, new Set<SpotKind>()])) as Record<AreaId, Set<SpotKind>>;
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const t = map.tile(x, y);
      if (t && t.kind === 'water' && t.spot && t.area) out[t.area].add(t.spot);
    }
  }
  return out;
}

describe('FISH（実在の魚、出どころは docs/fish-table.md）', () => {
  test('92 種類で、ID も名前も重ならない', () => {
    expect(FISH).toHaveLength(92);
    expect(new Set(FISH.map((f) => f.id)).size).toBe(FISH.length);
    expect(new Set(FISH.map((f) => f.name)).size).toBe(FISH.length);
  });

  test('場所ごとに大物はちょうど 1 匹、普通の魚は 5〜10 種類', () => {
    for (const area of AREA_ORDER) {
      const inArea = FISH.filter((f) => f.area === area);
      expect(inArea.filter((f) => f.big), area).toHaveLength(1);
      const regular = inArea.filter((f) => !f.big && !f.rare && !f.legend).length;
      expect(regular, area).toBeGreaterThanOrEqual(5);
      expect(regular, area).toBeLessThanOrEqual(10);
    }
  });

  test('隠しボスはジンベエザメ 1 匹だけで、おき にいる。大物・珍しい魚には数えず、どの位置の抽選にも出ない', () => {
    expect(FISH.filter((f) => f.legend)).toEqual([LEGEND]);
    expect(LEGEND).toMatchObject({ id: 'jinbeizame', area: 'offshore', big: false, rare: false, weights: {} });
  });

  test('珍しい魚は各場所にちょうど 1 種類（全体で 10 種類）', () => {
    for (const area of AREA_ORDER) {
      expect(FISH.filter((f) => f.area === area && f.rare), area).toHaveLength(1);
    }
    expect(FISH.filter((f) => f.rare)).toHaveLength(10);
  });

  test('大物でない魚の重みの位置の種類は、その場所の地図にあるものだけ', () => {
    const spots = spotsOfAreas();
    for (const f of FISH.filter((x) => !x.big)) {
      for (const k of Object.keys(f.weights)) {
        expect(spots[f.area].has(k as SpotKind), `${f.id} の ${k}`).toBe(true);
      }
    }
  });

  test('地図にある位置の種類は、どれも普通の魚の重みの合計が 0 より大きい', () => {
    const spots = spotsOfAreas();
    for (const area of AREA_ORDER) {
      const regular = FISH.filter((f) => f.area === area && !f.big && !f.rare);
      for (const k of spots[area]) {
        const total = regular.reduce((a, f) => a + (f.weights[k] ?? 0), 0);
        expect(total, `${area} の ${k}`).toBeGreaterThan(0);
      }
    }
  });

  test('珍しい魚は、重みのある位置でも、出る割合が 15% 以下（普通の魚より、はっきり出にくい）', () => {
    for (const f of FISH.filter((x) => x.rare)) {
      for (const [k, w] of Object.entries(f.weights) as [SpotKind, number][]) {
        const total = FISH.filter((x) => x.area === f.area && !x.big).reduce((a, x) => a + (x.weights[k] ?? 0), 0);
        expect(w / total, `${f.id} の ${k}`).toBeLessThanOrEqual(0.15);
      }
    }
  });

  test('大物でも隠しボスでもない魚は、どれか 1 つの位置の重みが 0 より大きい', () => {
    for (const f of FISH.filter((x) => !x.big && !x.legend)) {
      const total = Object.values(f.weights).reduce((a, b) => a + (b ?? 0), 0);
      expect(total, f.id).toBeGreaterThan(0);
    }
  });

  test('名前はカタカナと長音符だけ', () => {
    for (const f of FISH) expect(f.name, f.id).toMatch(/^[ァ-ヶー]+$/);
  });

  test('頼む魚は普通の魚。最初の場所（pond）は pond の魚、ほかは別の場所の魚', () => {
    // pond の大物を釣るまで、ほかの場所は開かない（requests.test.ts の「頼む魚は大物の前に釣れる」）
    for (const a of AREA_ORDER) {
      const want = fishById(AREAS[a].requester.wantFishId)!;
      if (a === 'pond') expect(want.area, a).toBe('pond');
      else expect(want.area, a).not.toBe(a);
      expect(want.big || want.rare, a).toBe(false);
    }
  });

  test('強さの値が範囲に収まっている', () => {
    for (const f of FISH) {
      expect(f.fight.strength, f.id).toBeGreaterThanOrEqual(0);
      expect(f.fight.strength, f.id).toBeLessThanOrEqual(1);
    }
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
  test('caughtScale は無くてもよく、あれば残す。1〜4 の整数だけ', () => {
    const base = FISH.find((f) => !f.big)!;
    expect(validateFish([{ ...base, caughtScale: 3 }])[0]!.caughtScale).toBe(3);
    expect('caughtScale' in validateFish([{ ...base }])[0]!).toBe(false);
    for (const bad of [0, 2.5, 5, '3', null]) {
      expect(() => validateFish([{ ...base, caughtScale: bad }])).toThrowError(/caughtScale/);
    }
  });

  test('legend は無くてもよく、あれば true だけ', () => {
    const base = FISH.find((f) => !f.big && !f.legend)!;
    expect(validateFish([{ ...base, legend: true }])[0]!.legend).toBe(true);
    expect('legend' in validateFish([{ ...base }])[0]!).toBe(false);
    for (const bad of [false, 1, 'true', null]) expect(() => validateFish([{ ...base, legend: bad }])).toThrowError(/legend/);
  });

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
