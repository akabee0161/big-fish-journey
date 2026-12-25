import type { Rng } from '../core/rng';

export type BiteTimer = { left: number };

/** ウキが沈むまで 2〜5 秒 */
export function startBite(rng: Rng): BiteTimer {
  return { left: 2 + rng() * 3 };
}

/** 時間を進める。沈んだら true */
export function tickBite(t: BiteTimer, dt: number): boolean {
  t.left -= dt;
  return t.left <= 0;
}
