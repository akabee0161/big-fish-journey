// 船の行き先を選ぶ画面と、着くまでの暗転。歩く画面（walk.ts）の中の状態として出す。
import type { AreaId } from '../core/types';
import { AREAS } from '../data/areas';
import { FAR } from '../data/shore-decor';
import { SHORES } from '../data/shores';
import { reelSprite } from '../render/reel-sprites';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';

type Rect = { x: number; y: number; w: number; h: number };

export type SailChoice = { kind: 'go'; area: AreaId } | { kind: 'cancel' };
export type Card = { area: AreaId; open: boolean } & Rect;

const CARD_W = 230;
const CARD_H = 100;
const CARD_GAP = 12;
const CARD_TOP = 64;
const CARD_X = (LOGICAL_W - CARD_W) / 2;
/** カードの下の、名前を書く帯の高さ */
const NAME_H = 32;
/** カードの絵の、水面の高さ（カードの上から） */
const WATERLINE = 50;

export const CANCEL_BUTTON: Rect = { x: 75, y: 408, w: 120, h: 48 };

const inRect = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** 行き先のカード。上から縦に並べる */
export function menuCards(list: { area: AreaId; open: boolean }[]): Card[] {
  return list.map(({ area, open }, i) => ({ area, open, x: CARD_X, y: CARD_TOP + i * (CARD_H + CARD_GAP), w: CARD_W, h: CARD_H }));
}

/** 押した所の選択。まだの行き先・何も無い所は null */
export function choiceAt(cards: Card[], x: number, y: number): SailChoice | null {
  if (inRect(CANCEL_BUTTON, x, y)) return { kind: 'cancel' };
  const card = cards.find((c) => inRect(c, x, y));
  return card?.open ? { kind: 'go', area: card.area } : null;
}

/** 塗った影。画面を開いている間は毎コマ描くので、絵と色ごとに 1 枚だけ作って使い回す */
const silhouettes = new WeakMap<HTMLImageElement, Map<string, HTMLCanvasElement>>();

/** 絵の形を 1 色で塗ったもの */
function silhouette(img: HTMLImageElement, color: string): HTMLCanvasElement {
  const made = silhouettes.get(img) ?? new Map<string, HTMLCanvasElement>();
  silhouettes.set(img, made);
  const kept = made.get(color);
  if (kept) return kept;
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  made.set(color, c);
  return c;
}

/** 開いた行き先は、釣る画面の遠くの景色と水の色。まだの行き先は、同じ形の影 */
function drawView(p: CanvasRenderingContext2D, c: Card): void {
  const far = reelSprite(FAR[c.area]);
  const viewH = c.h - NAME_H;
  p.save();
  p.beginPath();
  p.rect(c.x, c.y, c.w, viewH);
  p.clip();
  p.imageSmoothingEnabled = false;
  p.fillStyle = c.open ? '#bfe6f5' : '#5b6b78';
  p.fillRect(c.x, c.y, c.w, viewH);
  if (far) {
    // 景色の全体が入るように 1 倍で、横につなげて並べる
    const img = c.open ? far : silhouette(far, '#2b3640');
    const first = Math.round((c.w - far.width) / 2) - far.width;
    for (let x = first; x < c.w; x += far.width) p.drawImage(img, c.x + x, c.y + WATERLINE - far.height);
  }
  p.fillStyle = c.open ? SHORES[c.area].water[0]! : '#2b3640';
  p.fillRect(c.x, c.y + WATERLINE, c.w, viewH - WATERLINE);
  p.restore();
}

export function drawSailMenu(p: CanvasRenderingContext2D, ui: CanvasRenderingContext2D, cards: Card[]): void {
  p.fillStyle = 'rgba(7, 20, 40, 0.7)';
  p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  ui.textAlign = 'center';
  ui.textBaseline = 'middle';
  ui.fillStyle = '#ffffff';
  ui.font = 'bold 24px sans-serif';
  ui.fillText('どこへ いく？', LOGICAL_W / 2, 36);

  for (const c of cards) {
    p.fillStyle = c.open ? '#ffd54a' : '#2b3640';
    p.fillRect(c.x - 3, c.y - 3, c.w + 6, c.h + 6);
    p.fillStyle = c.open ? '#ffffff' : '#3d4a56';
    p.fillRect(c.x, c.y, c.w, c.h);
    drawView(p, c);
    ui.fillStyle = c.open ? '#4a3200' : '#aab6c0';
    ui.font = 'bold 20px sans-serif';
    ui.fillText(c.open ? AREAS[c.area].name : '？？？', c.x + c.w / 2, c.y + c.h - NAME_H / 2);
  }

  const b = CANCEL_BUTTON;
  p.fillStyle = '#bfc9d1';
  p.fillRect(b.x, b.y, b.w, b.h);
  ui.fillStyle = '#2b3640';
  ui.font = 'bold 18px sans-serif';
  ui.fillText('やめる', b.x + b.w / 2, b.y + b.h / 2);
}

/** 暗くなるまで・明るくなるまでの長さ（それぞれ、秒） */
export const SAIL_FADE = 0.5;

/** 出発から t 秒の、黒の濃さ（0〜1）と、もう着いた側か・終わったか */
export function sailFade(t: number): { dark: number; arrived: boolean; done: boolean } {
  const arrived = t >= SAIL_FADE;
  const dark = arrived ? Math.max(0, 2 - t / SAIL_FADE) : Math.max(0, t / SAIL_FADE);
  return { dark, arrived, done: t >= SAIL_FADE * 2 };
}
