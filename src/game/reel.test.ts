import { describe, expect, test } from 'vitest';
import type { Fight } from '../core/types';
import { isThrashing, startReel, stepReel } from './reel';
import type { ReelState } from './reel';

const mid = () => 0.5;
/** 試す時間内には暴れない魚 */
const calm: Fight = { strength: 0.3, interval: [1000, 1000], duration: [1, 1], reelSpeed: 1 };

function run(s: ReelState, fight: Fight, hold: (s: ReelState, t: number) => boolean, maxSec = 60) {
  let t = 0;
  while (s.result === 'playing' && t < maxSec) {
    s = stepReel(s, hold(s, t), 0.05, fight, mid);
    t += 0.05;
  }
  return { s, t };
}

describe('stepReel', () => {
  test('暴れない魚で押し続けると、およそ 1 / (0.14 × reelSpeed) 秒で caught', () => {
    const { s, t } = run(startReel(calm, mid), calm, () => true);
    expect(s.result).toBe('caught');
    expect(t).toBeGreaterThan(1 / 0.14 - 0.2);
    expect(t).toBeLessThan(1 / 0.14 + 0.2);
    expect(s.tension).toBeLessThan(1);
  });

  test('reelSpeed が大きいほど早く釣れる', () => {
    const fast = { ...calm, reelSpeed: 2 };
    const { t } = run(startReel(fast, mid), fast, () => true);
    expect(t).toBeGreaterThan(1 / 0.28 - 0.2);
    expect(t).toBeLessThan(1 / 0.28 + 0.2);
  });

  test('暴れている間に押し続けると snapped（strength 1 で 1.2 秒以内）', () => {
    const wild: Fight = { strength: 1, interval: [0.05, 0.05], duration: [5, 5], reelSpeed: 1 };
    const { s, t } = run(startReel(wild, mid), wild, () => true);
    expect(s.result).toBe('snapped');
    expect(t).toBeLessThanOrEqual(1.2);
  });

  test('暴れている間は離し、暴れ終わってから押すと、snapped にならずに caught まで行ける', () => {
    const fish: Fight = { strength: 0.5, interval: [3, 3], duration: [1, 1], reelSpeed: 1.2 };
    const { s } = run(startReel(fish, mid), fish, (st) => !isThrashing(st));
    expect(s.result).toBe('caught');
  });

  test('離すと張りはゆるむ（暴れていなければ水底からの深さは変わらない）', () => {
    let s = startReel(calm, mid);
    for (let i = 0; i < 40; i++) s = stepReel(s, true, 0.05, calm, mid);
    const before = s;
    expect(before.tension).toBeGreaterThan(0.1);
    for (let i = 0; i < 40; i++) s = stepReel(s, false, 0.05, calm, mid);
    expect(s.tension).toBe(0);
    expect(s.depth).toBe(before.depth);
  });

  test('暴れている間に離すと、魚は少し水底へ戻る', () => {
    const wild: Fight = { strength: 1, interval: [0.05, 0.05], duration: [5, 5], reelSpeed: 1 };
    const start: ReelState = { depth: 0.5, tension: 0, thrashLeft: 1, nextThrash: 5, result: 'playing' };
    const s = stepReel(start, false, 0.05, wild, mid);
    expect(isThrashing(s)).toBe(true);
    expect(s.depth).toBeCloseTo(0.5 + 0.06 * 1 * 0.05, 10);
  });

  test('stepReel clamps large dt: 10 秒を渡しても 0.05 秒ぶんしか進まない', () => {
    const a = stepReel(startReel(calm, mid), true, 10, calm, mid);
    const b = stepReel(startReel(calm, mid), true, 0.05, calm, mid);
    expect(a).toEqual(b);
    expect(a.result).toBe('playing');
  });

  test('caught・snapped の後は状態が変わらない', () => {
    const done = run(startReel(calm, mid), calm, () => true).s;
    expect(done.result).toBe('caught');
    expect(stepReel(done, true, 0.05, calm, mid)).toEqual(done);
    expect(stepReel(done, false, 0.05, calm, mid)).toEqual(done);
    const snapped: ReelState = { ...done, result: 'snapped', tension: 1.2 };
    expect(stepReel(snapped, false, 0.05, calm, mid)).toEqual(snapped);
  });

  test('startReel は水底（depth 1）・張りなしから始まる', () => {
    const s = startReel(calm, mid);
    expect(s).toMatchObject({ depth: 1, tension: 0, thrashLeft: 0, result: 'playing' });
    expect(isThrashing(s)).toBe(false);
  });
});
