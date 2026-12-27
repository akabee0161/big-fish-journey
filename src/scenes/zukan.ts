import { cancelPendingVoice, playVoice, preloadVoice } from '../audio/voice';
import type { Fish } from '../core/types';
import { AREAS } from '../data/areas';
import { areaCounts } from '../game/progress';
import { CORNER_BUTTON, cornerReady, drawCornerButton } from '../render/corner-button';
import { fitFont } from '../render/fit-text';
import { fishScale } from '../render/fish-sprites';
import { drawIcon } from '../render/icons';
import { AREA_COLORS, drawFish } from '../render/placeholder';
import { capsule } from '../render/shapes';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import type { GameContext } from './context';
import type { Scene } from './scene';
import {
  CELL_H,
  CELL_W,
  HEADER_H,
  SECTION_HEAD_H,
  VIEW,
  cellAt,
  clampScroll,
  isTap,
  layoutZukan,
  progressAt,
  progressCell,
  progressMark,
} from './zukan-layout';

/** 詳しい画面の × の絵（押す所は、名前の外のどこでも閉じる） */
const DETAIL_CLOSE = { x: 210, y: 93, w: 36, h: 36 };
const DETAIL = { x: 20, y: 110, w: 230, h: 250 };
/** 詳細の名前を押せる範囲（声を鳴らす） */
const DETAIL_NAME = { x: 30, y: 260, w: 210, h: 46 };

/** 何もしない描画先 */
const NOOP_UI = new Proxy({}, { get: () => () => {}, set: () => true }) as unknown as CanvasRenderingContext2D;

const inRect = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** 詳しい画面の名前。押すと声が鳴るので、黄色のボタンにしてスピーカーの絵を並べる */
function drawDetailName(ui: CanvasRenderingContext2D, name: string): void {
  ui.textAlign = 'left';
  fitFont(ui, name, 26, 166);
  const textW = ui.measureText(name)?.width ?? 0;
  const w = 8 + textW + 6 + 22 + 8;
  const x = (LOGICAL_W - w) / 2;
  const y = 259;
  capsule(ui, x, y + 3, w, 42, 7);
  ui.fillStyle = '#b98a2e';
  ui.fill();
  capsule(ui, x, y, w, 42, 7);
  ui.fillStyle = '#ffd54a';
  ui.fill();
  ui.fillStyle = '#4a3200';
  ui.fillText(name, x + 8, y + 21);
  drawIcon(ui, 'speaker', x + 8 + textW + 6, y + 10, 22, '#4a3200');
}

/** 一覧のマスの名前。x は中央 */
function drawCellName(ui: CanvasRenderingContext2D, name: string, x: number, y: number, maxW: number): void {
  ui.fillStyle = '#4a3200';
  ui.textAlign = 'center';
  fitFont(ui, name, 14, maxW);
  ui.fillText(name, x, y);
}

/** 一覧のマスの、つった数。x は「×」の左 */
function drawCellCount(ui: CanvasRenderingContext2D, n: number, x: number, y: number): void {
  ui.textAlign = 'left';
  ui.font = 'bold 16px sans-serif';
  ui.fillStyle = '#8a6a30';
  ui.fillText('×', x, y);
  const sign = ui.measureText('×')?.width ?? 0; // 詳しい画面を開いている間は、何もしない描画先
  ui.fillStyle = '#4a3200';
  ui.fillText(`${n}`, x + 3 + sign, y);
}

/** 詳しい画面の、つった数（魚の絵と × 数） */
function drawDetailCount(ui: CanvasRenderingContext2D, n: number): void {
  const text = `× ${n}`;
  ui.textAlign = 'left';
  ui.font = 'bold 16px sans-serif';
  const x = (LOGICAL_W - (22 + 5 + (ui.measureText(text)?.width ?? 0))) / 2;
  drawIcon(ui, 'fish', x, 332, 22, '#8a6a30');
  ui.fillStyle = '#4a3200';
  ui.fillText(text, x + 27, 343);
}

