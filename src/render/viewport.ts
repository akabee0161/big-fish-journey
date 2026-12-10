import type { Vec2 } from '../core/types';

/** 論理解像度（縦 9:16）。ドット絵の層はこの大きさで描いて拡大する */
export const LOGICAL_W = 270;
export const LOGICAL_H = 480;
/** 1 マスの大きさ（論理 px） */
export const TILE = 16;

export type Viewport = { scale: number; offsetX: number; offsetY: number };

export function computeViewport(canvasW: number, canvasH: number): Viewport {
  const scale = Math.min(canvasW / LOGICAL_W, canvasH / LOGICAL_H);
  return {
    scale,
    offsetX: (canvasW - LOGICAL_W * scale) / 2,
    offsetY: (canvasH - LOGICAL_H * scale) / 2,
  };
}

/** 与えられた箱に論理解像度の縦横比で収まる canvas の CSS 寸法 */
export function fitCanvas(boxW: number, boxH: number): { cssW: number; cssH: number } {
  const scale = Math.min(boxW / LOGICAL_W, boxH / LOGICAL_H);
  return { cssW: Math.floor(LOGICAL_W * scale), cssH: Math.floor(LOGICAL_H * scale) };
}

export function screenToLogical(vp: Viewport, sx: number, sy: number): Vec2 {
  return { x: (sx - vp.offsetX) / vp.scale, y: (sy - vp.offsetY) / vp.scale };
}
