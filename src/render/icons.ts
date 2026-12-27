// 言葉のかわりに見せるアイコン。24×24 の図形のパスで持ち、文字の層（ui）に描く。

export type IconName = 'play' | 'close' | 'lock' | 'down' | 'arrow' | 'speaker' | 'back' | 'trash' | 'book' | 'fish';

const ICONS: Record<IconName, string> = {
  play: 'M6 3v18l15-9z',
  close: 'M4 6.5 6.5 4 12 9.5 17.5 4 20 6.5 14.5 12l5.5 5.5-2.5 2.5-5.5-5.5L6.5 20 4 17.5 9.5 12z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10zm2.5 0h5V7a2.5 2.5 0 0 0-5 0z',
  down: 'M3 7h18L12 19z',
  arrow: 'M2 10h12V5l8 7-8 7v-5H2z',
  speaker: 'M3 9v6h4l5 4V5L7 9zM14.5 8.5a5 5 0 0 1 0 7l1.4 1.4a7 7 0 0 0 0-9.8zM17.4 5.6a9 9 0 0 1 0 12.8l1.4 1.4a11 11 0 0 0 0-15.6z',
  back: 'M10 4v5c7 0 11 4 12 11-3-4-6-5.5-12-5.5V20L2 12z',
  trash: 'M9 2h6l1 2h5v3H3V4h5zM5 9h14l-1.5 13h-11z',
  book: 'M1.5 4.5C5 3 8.5 3.2 11.2 5.2V20C8.5 18 5 17.8 1.5 19.3zM12.8 5.2C15.5 3.2 19 3 22.5 4.5v14.8C19 17.8 15.5 18 12.8 20z',
  fish: 'M1.5 12C4 7.5 7.5 5.5 11.5 5.5c3 0 5.2 1.3 7 3.7L22.5 5.5v13l-4-3.7c-1.8 2.4-4 3.7-7 3.7-4 0-7.5-2-10-6.5zM7 9a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
};

/** 手の絵。指先が (0, 0) */
const HAND = {
  outline: 'M-9 0a9 9 0 0 1 18 0v28q6-5 11 1 6-4 10 2 7-3 9 4v22q0 20-20 20H8Q-2 77-8 66L-20 46q-3-9 5-9l6 6z',
  knuckles: 'M9 28v12M20 30v10M30 32v9',
};

const made = new Map<string, Path2D>();
/** パスの文字列から作った道。Path2D はブラウザにしか無いので、描くときに作ってためる */
export function path2d(d: string): Path2D {
  let path = made.get(d);
  if (!path) made.set(d, (path = new Path2D(d)));
  return path;
}

/** アイコンを描く。x・y は左上。edge を渡すと、その色で縁を付ける */
export function drawIcon(
  ctx: CanvasRenderingContext2D, name: IconName, x: number, y: number, size: number, color: string, edge?: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.stroke(path2d(ICONS[name]));
  }
  ctx.fillStyle = color;
  ctx.fill(path2d(ICONS[name]), 'evenodd');
  ctx.restore();
}

/** 動く ▼ の揺れ。0〜px を約 1.6 秒で往復する */
export function bob(time: number, px = 6): number {
  return (px * (1 - Math.cos((time * Math.PI * 2) / 1.6))) / 2;
}

/** 指さす手。x・y は指先 */
export function drawHand(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate((-20 * Math.PI) / 180);
  ctx.fillStyle = '#ffd9b8';
  ctx.strokeStyle = '#5a3420';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.fill(path2d(HAND.outline));
  ctx.stroke(path2d(HAND.outline));
  ctx.stroke(path2d(HAND.knuckles));
  ctx.restore();
}
