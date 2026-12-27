import { describe, expect, test } from 'vitest';
import { AREA_ORDER, CLEAR_AREAS } from '../data/areas';
import { FISH, LEGEND } from '../data/fish';
import { emptySave } from '../save/save';
import {
  areaCounts, bigFishOf, bigThreshold, bigsLeft, isAllCleared, isAreaOpen, isBigAvailable, isCleared, nextScene, openedArea, regularFishOf,
} from './progress';

describe('お祝い', () => {
  const bigs = (areas: typeof AREA_ORDER) => Object.fromEntries(areas.map((a) => [bigFishOf(a).id, 1]));

  test('10 か所の大物を 1 匹でも釣っていなければ、全部は釣っていない', () => {
    expect(isAllCleared(bigs(AREA_ORDER))).toBe(true);
    for (const area of AREA_ORDER) expect(isAllCleared(bigs(AREA_ORDER.filter((a) => a !== area))), area).toBe(false);
  });

  test('6 か所 → 10 か所 → 結び の順で、見たものは出ない', () => {
    const seen = (caught: Record<string, number>, ...flags: ('clearSeen' | 'allClearSeen' | 'legendSeen')[]) =>
      nextScene({ ...emptySave(), caught, ...Object.fromEntries(flags.map((f) => [f, true])) });
    const [six, all] = [bigs(CLEAR_AREAS), bigs(AREA_ORDER)];
    const legend = { ...all, [LEGEND.id]: 1 };
    const [walk, ending] = [{ to: 'walk' }, { to: 'ending' }];
    const clear = (arg: string) => ({ to: 'clear', arg });
    expect(seen({})).toEqual(walk);
    expect(seen(six)).toEqual(clear('six'));
    expect(seen(six, 'clearSeen')).toEqual(walk);
    expect(seen(all)).toEqual(clear('six'));
    expect(seen(all, 'clearSeen')).toEqual(clear('all'));
    expect(seen(all, 'clearSeen', 'allClearSeen')).toEqual(walk);
    expect(seen(legend)).toEqual(clear('six'));
    expect(seen(legend, 'clearSeen')).toEqual(clear('all'));
    expect(seen(legend, 'clearSeen', 'allClearSeen')).toEqual(ending);
    expect(seen(legend, 'clearSeen', 'allClearSeen', 'legendSeen')).toEqual(walk);
  });
});

describe('openedArea（釣った魚を見せると開く場所）', () => {
  const big = (i: number) => bigFishOf(AREA_ORDER[i]!);
  test('大物をはじめて釣ると、見せれば開く場所が返る', () => {
    expect(openedArea(big(0), true)).toBe('brook');
    expect(bigFishOf('rocky').id).toBe('kue');
    expect(openedArea(bigFishOf('rocky'), true)).toBe('port');
    expect(bigFishOf('port').id).toBe('tachiuo');
    expect(openedArea(bigFishOf('port'), true)).toBe('offshore');
    expect(bigFishOf('offshore').id).toBe('kuromaguro');
    expect(openedArea(bigFishOf('offshore'), true)).toBe('coral');
    expect(bigFishOf('coral').id).toBe('meganemochinouo');
    expect(openedArea(bigFishOf('coral'), true)).toBe('deep');
  });
  test('最後の場所の大物は、つぎが無いので null', () => {
    expect(bigFishOf('deep').id).toBe('daiouika');
    expect(openedArea(bigFishOf('deep'), true)).toBeNull();
    expect(openedArea(big(AREA_ORDER.length - 1), true)).toBeNull();
  });
  test('同じ大物の 2 回目と、大物でない魚は null', () => {
    expect(openedArea(big(0), false)).toBeNull();
    expect(openedArea(regularFishOf(AREA_ORDER[0]!)[0]!, true)).toBeNull();
  });
});

const caughtOf = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, 1]));
const regularIds = (area: Parameters<typeof regularFishOf>[0]) => regularFishOf(area).map((f) => f.id);

