// 主人公のコマの選び方（シートの行と列）と、釣る画面の竿の根元。絵は pixel-asset-forge の unit 型から書き出す（docs/development.md「主人公の絵」）。
import type { Dir } from './placeholder';

export type Pose = 'stand' | 'walk' | 'cast';

/** 各コマの長さ（ミリ秒） */
export const STAND_FRAME_MS = 500;
export const WALK_FRAME_MS = 150;
export const CAST_WIND_MS = 160;
export const CAST_HIT_MS = 180;

const DIR_ORDER: Dir[] = ['down', 'up', 'left', 'right'];
const STATE_ROW: Record<Pose, number> = { stand: 0, walk: 4, cast: 8 };

/**
 * シートの行（状態 × 4 + 向き。向きは down, up, left, right の順）と列。
 * timeMs は止まる・歩くの時計、castMs は投げ始めからの時間（投げる絵だけが使う）
 */
export function playerFrame(pose: Pose, dir: Dir, timeMs: number, castMs: number): { row: number; col: number } {
  const row = STATE_ROW[pose] + DIR_ORDER.indexOf(dir);
  if (pose === 'stand') return { row, col: Math.floor(timeMs / STAND_FRAME_MS) % 2 };
  if (pose === 'walk') return { row, col: Math.floor(timeMs / WALK_FRAME_MS) % 4 };
  const col = castMs < CAST_WIND_MS ? 0 : castMs < CAST_WIND_MS + CAST_HIT_MS ? 1 : 2;
  return { row, col };
}

/** 釣る画面のコマ（reel_hold）の、竿を握る手の位置（コマの中の画素）。絵を直したらここも合わせる */
export const REEL_HAND = { x: 21, y: 18 };
/** コマの大きさと足元（左右中央 x=16、足の下 y=30） */
export const FRAME = 32;
export const FOOT_X = 16;
export const FOOT_Y = 30;

/** 釣る画面で、主人公を (x, foot) に scale 倍で描いたときの竿の根元 */
export function reelRodBase(x: number, foot: number, scale: number): { x: number; y: number } {
  return { x: x + (REEL_HAND.x - FOOT_X) * scale, y: foot + (REEL_HAND.y - FOOT_Y) * scale };
}

/** 糸の張り（0〜1）に合わせた、前の手の段（0 ゆるい・1 半分・2 強い）。竿がしなるほど前の手が竿に沿って下がる絵を選ぶ */
export function reelHandLevel(tension: number): 0 | 1 | 2 {
  const t = Math.min(1, Math.max(0, tension));
  return t < 1 / 3 ? 0 : t < 2 / 3 ? 1 : 2;
}
