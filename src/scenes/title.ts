import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import type { Scene } from './scene';

/** はじめるの枠（論理座標） */
export const START_BUTTON = { x: 55, y: 330, w: 160, h: 48 };

export function createTitleScene(onStart: () => void): Scene {
  return {
    update() {},
    draw(px, ui) {
      px.fillStyle = '#7ec8e3';
      px.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      px.fillStyle = '#2f6fa3';
      px.fillRect(0, 300, LOGICAL_W, LOGICAL_H - 300);

      ui.textAlign = 'center';
      ui.textBaseline = 'middle';
      ui.fillStyle = '#ffffff';
      ui.font = 'bold 30px sans-serif';
      ui.fillText('オオモノ釣りの旅', LOGICAL_W / 2, 120);
      ui.font = 'bold 16px sans-serif';
      ui.fillText('Big Fish Journey', LOGICAL_W / 2, 160);

      const b = START_BUTTON;
      ui.fillStyle = '#ffd54a';
      ui.fillRect(b.x, b.y, b.w, b.h);
      ui.fillStyle = '#4a3200';
      ui.font = 'bold 24px sans-serif';
      ui.fillText('はじめる', b.x + b.w / 2, b.y + b.h / 2);
    },
    onPointer(e) {
      if (e.kind !== 'down') return;
      const b = START_BUTTON;
      if (e.x >= b.x && e.x < b.x + b.w && e.y >= b.y && e.y < b.y + b.h) onStart();
    },
  };
}
