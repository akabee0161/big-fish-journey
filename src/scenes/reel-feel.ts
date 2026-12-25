// 釣る画面の手ざわり（なめらかな動き・走るずれ・揺れ・光）と、手本の指の動き。描画を持たない純粋な関数。
import type { Vec2 } from '../core/types';
import type { FlickDir } from '../game/flick';
import type { ReelState } from '../game/reel';

export type Feel = {
  /** 目に見える距離。depth を追う */
  shown: number;
  /** 走るずれ */
  dart: Vec2;
  /** 画面の揺れの残り（秒） */
  shake: number;
  flash: { good: boolean; left: number } | null;
  /** 最後に光り始めてから（秒） */
  sinceFlash: number;
};

/** 光る間隔の下限（秒）。強い点滅を避ける */
export const FLASH_GAP = 0.4;
/** 目標へ寄る速さ。1 − e^(−EASE × dt) の割合で寄る */
const EASE = 9;
/** はじく向きごとの、魚が逃げるずれ（逃げる向きは はじく向きの反対） */
const DARTS: Record<FlickDir, Vec2> = { left: { x: 40, y: 0 }, up: { x: 8, y: 62 }, down: { x: 8, y: -72 } };
const PULL_SHAKE = 0.18;
const WRONG_SHAKE = 0.2;
const GOOD_FLASH = 0.18;
const WRONG_FLASH = 0.2;

export function startFeel(): Feel {
  return { shown: 1, dart: { x: 0, y: 0 }, shake: 0, flash: null, sinceFlash: FLASH_GAP };
}

export function stepFeel(f: Feel, s: ReelState, dt: number): Feel {
  const ease = 1 - Math.exp(-EASE * dt);
  const to = s.run && s.result === 'playing' ? DARTS[s.run.need] : { x: 0, y: 0 };
  const left = f.flash ? f.flash.left - dt : 0;
  return {
    shown: f.shown + (s.depth - f.shown) * ease,
    dart: { x: f.dart.x + (to.x - f.dart.x) * ease, y: f.dart.y + (to.y - f.dart.y) * ease },
    shake: Math.max(0, f.shake - dt),
    flash: f.flash && left > 0 ? { good: f.flash.good, left } : null,
    sinceFlash: f.sinceFlash + dt,
  };
}

/** pull は走り始め */
export function hitFeel(f: Feel, hit: 'good' | 'wrong' | 'pull'): Feel {
  if (hit === 'pull') return { ...f, shake: PULL_SHAKE };
  const shaken = hit === 'wrong' ? { ...f, shake: WRONG_SHAKE } : f;
  if (f.sinceFlash < FLASH_GAP - 1e-9) return shaken;
  const good = hit === 'good';
  return { ...shaken, flash: { good, left: good ? GOOD_FLASH : WRONG_FLASH }, sinceFlash: 0 };
}

/** 手本の指がはじき始める所 */
export const FINGER_START: Vec2 = { x: 150, y: 330 };
const FINGER_REACH = 78;
const FINGER_MOVE = 0.3; // はじく（秒）
const FINGER_WAIT = 0.5; // 離して待つ（秒）
const FINGER_DIRS: Record<FlickDir, Vec2> = { left: { x: -1, y: 0 }, up: { x: 0, y: -1 }, down: { x: 0, y: 1 } };

/** 手本の指。x・y は論理座標。離している間は、始めの所へ戻る */
export function fingerPose(t: number, dir: FlickDir): { x: number; y: number; down: boolean } {
  const phase = t % (FINGER_MOVE + FINGER_WAIT);
  const down = phase < FINGER_MOVE;
  const reach = FINGER_REACH * (down ? phase / FINGER_MOVE : Math.exp(-12 * (phase - FINGER_MOVE)));
  const v = FINGER_DIRS[dir];
  return { x: FINGER_START.x + v.x * reach, y: FINGER_START.y + v.y * reach, down };
}
