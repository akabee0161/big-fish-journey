// 10 か所の印と、歩く画面の左上に出す、いまいる場所の札。
import type { AreaId } from '../core/types';
import { AREAS } from '../data/areas';
import { path2d } from './icons';
import { AREA_COLORS } from './placeholder';
import { capsule } from './shapes';

/** 印の図形（24×24）。fill は塗るパス、line は線で描くパス、tilt はまん中で回す度 */
export type AreaMark = { fill: string; line?: string; lineWidth?: number; tilt?: number; ink: string };

export const AREA_MARKS: Record<AreaId, AreaMark> = {
  pond: {
    fill: 'M5.5 5.5a1.7 1.7 0 0 1 3.4 0v5a1.7 1.7 0 0 1-3.4 0zM15 4a1.7 1.7 0 0 1 3.4 0v5a1.7 1.7 0 0 1-3.4 0zM10.6 18C11 13 10.8 9 9.8 5.5c3 3.5 3.6 8 3.3 12.5zM19 18c0-4 .8-7 3.2-9.5C21.5 12 21.3 15 21 18zM4.8 18C4.6 15 4 12.5 1.8 10.5 5 11.8 6.5 14.5 6.7 18z',
    line: 'M7.2 12v6M16.7 11v7M2 20.5q2.5-1.8 5 0t5 0 5 0 5 0',
    lineWidth: 1.4,
    ink: '#ffffff',
  },
  brook: {
    fill: 'M9 1.5h6.5c-1.5 4 5 5.5 5 10.5S15.5 16.5 17 22.5H3C2 15.5 10 15.5 10 11S7.3 6.5 9 1.5zM11.7 4.5c-.3 1.3 0 2.3.8 3.3l1.3-.8c-.6-.8-.8-1.5-.6-2.5zM14 10c.8 1.8.3 3.2-1.2 4.7l1.2 1.1c2-2 2.7-4.1 1.6-6.4zM8.5 18c-1 .8-1.6 1.6-1.9 2.8h1.7c.2-.7.6-1.2 1.2-1.7z',
    ink: '#ffffff',
  },
  stream: {
    fill: 'M9 3 1 21h22L16 8l-3 5zM9 7.5l2.2 5-2.2 1.3-2.2-1.3z',
    ink: '#ffffff',
  },
  beach: {
    fill: 'M12 1.5C5.5 1.5 1.5 6 1 12q2.7-2.4 5.5 0 2.7-2.4 5.5 0 2.7-2.4 5.5 0 2.7-2.4 5.5 0C22.5 6 18.5 1.5 12 1.5zM11.2 3C8 4.5 6.7 7.3 6.3 10.2l1.3.3C8 7.5 9 5 11.5 3.8zM12.8 3l-.3.8C15 5 16 7.5 16.4 10.5l1.3-.3C17.3 7.3 16 4.5 12.8 3z',
    line: 'M12 12v8.5',
    lineWidth: 2,
    tilt: 18,
    ink: '#4a3200',
  },
  tideflat: {
    fill: 'M12 10c-4.5 0-7 2-7 5s3 5 7 5 7-2 7-5-2.5-5-7-5zM8.5 5.5h2V9h-2zM13.5 5.5h2V9h-2zM5 12C1.5 11 .5 7.5 2.5 3.5L4.5 7 7 4c1 3 .5 5.5-1 7zM19 12c3.5-1 4.5-4.5 2.5-8.5L19.5 7 17 4c-1 3-.5 5.5 1 7zM4 15.5 1 17v2.5l3.5-2zM20 15.5 23 17v2.5l-3.5-2zM6 19l-2 2.5h3L8 20zM18 19l2 2.5h-3L16 20z',
    ink: '#ffffff',
  },
  rocky: {
    fill: 'M1.5 17.5 4 11l3-1 1.5-5L13 2.5l3 3.5.8 6.5-2.8 5zM15.5 17.5l2.3-4.5 2.7.5 2 4zM18.5 4.5a1.3 1.3 0 1 0 2.6 0 1.3 1.3 0 0 0-2.6 0zM19.5 8.5a1 1 0 1 0 2 0 1 1 0 0 0-2 0z',
    line: 'M1.5 21q2.6-2 5.2 0t5.3 0 5.3 0 5.2 0',
    lineWidth: 2,
    ink: '#ffffff',
  },
  port: {
    fill: 'M12 1.5a3 3 0 0 0-1.5 5.6V9H7v2.5h3.5v8C7.5 19 5.5 17 5 14.5l1.8.8L4.5 11 1.5 15.5l1.6-.5C4 19.5 7.5 22.5 12 22.5s8-3 8.9-7.5l1.6.5L19.5 11l-2.3 4.3 1.8-.8c-.5 2.5-2.5 4.5-5.5 5v-8H17V9h-3.5V7.1A3 3 0 0 0 12 1.5zm0 2a1 1 0 1 1 0 2 1 1 0 0 1 0-2z',
    ink: '#ffffff',
  },
  offshore: {
    fill: 'M11 1.5V13H3zM13 4.5V13h7zM2 14.5h20L18.5 19h-13zM2 20.5h20v2H2z',
    ink: '#ffffff',
  },
  coral: {
    fill: 'M6 22.5c1-2 3-2.8 6-2.8s5 .8 6 2.8z',
    line: 'M12 20v-6M12 17.5 6.5 13V8M6.5 13 2.5 10.5M6.5 9.5 4 6.5M12 14 9.8 9V4M10 7.5 7.8 5M12 15l5-4.5V5M17 10.5l4.5-1.5M17 7.5l2.5-3M12 13l2-4.5V3.5',
    lineWidth: 2,
    ink: '#ffffff',
  },
  deep: {
    fill: 'M2.5 14.5C2.5 10.5 7 8 12 8s7.5 3 7.5 3L23 8.5v12L19.5 18S17 22 12 22c-4 0-7.5-1.8-9-4.5l6-.5zM9 11a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM10 7.5C9.5 4.5 7.8 3.5 6 4.2L5.3 2.7C8.5 1.3 11.3 3 11.7 7.3zM4 2a2.2 2.2 0 1 0 0 4.4A2.2 2.2 0 0 0 4 2z',
    ink: '#ffffff',
  },
};

