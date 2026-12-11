import type { Vec2 } from '../core/types';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';

/** 主人公（論理 px）を画面の中央に置き、マップの外を映さないよう端で止めた、画面の左上の座標 */
export function cameraFor(player: Vec2, mapW: number, mapH: number): Vec2 {
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(0, max));
  return {
    x: clamp(player.x - LOGICAL_W / 2, mapW - LOGICAL_W),
    y: clamp(player.y - LOGICAL_H / 2, mapH - LOGICAL_H),
  };
}
