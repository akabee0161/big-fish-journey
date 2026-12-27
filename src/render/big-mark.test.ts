import { describe, expect, test } from 'vitest';
import { AREA_ORDER } from '../data/areas';
import { LEGEND_RING, RING_RADIUS, shadowPose } from './big-mark';

const STEP = 0.1;
const BODY = 48 / 2; // 大物の絵の幅の半分
const poses = (seed: number, seconds: number) => Array.from({ length: seconds / STEP + 1 }, (_, i) => shadowPose(i * STEP, seed));

describe.each(AREA_ORDER.map((area, seed) => ({ area, seed })))('大物の影（$area）', ({ seed }) => {
  test('輪からはみ出さない', () => {
    const far = Math.max(...poses(seed, 120).map((p) => Math.hypot(p.x, p.y)));
    expect(far + BODY).toBeLessThanOrEqual(RING_RADIUS + 4);
    expect(far).toBeGreaterThan(8); // 輪の中を泳いでいる
  });

  test('飛ばずに動き、ときどき止まる', () => {
    const list = poses(seed, 120);
    const moved = (i: number, n: number) => Math.hypot(list[i + n]!.x - list[i]!.x, list[i + n]!.y - list[i]!.y);
    for (let i = 0; i + 1 < list.length; i++) expect(moved(i, 1)).toBeLessThan(3);
    for (const from of [0, 600]) {
      const still = Array.from({ length: 595 }, (_, i) => Math.max(...[1, 2, 3, 4, 5].map((n) => moved(from + i, n)))).some((d) => d < 0.5);
      expect(still, `${from / 10} 秒から 60 秒の間に止まる`).toBe(true);
    }
  });

  test('向きは、60 秒で 3 回以上変わり、すぐには戻らない。体は進む向きを向く', () => {
    const list = poses(seed, 60);
    const turns = list.flatMap((p, i) => (i > 0 && p.flip !== list[i - 1]!.flip ? [i] : []));
    expect(turns.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < turns.length; i++) expect(turns[i]! - turns[i - 1]!).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < list.length; i++) {
      const dx = list[i]!.x - list[i - 1]!.x;
      if (Math.abs(dx) > 0.5) expect(list[i]!.flip, `${i * STEP} 秒`).toBe(dx > 0);
    }
  });
});

test('輪の直径は、大物が 5 マス、ジンベエザメが 7 マス', () => {
  expect(RING_RADIUS * 2).toBe(5 * 16);
  expect(LEGEND_RING.radius * 2).toBe(7 * 16);
});