/** 場所の印。色の付いた角の丸い四角に、図形を描く。x・y は左上 */
export function drawAreaMark(ctx: CanvasRenderingContext2D, area: AreaId, x: number, y: number, size: number): void {
  const mark = AREA_MARKS[area];
  ctx.save();
  capsule(ctx, x, y, size, size, size * 0.2);
  ctx.fillStyle = AREA_COLORS[area];
  ctx.fill();
  const inner = size * 0.77;
  ctx.translate(x + (size - inner) / 2, y + (size - inner) / 2);
  ctx.scale(inner / 24, inner / 24);
  if (mark.tilt) {
    ctx.translate(12, 12);
    ctx.rotate((mark.tilt * Math.PI) / 180);
    ctx.translate(-12, -12);
  }
  ctx.fillStyle = mark.ink;
  ctx.fill(path2d(mark.fill), 'evenodd');
  if (mark.line) {
    ctx.strokeStyle = mark.ink;
    ctx.lineWidth = mark.lineWidth ?? 2;
    ctx.lineCap = 'round';
    ctx.stroke(path2d(mark.line));
  }
  ctx.restore();
}

/** 場所の札の位置と高さ。幅は名前の長さで変わる */
export const AREA_BADGE = { x: 6, y: 6, h: 40 };

/** いまいる場所の札（印と名前） */
export function drawAreaBadge(ui: CanvasRenderingContext2D, area: AreaId): void {
  const { x, y, h } = AREA_BADGE;
  const name = AREAS[area].name;
  ui.save();
  ui.font = 'bold 17px sans-serif';
  // 描画先が空のとき（テスト）は、幅 0
  const w = 42 + (ui.measureText(name)?.width ?? 0) + 12;
  capsule(ui, x, y, w, h, 7);
  ui.fillStyle = '#ffffff';
  ui.fill();
  ui.strokeStyle = '#4a3200';
  ui.lineWidth = 2;
  ui.stroke();
  drawAreaMark(ui, area, 12, 11, 30);
  ui.fillStyle = '#4a3200';
  ui.textAlign = 'left';
  ui.textBaseline = 'middle';
  ui.fillText(name, 48, y + h / 2);
  ui.restore();
}