export function createZukanScene(ctx: GameContext): Scene {
  const caught = ctx.save.caught;
  const { sections, contentH } = layoutZukan(caught);
  let scroll = 0;
  let drag: { id: number; startX: number; startY: number; lastY: number } | null = null;
  let detail: Fish | null = null;
  /** 詳しい画面を開いてからの時間（秒）。魚を動かす */
  let detailTime = 0;
  /** 図鑑を開いてからの時間（秒）。右上の × の連打を無視する */
  let shownFor = 0;
  /** 詳しい画面を × で閉じた時の shownFor。連打で、下の一覧や進み具合を押さないようにする */
  let closedAt = -Infinity;

  return {
    update(dt) {
      detailTime += dt;
      shownFor += dt;
    },

    draw(p, uiReal) {
      // 詳細を開いている間は、下の一覧の文字を出さない（文字の層は絵の層の上に重なるため）
      const ui = detail ? NOOP_UI : uiReal;
      p.fillStyle = '#f4ecd8';
      p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 上の帯: 本の絵と ×
      p.fillStyle = '#c0392b';
      p.fillRect(0, 0, LOGICAL_W, HEADER_H - 2);
      drawIcon(ui, 'book', 10, 7, 34, '#ffffff');
      drawCornerButton(ui, 'close');

      // 上: 場所ごとの進み具合（色の印・数・魚の印）
      sections.forEach((s, i) => {
        const { x, y } = progressCell(i);
        const c = areaCounts(s.area, caught);
        p.fillStyle = AREA_COLORS[s.area];
        p.fillRect(x + 4, y + 4, 14, 14);
        for (let k = 0; k < c.total; k++) {
          p.fillStyle = k < c.caught ? AREA_COLORS[s.area] : '#c9c2ad';
          const m = progressMark(i, k);
          p.fillRect(m.x, m.y, m.w, m.h);
        }
        ui.fillStyle = '#4a3200';
        ui.textAlign = 'left';
        ui.textBaseline = 'middle';
        ui.font = 'bold 11px sans-serif';
        ui.fillText(`${c.caught}/${c.total}`, x + 21, y + 12);
      });

      // 魚の一覧（縦にスクロール）
      p.save();
      p.beginPath();
      p.rect(0, VIEW.y, LOGICAL_W, VIEW.h);
      p.clip();
      ui.save();
      ui.beginPath();
      ui.rect(0, VIEW.y, LOGICAL_W, VIEW.h);
      ui.clip();
      const top = VIEW.y - scroll;
      for (const s of sections) {
        const hy = top + s.headerY;
        p.fillStyle = AREA_COLORS[s.area];
        p.fillRect(8, hy, LOGICAL_W - 16, SECTION_HEAD_H - 4);
        const c = areaCounts(s.area, caught);
        ui.fillStyle = '#ffffff';
        ui.textAlign = 'left';
        ui.textBaseline = 'middle';
        ui.font = 'bold 14px sans-serif';
        ui.fillText(AREAS[s.area].name, 14, hy + 9);
        ui.textAlign = 'right';
        ui.fillText(`${c.caught} / ${c.total}`, LOGICAL_W - 14, hy + 9);
        for (const cell of s.cells) {
          const cy = top + cell.y;
          const n = caught[cell.fish.id] ?? 0;
          p.fillStyle = n > 0 ? '#ffffff' : '#e6dfca';
          p.fillRect(cell.x, cy, cell.w, CELL_H);
          if (cell.fish.legend) {
            // 横幅いっぱいのマス: 左に絵（80×40）、右に名前と数
            drawFish(p, cell.fish, cell.x + 56, cy + CELL_H / 2, fishScale('zukan', cell.fish), false, undefined, true);
            drawCellName(ui, cell.fish.name, cell.x + 175, cy + 18, 140);
            drawCellCount(ui, n, cell.x + 153, cy + 41);
            continue;
          }
          // 名前は、マスの幅いっぱいの上の段に置く（長い名前も読める大きさで収まるように）。絵と数は下の段
          drawFish(p, cell.fish, cell.x + 34, cy + 40, fishScale('zukan', cell.fish), n === 0, undefined, true);
          if (n > 0) {
            drawCellName(ui, cell.fish.name, cell.x + CELL_W / 2, cy + 14, CELL_W - 8);
            drawCellCount(ui, n, cell.x + 65, cy + 42);
          } else {
            p.fillStyle = AREA_COLORS[cell.fish.area];
            p.fillRect(cell.x + CELL_W - 18, cy + 8, 10, 10);
          }
        }
      }
      ui.restore();
      p.restore();

      // 詳細
      if (detail) {
        const d = DETAIL;
        p.fillStyle = 'rgba(0, 0, 0, 0.5)';
        p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        p.fillStyle = '#ffffff';
        p.fillRect(d.x, d.y, d.w, d.h);
        p.fillStyle = AREA_COLORS[detail.area];
        p.fillRect(d.x, d.y, d.w, 6);
        drawFish(p, detail, LOGICAL_W / 2 - (detail.legend ? 0 : 10), d.y + 80, fishScale('detail', detail), false, detailTime * 1000, true);
        uiReal.textBaseline = 'middle';
        drawDetailName(uiReal, detail.name);
        uiReal.fillStyle = '#4a3200';
        uiReal.textAlign = 'center';
        uiReal.font = 'bold 15px sans-serif';
        uiReal.fillText(AREAS[detail.area].name, LOGICAL_W / 2, d.y + 208);
        drawDetailCount(uiReal, caught[detail.id] ?? 0);
        drawCornerButton(uiReal, 'close', DETAIL_CLOSE);
      }
    },

    onPointer(e) {
      if (detail) {
        if (e.kind !== 'down') return;
        if (inRect(DETAIL_NAME, e.x, e.y)) playVoice(detail.id);
        else {
          closedAt = shownFor;
          detail = null;
          cancelPendingVoice(); // 読み込みが遅いと、次の魚の画面で前の名前が鳴る
        }
        return;
      }
      if (e.kind === 'down' && !cornerReady(shownFor - closedAt)) return;
      if (e.kind === 'down') {
        if (inRect(CORNER_BUTTON, e.x, e.y)) {
          if (!cornerReady(shownFor)) return; // 歩く画面の本を連打しても、すぐ閉じない
          ctx.go('walk');
          return;
        }
        const place = progressAt(e.x, e.y, sections.length);
        if (place !== null) {
          drag = null; // 一覧に置いたままの指を離しても、飛んだ先の魚を開かない
          scroll = clampScroll(sections[place]!.headerY, contentH, VIEW.h);
          return;
        }
        if (e.y >= VIEW.y && e.y < VIEW.y + VIEW.h) drag = { id: e.id, startX: e.x, startY: e.y, lastY: e.y };
      } else if (e.kind === 'move') {
        if (drag && drag.id === e.id) {
          scroll = clampScroll(scroll - (e.y - drag.lastY), contentH, VIEW.h);
          drag.lastY = e.y;
        }
      } else if (drag && drag.id === e.id) {
        if (e.kind === 'up' && isTap(drag.startX, drag.startY, e.x, e.y)) {
          const fish = cellAt(sections, e.x, e.y, scroll);
          if (fish && (caught[fish.id] ?? 0) > 0) {
            detail = fish;
            preloadVoice(fish.id);
            detailTime = 0;
          }
        }
        drag = null;
      }
    },
  };
}
