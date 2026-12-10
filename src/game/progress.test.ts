import { describe, expect, test } from 'vitest';
import { AREA_ORDER } from '../data/areas';
import { FISH } from '../data/fish';
import {
  areaCounts, bigFishOf, bigThreshold, isAreaOpen, isBigAvailable, isCleared, regularFishOf,
} from './progress';

const caughtOf = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, 1]));
const regularIds = (area: Parameters<typeof regularFishOf>[0]) => regularFishOf(area).map((f) => f.id);

describe('大物が出る条件', () => {
  test('普通の魚 3 種類の場所のしきい値は 2（1.5 を切り上げ）', () => {
    expect(bigThreshold('pond')).toBe(2);
  });

  test('普通の魚を 1 種類釣っても出ず、2 種類で出る', () => {
    const [a, b] = regularIds('pond');
    expect(isBigAvailable('pond', caughtOf([a!]))).toBe(false);
    expect(isBigAvailable('pond', caughtOf([a!, b!]))).toBe(true);
  });

  test('珍しい魚は普通の魚の数に入らない', () => {
    const rare = FISH.find((f) => f.rare && f.area === 'stream')!;
    const [a] = regularIds('stream');
    expect(isBigAvailable('stream', caughtOf([rare.id, a!]))).toBe(false);
  });

  test('同じ魚を何匹釣っても 1 種類', () => {
    const [a] = regularIds('pond');
    expect(isBigAvailable('pond', { [a!]: 10 })).toBe(false);
  });

  test('大物は普通の魚に入らない', () => {
    const [a] = regularIds('pond');
    expect(isBigAvailable('pond', caughtOf([a!, bigFishOf('pond').id]))).toBe(false);
  });
});

describe('開く場所', () => {
  test('pond は最初から、brook は pond の大物を釣ったあと', () => {
    expect(isAreaOpen('pond', {})).toBe(true);
    expect(isAreaOpen('brook', {})).toBe(false);
    expect(isAreaOpen('brook', caughtOf([bigFishOf('pond').id]))).toBe(true);
  });

  test('stream は brook の大物まで開かない', () => {
    expect(isAreaOpen('stream', caughtOf([bigFishOf('pond').id]))).toBe(false);
    expect(isAreaOpen('stream', caughtOf([bigFishOf('brook').id]))).toBe(true);
  });
});

describe('クリア', () => {
  test('6 匹の大物を全部釣ったときだけ true', () => {
    const bigs = AREA_ORDER.map((a) => bigFishOf(a).id);
    expect(isCleared(caughtOf(bigs.slice(0, 5)))).toBe(false);
    expect(isCleared(caughtOf(bigs))).toBe(true);
  });
});

describe('areaCounts（図鑑の進み具合）', () => {
  test('大物・珍しい魚も含めたその場所の全種類で数える', () => {
    const streamAll = FISH.filter((f) => f.area === 'stream');
    expect(areaCounts('stream', {})).toEqual({ caught: 0, total: streamAll.length });
    expect(areaCounts('stream', caughtOf(streamAll.map((f) => f.id)))).toEqual({
      caught: streamAll.length, total: streamAll.length,
    });
  });
});
