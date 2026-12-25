import type { Vec2 } from '../core/types';
import { LOGICAL_H, LOGICAL_W, TILE } from '../render/viewport';
import type { Region } from './regions';

/** 主人公（論理 px）を画面の中央に置き、区画（マス）の外を映さないよう端で止めた、画面の左上の座標 */
export function cameraFor(player: Vec2, bounds: Region): Vec2 {
  const clamp = (v: number, start: number, size: number, view: number) =>
    Math.min(Math.max(v - view / 2, start), Math.max(start, start + size - view));
  return {
    x: clamp(player.x, bounds.x * TILE, bounds.w * TILE, LOGICAL_W),
    y: clamp(player.y, bounds.y * TILE, bounds.h * TILE, LOGICAL_H),
  };
}
