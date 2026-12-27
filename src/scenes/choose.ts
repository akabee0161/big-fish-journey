import type { Look } from '../save/save';
import { drawHand } from '../render/icons';
import { drawPlayer } from '../render/placeholder';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import { canDismiss } from './dismiss';
import type { GameContext } from './context';
import type { Scene } from './scene';

type Rect = { x: number; y: number; w: number; h: number };
const inRect = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** 男の子・女の子を選ぶ枠（論理座標） */
export const BOY_BUTTON: Rect = { x: 15, y: 150, w: 115, h: 210 };
export const GIRL_BUTTON: Rect = { x: 140, y: 150, w: 115, h: 210 };

/** 絵を何倍で大きく見せるか */
const SCALE = 4;

/** 指の絵が 1 往復する長さ（秒） */
const HAND_PERIOD = 2.4;

/** 指の絵の、指先の横の位置。男の子の下で少し止まり、女の子の下へ動いて止まり、戻る */
export function handX(time: number): number {
  const t = time % HAND_PERIOD;
  const u = t < 0.96 ? 0 : t < 1.2 ? (t - 0.96) / 0.24 : t < 2.16 ? 1 : 1 - (t - 2.16) / 0.24;
  return 72 + (197 - 72) * u * u * (3 - 2 * u);
}

export function createChooseScene(ctx: GameContext): Scene {
  let time = 0;
  const pick = (look: Look) => {
    ctx.persist({ ...ctx.latestSave(), look }); // 別のタブの進み具合を消さないよう、保存済みの最新に look だけ足す
    ctx.go('walk');
  };

  const card = (p: CanvasRenderingContext2D, r: Rect, look: Look, color: string) => {
    p.fillStyle = color;
    p.fillRect(r.x, r.y, r.w, r.h);
    p.fillStyle = '#ffffff';
    p.fillRect(r.x + 3, r.y + 3, r.w - 6, r.h - 6);
    p.save();
    p.translate(r.x + r.w / 2, r.y + r.h / 2 + 52);
    p.scale(SCALE, SCALE);
    drawPlayer(p, look, 0, 0, 'down', 'stand', time);
    p.restore();
  };

  return {
    update(dt) {
      time += dt;
    },

    draw(p, ui) {
      p.fillStyle = '#7ec8e3';
      p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      p.fillStyle = '#2f6fa3';
      p.fillRect(0, 380, LOGICAL_W, LOGICAL_H - 380);
      card(p, BOY_BUTTON, 'boy', '#2f6fa3');
      card(p, GIRL_BUTTON, 'girl', '#d8606c');

      ui.textAlign = 'center';
      ui.textBaseline = 'middle';
      ui.font = 'bold 18px sans-serif';
      ui.fillStyle = '#2b3640';
      ui.fillText('おとこのこ', BOY_BUTTON.x + BOY_BUTTON.w / 2, BOY_BUTTON.y + BOY_BUTTON.h - 22);
      ui.fillText('おんなのこ', GIRL_BUTTON.x + GIRL_BUTTON.w / 2, GIRL_BUTTON.y + GIRL_BUTTON.h - 22);
      drawHand(ui, handX(time), 372, 0.6);
    },

    onPointer(e) {
      if (e.kind !== 'down' || !canDismiss(time)) return; // 出た直後は、前の画面の連打で選ばない
      if (inRect(BOY_BUTTON, e.x, e.y)) pick('boy');
      else if (inRect(GIRL_BUTTON, e.x, e.y)) pick('girl');
    },
  };
}