describe('大物が出る条件', () => {
  test('しきい値は、普通の魚の種類数の半分を切り上げ（pond は 9 種類で 5）', () => {
    for (const area of AREA_ORDER) expect(bigThreshold(area), area).toBe(Math.ceil(regularFishOf(area).length / 2));
    expect(regularFishOf('pond')).toHaveLength(9);
    expect(bigThreshold('pond')).toBe(5);
  });

  test('しきい値より 1 種類少ないと大物は出ず、しきい値の種類数で出る', () => {
    const ids = regularIds('pond');
    const n = bigThreshold('pond');
    expect(isBigAvailable('pond', caughtOf(ids.slice(0, n - 1)))).toBe(false);
    expect(isBigAvailable('pond', caughtOf(ids.slice(0, n)))).toBe(true);
  });

  test('bigsLeft は、大物が出るまでに足りない種類数。足りていれば 0', () => {
    const ids = regularIds('pond');
    const n = bigThreshold('pond');
    expect([0, 1, n - 1, n, n + 1].map((k) => bigsLeft('pond', caughtOf(ids.slice(0, k))))).toEqual([n, n - 1, 1, 0, 0]);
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
  test('pond は最初から、brook は pond の大物を見せたあと。釣っただけでは開かない', () => {
    const save = { ...emptySave(), caught: caughtOf([bigFishOf('pond').id]) };
    expect(isAreaOpen('pond', save.shown)).toBe(true);
    expect(isAreaOpen('brook', save.shown)).toBe(false);
    expect(isAreaOpen('brook', ['pond'])).toBe(true);
  });

  test('stream は brook の大物を見せるまで開かない', () => {
    expect(isAreaOpen('stream', ['pond'])).toBe(false);
    expect(isAreaOpen('stream', ['pond', 'brook'])).toBe(true);
  });

  test('かわ の大物を見せてあれば、かわ の魚が増えても けいりゅう は開いたまま（大物の影は釣り足せば戻る）', () => {
    // 魚を足す前のセーブ: かわ の普通の魚を当時のしきい値（3 種類）だけ釣り、大物も釣って見せた
    const before = caughtOf(['oikawa', 'kawamutsu', 'ayu', bigFishOf('brook').id]);
    expect(isAreaOpen('stream', ['pond', 'brook'])).toBe(true);
    expect(isBigAvailable('brook', before)).toBe(false);
    expect(isBigAvailable('brook', { ...before, ...caughtOf(['gigi']) })).toBe(true);
  });
});

describe('隠しボスは大物にも普通の魚にも数えない', () => {
  test('おき の大物はクロマグロのまま。普通の魚に入らず、釣っていなくても 10 か所のお祝いが出る', () => {
    expect(bigFishOf('offshore').id).toBe('kuromaguro');
    expect(regularFishOf('offshore')).not.toContain(LEGEND);
    expect(isAllCleared(caughtOf(AREA_ORDER.map((a) => bigFishOf(a).id)))).toBe(true);
    expect(openedArea(LEGEND, true)).toBeNull();
  });
  test('図鑑の数は、釣ったあとだけ 1 つ増える', () => {
    const before = areaCounts('offshore', {});
    expect(before.total).toBe(FISH.filter((f) => f.area === 'offshore').length - 1);
    expect(areaCounts('offshore', { [LEGEND.id]: 1 })).toEqual({ caught: 1, total: before.total + 1 });
  });
});

describe('クリア', () => {
  test('クリアは最初の 6 か所の大物で決まる', () => {
    expect(CLEAR_AREAS).toEqual(['pond', 'brook', 'stream', 'beach', 'tideflat', 'rocky']);
    const bigs = CLEAR_AREAS.map((a) => bigFishOf(a).id);
    for (const missing of bigs) expect(isCleared(caughtOf(bigs.filter((id) => id !== missing)))).toBe(false);
    expect(isCleared(caughtOf(bigs))).toBe(true);
    expect(isAreaOpen('port', CLEAR_AREAS)).toBe(true);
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
