import type { Rng } from '../core/rng';
import type { Fight } from '../core/types';

export type ReelState = {
  /** 1 が水底、0 で釣れる */
  depth: number;
  /** 糸の張り。1 以上で切れる */
  tension: number;
  /** 今の暴れが終わるまで（秒）。0 なら暴れていない */
  thrashLeft: number;
  /** 次に暴れ始めるまで（秒） */
  nextThrash: number;
  result: 'playing' | 'caught' | 'snapped';
};

/** 1 回の計算で進める時間の上限（秒）。別のアプリから戻ったときに一気に進まないため */
export const MAX_STEP = 0.05;

// 毎秒の変化（見本のページの動きを元にした初期値。遊んで直す）
const REEL_UP = 0.14; // 押している・暴れていない: depth −REEL_UP × reelSpeed
const REEL_THRASH = 0.03; // 押している・暴れている: depth −REEL_THRASH × reelSpeed
const PULL_BACK = 0.06; // 離している・暴れている: depth +PULL_BACK × strength
const TENSION_CALM_HOLD = 0.1; // 押している・暴れていない
const TENSION_THRASH_BASE = 0.3; // 押している・暴れている: +(BASE + SLOPE × strength)
const TENSION_THRASH_SLOPE = 0.6;
const TENSION_RELEASE = 0.55; // 離している: ゆるむ

const between = (range: [number, number], rng: Rng) => range[0] + rng() * (range[1] - range[0]);

export function startReel(fight: Fight, rng: Rng): ReelState {
  return { depth: 1, tension: 0, thrashLeft: 0, nextThrash: between(fight.interval, rng), result: 'playing' };
}

export function isThrashing(s: ReelState): boolean {
  return s.thrashLeft > 0;
}

/** 新しい状態を返す。釣れた・切れた後は変わらない */
export function stepReel(s: ReelState, holding: boolean, dt: number, fight: Fight, rng: Rng): ReelState {
  if (s.result !== 'playing') return s;
  const d = Math.min(Math.max(dt, 0), MAX_STEP);

  let { thrashLeft, nextThrash } = s;
  thrashLeft = Math.max(0, thrashLeft - d);
  nextThrash -= d;
  if (nextThrash <= 0) {
    thrashLeft = between(fight.duration, rng);
    nextThrash = between(fight.interval, rng);
  }
  const thrashing = thrashLeft > 0;

  let depth = s.depth;
  let tension = s.tension;
  if (holding) {
    depth -= (thrashing ? REEL_THRASH : REEL_UP) * fight.reelSpeed * d;
    tension += (thrashing ? TENSION_THRASH_BASE + TENSION_THRASH_SLOPE * fight.strength : TENSION_CALM_HOLD) * d;
  } else {
    if (thrashing) depth += PULL_BACK * fight.strength * d;
    tension -= TENSION_RELEASE * d;
  }
  depth = Math.min(1, Math.max(0, depth));
  tension = Math.max(0, tension);

  let result: ReelState['result'] = 'playing';
  if (tension >= 1) result = 'snapped';
  else if (depth <= 0) result = 'caught';
  return { depth, tension, thrashLeft, nextThrash, result };
}
