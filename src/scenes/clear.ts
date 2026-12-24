import { CLEAR_AREAS } from '../data/areas';
import { bigFishOf } from '../game/progress';
import { fishScale } from '../render/fish-sprites';
import { AREA_COLORS, drawFish } from '../render/placeholder';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import type { GameContext } from './context';
import { canDismiss } from './dismiss';
import type { Scene } from './scene';

export function createClearScene(ctx: GameContext): Scene {
  let time = 0;
  return {
    update(dt) {
      time += dt;
    },
    draw(p, ui) {
      p.fillStyle = '#ffe9a8';
      p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      for (let i = 0; i < 16; i++) {
        p.fillStyle = i % 2 === 0 ? '#ffffff' : '#ffd54a';
        const a = (i / 16) * Math.PI * 2 + time * 0.4;
        p.fillRect(Math.round(LOGICAL_W / 2 + Math.cos(a) * 120), Math.round(240 + Math.sin(a) * 200), 6, 6);
      }
      // 6 匹の大物を 2 列 × 3 段で並べる
      CLEAR_AREAS.forEach((area, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = 70 + col * 130;
        const y = 190 + row * 70 + Math.round(Math.sin(time * 3 + i) * 3);
        p.fillStyle = AREA_COLORS[area];
        p.fillRect(x - 45, y - 24, 100, 48);
        p.fillStyle = '#ffffff';
        p.fillRect(x - 43, y - 22, 96, 44);
        drawFish(p, bigFishOf(area), x, y, fishScale('clear', bigFishOf(area)), false);
      });
      ui.fillStyle = '#4a3200';
      ui.textAlign = 'center';
      ui.textBaseline = 'middle';
      ui.font = 'bold 22px sans-serif';
      ui.fillText('6 かしょの', LOGICAL_W / 2, 70);
      ui.fillText('おおものを つったよ！', LOGICAL_W / 2, 106);
      ui.font = 'bold 16px sans-serif';
      ui.fillStyle = '#7a5a20';
      ui.fillText('これからも つりを たのしもう', LOGICAL_W / 2, 420);
      ui.fillText('さわって すすむ', LOGICAL_W / 2, 450);
    },
    onPointer(e) {
      if (e.kind !== 'down' || !canDismiss(time)) return;
      ctx.persist({ ...ctx.save, clearSeen: true });
      ctx.go('walk');
    },
  };
}
