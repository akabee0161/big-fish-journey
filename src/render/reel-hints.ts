// 釣る画面の手がかりの絵: はじく向きの矢印、手本の指、走る魚の泡。
import type { FlickDir } from '../game/flick';
import type { Vec2 } from '../core/types';

const ANGLE: Record<FlickDir, number> = { left: Math.PI, up: -Math.PI / 2, down: Math.PI / 2 };

/** 手本の指がはじき始める所 */
export const FINGER_START: Vec2 = { x: 150, y: 330 };

/** 角の丸い四角の道。roundRect は Safari 16 より前に無いので、弧と直線で作る */
function capsule(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
  ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  ctx.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  ctx.closePath();
}

/** 太い矢印。dir は はじく向き */
export function drawFlickArrow(
  ctx: CanvasRenderingContext2D, x: number, y: number, dir: FlickDir, size: number, fill: string, edge: string,
): void {
  const a = size;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ANGLE[dir]);
  ctx.beginPath();
  ctx.moveTo(a, 0);
  ctx.lineTo(a * 0.1, -a * 0.85);
  ctx.lineTo(a * 0.1, -a * 0.36);
  ctx.lineTo(-a, -a * 0.36);
  ctx.lineTo(-a, a * 0.36);
  ctx.lineTo(a * 0.1, a * 0.36);
  ctx.lineTo(a * 0.1, a * 0.85);
  ctx.closePath();
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = edge;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

/** 手本の指。触れている間は、始めの所からの跡と輪を出し、離している間は薄く少し下げる */
export function drawFinger(ctx: CanvasRenderingContext2D, x: number, y: number, down: boolean): void {
  ctx.save();
  if (down) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(FINGER_START.x, FINGER_START.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 21, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = down ? 1 : 0.6;
  ctx.translate(x, y + (down ? 0 : 7));
  ctx.rotate(-0.35);
  ctx.fillStyle = '#ffd9b8';
  ctx.strokeStyle = '#5a3420';
  ctx.lineWidth = 3;
  capsule(ctx, -10, -10, 20, 66, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff1e4';
  capsule(ctx, -5.5, -6, 11, 13, 5);
  ctx.fill();
  ctx.restore();
}

/** 走る魚の泡。(x, y) は魚の中心。need は はじく向き＝逃げる向きの反対で、泡はそちら側に残る */
export function drawBubbles(ctx: CanvasRenderingContext2D, x: number, y: number, need: FlickDir, time: number): void {
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 6; i++) {
    const a = (time * 3 + i / 6) % 1;
    const spread = ((i * 13) % 26) - 13;
    const bx = need === 'left' ? x - 34 - a * 26 + (i % 3) * 9 : x + spread;
    const by = need === 'left' ? y + spread - a * 10 : need === 'up' ? y - 18 - a * 26 : y + 18 + a * 26;
    ctx.fillRect(Math.round(bx), Math.round(by), 3, 3);
  }
}
