import { describe, expect, test } from 'vitest';
import type { Fish } from '../core/types';
import { fishById } from '../data/fish';
import { LEGEND } from '../data/fish';
import { bigFishOf } from './progress';
import { flickReel, foeOf, nextGap, rollLuck, runLength, startReel, stepReel, weaken } from './reel';
import type { Foe, ReelState, Run } from './reel';

const mid = () => 0.5;
const fishOf = (strength: number, kind: 'normal' | 'rare' | 'big' = 'normal'): Fish => ({
  ...fishById('funa')!,
  rare: kind === 'rare',
  big: kind === 'big',
  fight: { ...fishById('funa')!.fight, strength },
});
/** 引く力 1・針の外れない魚 */
const foe: Foe = { pull: 1, slip: 0, interval: [2, 2], window: 1.5 };
const base: ReelState = { depth: 0.5, tension: 0.5, run: null, nextRun: 5, cool: 0, result: 'playing' };
const run: Run = { need: 'up', left: 1, total: 1.5 };
const running: ReelState = { ...base, run };

test('隠しボスの強さは、大物と同じ', () => {
  expect(foeOf(LEGEND, 1.1, 2)).toEqual(foeOf(bigFishOf('offshore'), 1.1, 2));
});

describe('魚の強さ', () => {
  test('種類ごとの強さは表のとおり', () => {
    const normal = foeOf(fishOf(0.2), 1, 0);
    expect(normal.pull).toBeCloseTo(0.8 * 0.85, 10);
    expect(normal.slip).toBeCloseTo(0.0108 * 0.85, 10);
    expect(normal.interval).toEqual([1.6, 2.8]);
    expect(normal.window).toBe(1.8);

    const big = foeOf(fishOf(0.85, 'big'), 1, 0);
    expect(big.pull).toBeCloseTo(1.35, 10);
    expect(big.slip).toBeCloseTo(0.045, 10);
    expect(big.interval).toEqual([1.1, 1.9]);
    expect(big.window).toBe(1.3);

    const rare = foeOf(fishOf(0.7, 'rare'), 1, 0);
    expect(rare.pull).toBeCloseTo(1.15 * 1.15, 10);
    expect(rare.slip).toBeCloseTo(0.0315 * 1.15, 10);
    expect(rare.interval).toEqual([1.3, 2.3]);
    expect(rare.window).toBe(1.5);
  });

  test('運と弱まりは、引く力にも針の外れやすさにも掛かる', () => {
    const f = foeOf(fishOf(0.7), 1.2, 1);
    expect(f.pull).toBeCloseTo(0.8 * 1.2 * 1.15 * 0.85, 10);
    expect(f.slip).toBeCloseTo(0.0108 * 1.2 * 1.15 * 0.85, 10);
  });

  test('運は 0.75〜1.35', () => {
    expect(rollLuck(() => 0)).toBeCloseTo(0.75, 10);
    expect(rollLuck(mid)).toBeCloseTo(1.05, 10);
  });

  test('続けて逃げられるほど弱く、0.5 で止まる', () => {
    expect(weaken(0)).toBe(1);
    expect(weaken(1)).toBeCloseTo(0.85, 10);
    expect(weaken(2)).toBeCloseTo(0.7225, 10);
    expect(weaken(4)).toBeCloseTo(0.85 ** 4, 10);
    expect(weaken(5)).toBe(0.5);
    expect(weaken(20)).toBe(0.5);
  });
});

describe('走る間合い', () => {
  /** 並べた数を順に返す */
  const seq = (...values: number[]) => () => values.shift()!;
  const normal: Foe = { pull: 1, slip: 0, interval: [1.6, 2.8], window: 1.8 };

  test.each([
    ['続けざまの短い端', [0, 0], 0.2],
    ['続けざまの長い端', [0.29, 1], 0.45],
    ['ふつうの短い端', [0.3, 0], 0.7],
    ['ふつうの長い端', [0.79, 1], 1.35],
    ['長い休みの短い端', [0.8, 0], 1.5],
    ['長い休みの長い端', [0.99, 1], 2.3],
  ])('%s は平均 2.2 秒の決まった倍', (_, values, times) => {
    expect(nextGap(normal, seq(...values))).toBeCloseTo(2.2 * times, 10);
  });

  test('走る長さは、その魚の長さの 0.8〜1.3 倍', () => {
    expect(runLength(normal, () => 0)).toBeCloseTo(1.44, 10);
    expect(runLength(normal, () => 1)).toBeCloseTo(2.34, 10);
  });

  test('走り始めるとき、決まった長さだけ走る（乱数は 向き・長さ の順）', () => {
    const started = stepReel({ ...base, nextRun: 0.01 }, 0.05, normal, seq(0.5, 1)).run!;
    expect(started.need).toBe('up');
    expect(started.left).toBeCloseTo(2.34, 10);
    expect(started.total).toBe(started.left);
  });
});

