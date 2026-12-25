import { describe, expect, test } from 'vitest';
import type { FlickDir } from '../game/flick';
import type { ReelState } from '../game/reel';
import { fingerPose, hitFeel, startFeel, stepFeel } from './reel-feel';
import type { Feel } from './reel-feel';

const calm: ReelState = { depth: 1, tension: 0, run: null, nextRun: 5, cool: 0, result: 'playing' };
const running = (need: FlickDir): ReelState => ({ ...calm, run: { need, left: 1, total: 1.5 } });
function advance(f: Feel, s: ReelState, sec: number): Feel {
  for (let t = 0; t < sec - 1e-9; t += 0.05) f = stepFeel(f, s, 0.05);
  return f;
}

describe('光と揺れ', () => {
  test('最初の 1 回はすぐ光る', () => {
    expect(hitFeel(startFeel(), 'good').flash).toMatchObject({ good: true });
    expect(hitFeel(startFeel(), 'wrong').flash).toMatchObject({ good: false });
  });

  test('光る間隔は 0.4 秒以上', () => {
    const first = hitFeel(startFeel(), 'wrong');
    const soon = stepFeel(first, calm, 0.25);
    expect(hitFeel(soon, 'wrong').flash).toBeNull();
    expect(hitFeel(soon, 'good').flash).toBeNull();
    expect(hitFeel(soon, 'wrong').shake).toBeGreaterThan(0);
    const later = stepFeel(soon, calm, 0.15);
    expect(hitFeel(later, 'good').flash).toMatchObject({ good: true });
  });

  test('走り始めは揺れるだけで光らず、揺れはおさまる', () => {
    const f = hitFeel(startFeel(), 'pull');
    expect(f.flash).toBeNull();
    expect(f.shake).toBeCloseTo(0.18, 10);
    expect(stepFeel(f, calm, 0.2).shake).toBe(0);
  });
});

describe('なめらかな動き', () => {
  test('走り終えると、ずれは 0 へ戻る', () => {
    const f = advance(advance(startFeel(), running('down'), 0.5), calm, 1);
    expect(Math.hypot(f.dart.x, f.dart.y)).toBeLessThan(1);
  });

  test('逃げる向きへずれる', () => {
    expect(advance(startFeel(), running('down'), 0.5).dart.y).toBeLessThan(-60);
    expect(advance(startFeel(), running('up'), 0.5).dart.y).toBeGreaterThan(50);
    expect(advance(startFeel(), running('left'), 0.5).dart.x).toBeGreaterThan(30);
  });

  test('終わった後は、走っていてもずれを戻す', () => {
    const f = advance(startFeel(), running('left'), 0.5);
    expect(advance(f, { ...running('left'), result: 'snapped' }, 1).dart.x).toBeLessThan(1);
  });

  test('shown は depth に追いつく', () => {
    const f = advance(startFeel(), { ...calm, depth: 0.9 }, 1);
    expect(Math.abs(f.shown - 0.9)).toBeLessThan(0.001);
  });
});

describe('手本の指', () => {
  const down = (dir: FlickDir) =>
    Array.from({ length: 80 }, (_, i) => fingerPose(i * 0.01, dir)).filter((p) => p.down);

  test('指は向きのとおりに動く', () => {
    for (const dir of ['left', 'up', 'down'] as const) {
      const poses = down(dir);
      expect(poses.length).toBeGreaterThan(20);
      const [a, b] = [poses[0]!, poses.at(-1)!];
      expect([Math.sign(b.x - a.x), Math.sign(b.y - a.y)], dir).toEqual(
        dir === 'left' ? [-1, 0] : dir === 'up' ? [0, -1] : [0, 1]);
    }
  });

  test('はじいた後は離して待ち、繰り返す', () => {
    expect(fingerPose(0, 'left')).toEqual({ x: 150, y: 330, down: true });
    expect(fingerPose(0.5, 'left').down).toBe(false);
    expect(fingerPose(0.8 + 0.1, 'left').down).toBe(true);
  });
});
