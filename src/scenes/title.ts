import { emptySave, type SaveData } from '../save/save';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import type { GameContext } from './context';
import type { Scene } from './scene';

type Rect = { x: number; y: number; w: number; h: number };
const inRect = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** はじめる / つづきから（論理座標） */
export const MAIN_BUTTON: Rect = { x: 55, y: 310, w: 160, h: 48 };
/** はじめから（つづきがあるときだけ） */
export const RESTART_BUTTON: Rect = { x: 75, y: 380, w: 120, h: 34 };
/** はじめから の確かめの枠の、やめる / けす */
export const CONFIRM_CANCEL: Rect = { x: 36, y: 262, w: 90, h: 44 };
export const CONFIRM_OK: Rect = { x: 144, y: 262, w: 90, h: 44 };

/** つづきがあるか（釣った魚が 1 種類でもあれば） */
export function hasProgress(caught: Record<string, number>): boolean {
  return Object.keys(caught).length > 0;
}

/** 「はじめる」「つづきから」を押した後の行き先。look が無く、つづきも無いときだけ選ぶ画面（古いセーブの「つづきから」では選ばせない） */
export function afterStart(save: Pick<SaveData, 'look' | 'caught'>): 'choose' | 'walk' {
  return save.look === null && !hasProgress(save.caught) ? 'choose' : 'walk';
}

/** 何もしない描画先 */
const NOOP_UI = new Proxy({}, { get: () => () => {}, set: () => true }) as unknown as CanvasRenderingContext2D;

export function createTitleScene(ctx: GameContext): Scene {
  const progress = hasProgress(ctx.save.caught);
  let confirming = false;

  const label = (ui: CanvasRenderingContext2D, r: Rect, bg: string, fg: string, text: string, size: number, p: CanvasRenderingContext2D) => {
    p.fillStyle = bg;
    p.fillRect(r.x, r.y, r.w, r.h);
    ui.fillStyle = fg;
    ui.font = `bold ${size}px sans-serif`;
    ui.fillText(text, r.x + r.w / 2, r.y + r.h / 2);
  };

  return {
    update() {},

    draw(p, uiReal) {
      // 確かめの枠を出している間は、下の文字を出さない（文字の層は絵の層の上に重なるため）
      const ui = confirming ? NOOP_UI : uiReal;
      p.fillStyle = '#7ec8e3';
      p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      p.fillStyle = '#2f6fa3';
      p.fillRect(0, 290, LOGICAL_W, LOGICAL_H - 290);

      ui.textAlign = 'center';
      ui.textBaseline = 'middle';
      ui.fillStyle = '#ffffff';
      ui.font = 'bold 30px sans-serif';
      ui.fillText('オオモノ釣りの旅', LOGICAL_W / 2, 120);
      ui.font = 'bold 16px sans-serif';
      ui.fillText('Big Fish Journey', LOGICAL_W / 2, 160);

      label(ui, MAIN_BUTTON, '#ffd54a', '#4a3200', progress ? 'つづきから' : 'はじめる', 24, p);
      if (progress) label(ui, RESTART_BUTTON, '#e8f1f8', '#2f6fa3', 'はじめから', 16, p);
      ui.fillStyle = '#ffffff';
      ui.font = '11px sans-serif';
      ui.fillText('VOICEVOX:ずんだもん', LOGICAL_W / 2, LOGICAL_H - 16);

      if (confirming) {
        p.fillStyle = 'rgba(0, 0, 0, 0.55)';
        p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        p.fillStyle = '#ffffff';
        p.fillRect(20, 150, LOGICAL_W - 40, 180);
        uiReal.textAlign = 'center';
        uiReal.textBaseline = 'middle';
        uiReal.fillStyle = '#4a3200';
        uiReal.font = 'bold 18px sans-serif';
        uiReal.fillText('いままでの きろくが', LOGICAL_W / 2, 186);
        uiReal.fillText('ぜんぶ きえるよ', LOGICAL_W / 2, 212);
        uiReal.fillText('はじめから する？', LOGICAL_W / 2, 238);
        label(uiReal, CONFIRM_CANCEL, '#bfc9d1', '#2b3640', 'やめる', 18, p);
        label(uiReal, CONFIRM_OK, '#e0533a', '#ffffff', 'けす', 18, p);
      }
    },

    onPointer(e) {
      if (e.kind !== 'down') return;
      if (confirming) {
        if (inRect(CONFIRM_CANCEL, e.x, e.y)) confirming = false;
        else if (inRect(CONFIRM_OK, e.x, e.y)) {
          ctx.persist(emptySave());
          ctx.go(afterStart(ctx.save));
        }
        return;
      }
      if (inRect(MAIN_BUTTON, e.x, e.y)) ctx.go(afterStart(ctx.save));
      else if (progress && inRect(RESTART_BUTTON, e.x, e.y)) confirming = true;
    },
  };
}