describe('はじく', () => {
  test('始まりは距離 1・張りなしで、0.6〜2.8 秒後に走る', () => {
    expect(startReel(() => 0)).toEqual({ depth: 1, tension: 0, run: null, nextRun: 0.6, cool: 0, result: 'playing' });
    expect(startReel(() => 1).nextRun).toBeCloseTo(2.8, 10);
  });

  test('落ち着いている間に左へはじくと寄る', () => {
    const r = flickReel(startReel(mid), 'left', foe, mid);
    expect(r.state.depth).toBeCloseTo(0.962, 10);
    expect(r.state.tension).toBeCloseTo(0.05, 10);
    expect(r.hit).toBe('calm');
  });

  test('落ち着いている間に上・下へはじいても変わらない', () => {
    for (const dir of ['up', 'down'] as const) {
      expect(flickReel(base, dir, foe, mid)).toEqual({ state: base, hit: null });
    }
  });

  test('正しくはじくと大きく寄り、走るのをやめる', () => {
    const r = flickReel(running, 'up', foe, mid);
    expect(r.state.depth).toBeCloseTo(0.405, 10);
    expect(r.state.tension).toBeCloseTo(0.38, 10);
    expect(r.state.run).toBeNull();
    expect(r.state.nextRun).toBeCloseTo(nextGap(foe, mid), 10);
    expect(r.hit).toBe('good');
  });

  test('違う向きは張るだけ', () => {
    for (const dir of ['left', 'down'] as const) {
      const r = flickReel(running, dir, { ...foe, pull: 1.35 }, mid);
      expect(r.state.tension).toBeCloseTo(0.5 + 0.22 * 1.35, 10);
      expect(r.state.depth).toBe(0.5);
      expect(r.state.run).toEqual(run);
      expect(r.hit).toBe('wrong');
    }
  });

  test('はじいた後 0.22 秒は数えない', () => {
    let s = flickReel(base, 'left', foe, mid).state;
    expect(flickReel(s, 'left', foe, mid)).toEqual({ state: s, hit: null });
    for (let i = 0; i < 5; i++) s = stepReel(s, 0.05, foe, mid);
    expect(flickReel(s, 'left', foe, mid).hit).toBe('calm');
  });
});

describe('stepReel', () => {
  test('落ち着いている間は、張りがゆるむだけ', () => {
    const s = stepReel(base, 0.05, foe, mid);
    expect(s.tension).toBeCloseTo(0.5 - 0.22 * 0.05, 10);
    expect(s.depth).toBe(0.5);
    expect(stepReel({ ...base, tension: 0.001 }, 0.05, foe, mid).tension).toBe(0);
  });

  test('はじかずにいると張り、沖へ離れる', () => {
    const s = stepReel(running, 0.05, { ...foe, pull: 1.35 }, mid);
    expect(s.depth).toBeCloseTo(0.5 + 0.045 * 1.35 * 0.05, 10);
    expect(s.tension).toBeCloseTo(0.5 + 0.3 * 1.35 * 0.05, 10);
  });

  test('時間が来ると走り始める。向きは左 36%・上 32%・下 32%', () => {
    const need = (r: number) => stepReel({ ...base, nextRun: 0.01 }, 0.05, foe, () => r).run;
    expect(need(0.35)!.need).toBe('left');
    expect(need(0.36)!.need).toBe('up');
    expect(need(0.67)!.need).toBe('up');
    expect(need(0.68)!.need).toBe('down');
  });

  test('張りが 1 で snapped、距離 1.25 で away、0 で caught', () => {
    expect(stepReel({ ...running, tension: 0.99 }, 0.05, foe, mid).result).toBe('snapped');
    expect(stepReel({ ...running, depth: 1.249 }, 0.05, foe, mid).result).toBe('away');
    const caught = flickReel({ ...base, depth: 0.03 }, 'left', foe, mid).state;
    expect(caught).toMatchObject({ result: 'caught', depth: 0 });
  });

  test('正しくはじいて距離が 0 になったら、針が外れるかを決めずに釣れる', () => {
    const r = flickReel({ ...running, depth: 0.09 }, 'up', { ...foe, slip: 1 }, mid);
    expect(r.state).toMatchObject({ result: 'caught', depth: 0, run: null });
  });

  test('走り終えたとき、運で針が外れる', () => {
    const slippery = { ...foe, slip: 1 };
    const ending: ReelState = { ...base, run: { ...run, left: 0.01 } };
    expect(flickReel(running, 'up', slippery, mid).state.result).toBe('slipped');
    expect(stepReel(ending, 0.05, slippery, mid).result).toBe('slipped');
    expect(flickReel(running, 'up', foe, mid).state.result).toBe('playing');
    const after = stepReel(ending, 0.05, foe, mid);
    expect(after).toMatchObject({ result: 'playing', run: null, nextRun: nextGap(foe, mid) });
  });

  test('走り終わりと同じコマで切れる・離れすぎるときは、針の判定をしない', () => {
    const slippery = { ...foe, slip: 1 };
    const ending: ReelState = { ...base, run: { ...run, left: 0.01 } };
    expect(stepReel({ ...ending, tension: 0.99 }, 0.05, slippery, mid).result).toBe('snapped');
    expect(stepReel({ ...ending, depth: 1.249 }, 0.05, slippery, mid).result).toBe('away');
  });

  test('岸のすぐそば（0.05 以下）では外れない', () => {
    const r = flickReel({ ...running, depth: 0.14 }, 'up', { ...foe, slip: 1 }, mid);
    expect(r.state.result).toBe('playing');
  });

  test('終わった後は、進めてもはじいても変わらない', () => {
    for (const result of ['caught', 'snapped', 'away', 'slipped'] as const) {
      const done: ReelState = { ...running, result };
      expect(stepReel(done, 0.05, foe, mid)).toBe(done);
      expect(flickReel(done, 'up', foe, mid)).toEqual({ state: done, hit: null });
    }
  });

  test('大きな dt でも 0.05 秒ぶんしか進まない', () => {
    expect(stepReel(running, 10, foe, mid)).toEqual(stepReel(running, 0.05, foe, mid));
  });
});
