import { fishById } from '../data/fish';
import { drawIcon, type IconName } from '../render/icons';
import { cornerReady } from '../render/corner-button';
import { drawFish, drawPlayer } from '../render/placeholder';
import { capsule } from '../render/shapes';
import { emptySave, type SaveData } from '../save/save';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import { needsEnding, nextScene, type NextScene } from '../game/progress';
import { goNext, type GameContext } from './context';
import type { Scene } from './scene';

type Rect = { x: number; y: number; w: number; h: number };
const inRect = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** はじめる / つづきから（論理座標） */
export const MAIN_BUTTON: Rect = { x: 45, y: 311, w: 180, h: 56 };
/** はじめから（つづきがあるときだけ） */
export const RESTART_BUTTON: Rect = { x: 75, y: 384, w: 120, h: 32 };
/** はじめから の確かめの枠の、やめる / けす。押し間違えても消えないように、やめる を大きくする */
export const CONFIRM_CANCEL: Rect = { x: 33, y: 280, w: 108, h: 50 };
export const CONFIRM_OK: Rect = { x: 156, y: 287, w: 81, h: 38 };

/** つづきがあるか（釣った魚が 1 種類でもあれば） */
export function hasProgress(caught: Record<string, number>): boolean {
  return Object.keys(caught).length > 0;
}

/** 「はじめる」「つづきから」を押した後の行き先。look が無く、つづきも無いときだけ選ぶ画面（古いセーブの「つづきから」では選ばせない）。結びを見終えていなければ、結び（お祝いも残っていれば、その前のお祝い）から */
export function afterStart(save: SaveData): NextScene | { to: 'choose' } {
  if (needsEnding(save)) return nextScene(save);
  return save.look === null && !hasProgress(save.caught) ? { to: 'choose' } : { to: 'walk' };
}

/** 何もしない描画先 */
const NOOP_UI = new Proxy({}, { get: () => () => {}, set: () => true }) as unknown as CanvasRenderingContext2D;

/** 角の丸いボタン。shadow を渡すと、下に影を付けて押せる形にする */
function drawButton(ui: CanvasRenderingContext2D, r: Rect, color: string, shadow?: string): void {
  if (shadow) {
    capsule(ui, r.x, r.y + 3, r.w, r.h, 7);
    ui.fillStyle = shadow;
    ui.fill();
  }
  capsule(ui, r.x, r.y, r.w, r.h, 7);
  ui.fillStyle = color;
  ui.fill();
}

/** アイコンと言葉を、枠の中央に並べる */
function drawLabel(ui: CanvasRenderingContext2D, r: Rect, icon: IconName, iconSize: number, text: string, size: number, color: string): void {
  ui.font = `bold ${size}px sans-serif`;
  ui.textAlign = 'left';
  const gap = 6;
  const x = r.x + (r.w - (iconSize + gap + (ui.measureText(text)?.width ?? 0))) / 2; // 何もしない描画先では、幅 0
  drawIcon(ui, icon, x, r.y + (r.h - iconSize) / 2, iconSize, color);
  ui.fillStyle = color;
  ui.fillText(text, x + iconSize + gap, r.y + r.h / 2);
  ui.textAlign = 'center';
}

/** 題の下の絵: 海の上の桟橋に立つ 2 人と、魚 */
function drawScenery(p: CanvasRenderingContext2D, time: number): void {
  p.fillStyle = '#a9713c';
  p.fillRect(0, 284, 200, 8);
  p.fillStyle = '#6b4423';
  p.fillRect(0, 292, 200, 4);
  for (const x of [20, 95, 170]) p.fillRect(x, 296, 9, 35);
  for (const [look, x] of [['boy', 78], ['girl', 148]] as const) {
    p.save();
    p.translate(x, 284);
    p.scale(3, 3);
    drawPlayer(p, look, 0, 0, 'down', 'stand', time);
    p.restore();
  }
  drawFish(p, fishById('kuromaguro')!, 218, 438, 2, false);
  drawFish(p, fishById('raigyo')!, 36, 436, 1, false);
}

export function createTitleScene(ctx: GameContext): Scene {
  const progress = hasProgress(ctx.save.caught);
  let confirming = false;

  let time = 0;
  /** 確認を「やめる」で閉じた時の time。連打で、下の「つづきから」を押さないようにする */
  let cancelledAt = -Infinity;

  return {
    update(dt) {
      time += dt;
    },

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
      drawScenery(p, time);

      drawButton(ui, MAIN_BUTTON, '#ffd54a', '#b98a2e');
      drawLabel(ui, MAIN_BUTTON, 'play', 28, progress ? 'つづきから' : 'はじめる', 23, '#4a3200');
      if (progress) {
        drawButton(ui, RESTART_BUTTON, '#e8f1f8');
        ui.fillStyle = '#2f6fa3';
        ui.font = 'bold 15px sans-serif';
        ui.fillText('はじめから', RESTART_BUTTON.x + RESTART_BUTTON.w / 2, RESTART_BUTTON.y + RESTART_BUTTON.h / 2);
      }
      ui.fillStyle = '#ffffff';
      ui.font = '11px sans-serif';
      ui.fillText('VOICEVOX:ずんだもん', LOGICAL_W / 2, LOGICAL_H - 16);

      if (confirming) {
        p.fillStyle = 'rgba(0, 0, 0, 0.55)';
        p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        p.fillStyle = '#ffffff';
        p.fillRect(20, 125, LOGICAL_W - 40, 220);
        // 魚の記録が消えることを、絵でも見せる
        const lost = fishById('raigyo')!;
        drawFish(p, lost, 75, 160, 1, false);
        drawIcon(uiReal, 'arrow', LOGICAL_W / 2 - 11.5, 148.5, 23, '#c0392b');
        p.globalAlpha = 0.25;
        drawFish(p, lost, 195, 160, 1, true);
        p.globalAlpha = 1;
        uiReal.textAlign = 'center';
        uiReal.textBaseline = 'middle';
        uiReal.fillStyle = '#4a3200';
        uiReal.font = 'bold 18px sans-serif';
        uiReal.fillText('いままでの きろくが', LOGICAL_W / 2, 203);
        uiReal.fillText('ぜんぶ きえるよ', LOGICAL_W / 2, 227);
        uiReal.fillText('はじめから する？', LOGICAL_W / 2, 251);
        drawButton(uiReal, CONFIRM_CANCEL, '#ffd54a', '#b98a2e');
        drawLabel(uiReal, CONFIRM_CANCEL, 'back', 22, 'やめる', 18, '#4a3200');
        drawButton(uiReal, CONFIRM_OK, '#d5dde3');
        drawLabel(uiReal, CONFIRM_OK, 'trash', 17, 'けす', 15, '#43525e');
      }
    },

    onPointer(e) {
      if (e.kind !== 'down') return;
      if (confirming) {
        if (inRect(CONFIRM_CANCEL, e.x, e.y)) {
          confirming = false;
          cancelledAt = time;
        } else if (inRect(CONFIRM_OK, e.x, e.y)) {
          ctx.persist(emptySave());
          goNext(ctx, afterStart(ctx.save));
        }
        return;
      }
      if (!cornerReady(time - cancelledAt)) return;
      if (inRect(MAIN_BUTTON, e.x, e.y)) {
        ctx.save = ctx.latestSave(); // タイトルを開いている間に、別のタブで進んだ分も見る
        goNext(ctx, afterStart(ctx.save));
      } else if (progress && inRect(RESTART_BUTTON, e.x, e.y)) confirming = true;
    },
  };
}
