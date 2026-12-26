// 右上のボタン（歩く画面の本と、図鑑・船の行き先の ×）。同じ四角にそろえる。
import { drawIcon } from './icons';
import { capsule } from './shapes';

export const CORNER_BUTTON = { x: 224, y: 6, w: 40, h: 40 };

/** 画面が替わってから、右上の押しを受け付けない長さ（秒）。連打で「開いてすぐ閉じる」が起きないように */
export const CORNER_GUARD = 0.4;

/** その画面が出てから shownFor 秒で、右上を押してよいか */
export const cornerReady = (shownFor: number): boolean => shownFor >= CORNER_GUARD;

export function drawCornerButton(ui: CanvasRenderingContext2D, icon: 'book' | 'close', at = CORNER_BUTTON): void {
  const { x, y, w, h } = at;
  ui.save();
  capsule(ui, x, y, w, h, 7);
  ui.fillStyle = '#c0392b';
  ui.fill();
  capsule(ui, x + 1, y + 1, w - 2, h - 2, 6);
  ui.strokeStyle = '#ffffff';
  ui.lineWidth = 2;
  ui.stroke();
  const size = Math.min(w, h) * 0.7;
  drawIcon(ui, icon, x + (w - size) / 2, y + (h - size) / 2, size, '#ffffff');
  ui.restore();
}
