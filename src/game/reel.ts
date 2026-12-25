// 釣りの規則。逃げる向きの反対へ指をはじいて、魚と引き合う。描画を持たず、状態は書き換えない。
import type { Rng } from '../core/rng';
import type { Fish } from '../core/types';
import type { FlickDir } from './flick';

/** かかった 1 匹の強さ。かかったときに 1 度だけ決める */
export type Foe = {
  /** 引く力 × 運 × その魚の強さ × 弱まり */
  pull: number;
  /** 1 回走るごとに針が外れる割合（引く力は掛けない） */
  slip: number;
  /** 次に走るまで（秒） */
  interval: [number, number];
  /** 走る長さ（秒） */
  window: number;
};

/** 走っている間。need ははじく向き（逃げる向きの反対） */
export type Run = { need: FlickDir; left: number; total: number };

export type ReelResult = 'playing' | 'caught' | 'snapped' | 'away' | 'slipped';

export type ReelState = {
  /** 1 が始まり、0 で釣れる、1.25 で逃げ切られる */
  depth: number;
  /** 糸の張り。1 で切れる */
  tension: number;
  run: Run | null;
  /** 次に走るまで（秒） */
  nextRun: number;
  /** 次のはじきを数えるまで（秒） */
  cool: number;
  result: ReelResult;
};

/** 1 回の計算で進める時間の上限（秒）。別のアプリから戻ったときに一気に進まないため */
export const MAX_STEP = 0.05;

type Kind = { power: number; slip: number; interval: [number, number]; window: number };

const KINDS: Record<'normal' | 'rare' | 'big', Kind> = {
  normal: { power: 0.8, slip: 0.0108, interval: [1.6, 2.8], window: 1.8 },
  rare: { power: 1.15, slip: 0.0315, interval: [1.3, 2.3], window: 1.5 },
  big: { power: 1.35, slip: 0.045, interval: [1.1, 1.9], window: 1.3 },
};

const AWAY_DEPTH = 1.25;
/** これより岸に寄っていたら針は外れない */
const NO_SLIP_DEPTH = 0.05;
const FLICK_GAP = 0.22;

// 落ち着いている間
const CALM_EASE = 0.22; // 毎秒: 張り −
const CALM_PULL = 0.038; // 左へはじく: 距離 −
const CALM_STRAIN = 0.05; // 左へはじく: 張り +
// 走っている間。毎秒と違う向きは強さを掛ける
const RUN_AWAY = 0.045; // 毎秒: 距離 +
const RUN_STRAIN = 0.3; // 毎秒: 張り +
const GOOD_PULL = 0.095; // 正しくはじく: 距離 −
const GOOD_EASE = 0.12; // 正しくはじく: 張り −
const WRONG_STRAIN = 0.22; // 違う向き: 張り +

export function rollLuck(rng: Rng): number {
  return 0.75 + rng() * 0.6;
}

/** 続けて逃げられた回数だけ、次の魚を弱くする */
export function weaken(escapes: number): number {
  return Math.max(0.6, 0.85 ** escapes);
}

export function foeOf(fish: Fish, luck: number, escapes: number): Foe {
  const kind = KINDS[fish.big ? 'big' : fish.rare ? 'rare' : 'normal'];
  // 魚の表の strength（0.2〜0.7）を 0.85〜1.15 倍に読み替える。大物は 1 倍
  const own = fish.big ? 1 : 0.85 + 0.3 * Math.min(1, Math.max(0, (fish.fight.strength - 0.2) / 0.5));
  const factor = luck * own * weaken(escapes);
  return { pull: kind.power * factor, slip: kind.slip * factor, interval: kind.interval, window: kind.window };
}

export function startReel(rng: Rng): ReelState {
  return { depth: 1, tension: 0, run: null, nextRun: 1.2 + rng(), cool: 0, result: 'playing' };
}

/** 走り終える。次に走るまでを決め、運が悪ければ針が外れる */
function endRun(s: ReelState, foe: Foe, rng: Rng): ReelState {
  const nextRun = foe.interval[0] + rng() * (foe.interval[1] - foe.interval[0]);
  const slipped = s.depth > NO_SLIP_DEPTH && rng() < foe.slip;
  return { ...s, run: null, nextRun, result: slipped ? 'slipped' : s.result };
}

/** 終わりの判定 */
function judge(s: ReelState): ReelState {
  if (s.result !== 'playing') return s;
  const depth = Math.max(0, s.depth);
  const result: ReelResult =
    s.tension >= 1 ? 'snapped' : depth <= 0 ? 'caught' : depth >= AWAY_DEPTH ? 'away' : 'playing';
  return { ...s, depth, result };
}

/** 時間を進めた新しい状態を返す。終わった後は変わらない */
export function stepReel(s: ReelState, dt: number, foe: Foe, rng: Rng): ReelState {
  if (s.result !== 'playing') return s;
  const d = Math.min(Math.max(dt, 0), MAX_STEP);

  let { depth, tension, run, nextRun } = s;
  const cool = Math.max(0, s.cool - d);
  if (run) {
    depth += RUN_AWAY * foe.pull * d;
    tension += RUN_STRAIN * foe.pull * d;
    run = { ...run, left: run.left - d };
  } else {
    tension = Math.max(0, tension - CALM_EASE * d);
    nextRun -= d;
    if (nextRun <= 0) {
      const r = rng();
      const need: FlickDir = r < 0.36 ? 'left' : r < 0.68 ? 'up' : 'down';
      run = { need, left: foe.window, total: foe.window };
    }
  }
  const next: ReelState = { depth, tension, run, nextRun, cool, result: 'playing' };
  // 切れる・逃げ切られるが先。針が外れるかは、まだ引き合っているときだけ決める
  const judged = judge(next);
  return judged.result === 'playing' && run && run.left <= 0 ? endRun(judged, foe, rng) : judged;
}

/** hit: 'good' 正しい向き、'wrong' 違う向き、'calm' 落ち着いている間に寄せた、null 数えなかった */
export function flickReel(
  s: ReelState,
  dir: FlickDir,
  foe: Foe,
  rng: Rng,
): { state: ReelState; hit: 'good' | 'wrong' | 'calm' | null } {
  const ignored = { state: s, hit: null };
  if (s.result !== 'playing' || s.cool > 0) return ignored;
  const counted = { ...s, cool: FLICK_GAP };

  if (!s.run) {
    if (dir !== 'left') return ignored;
    return { state: judge({ ...counted, depth: s.depth - CALM_PULL, tension: s.tension + CALM_STRAIN }), hit: 'calm' };
  }
  if (dir !== s.run.need) {
    return { state: judge({ ...counted, tension: s.tension + WRONG_STRAIN * foe.pull }), hit: 'wrong' };
  }
  const pulled = { ...counted, depth: s.depth - GOOD_PULL, tension: Math.max(0, s.tension - GOOD_EASE) };
  // 岸まで寄せ切ったら、針が外れるかを決めずに釣れる
  const state = pulled.depth > 0 ? endRun(pulled, foe, rng) : { ...pulled, run: null };
  return { state: judge(state), hit: 'good' };
}
