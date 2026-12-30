// 会話の立ち絵（assets/illust/<名前>.png。透明の背景の全身絵）の読み込み。
// 絵は illust-asset-forge の cutouts から書き出す（docs/development.md「会話の立ち絵」）。読めない絵の人は出さず、吹き出しだけになる。
import { spriteNameFromUrl } from './fish-sprites';
import type { PortraitName } from './portrait-layout';

/** 話していない方を暗くする色（明るさ 50%） */
const DIM = 'rgba(0, 0, 0, 0.5)';

const sprites = new Map<string, HTMLImageElement>();
const dimmedSprites = new Map<string, HTMLCanvasElement>();

/** 初めて求められたときに 1 度だけ作る。ctx.filter は古い iOS の Safari で効かないので使わない */
function dim(image: HTMLImageElement): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = DIM;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

export function portrait(name: PortraitName, dimmed: boolean): CanvasImageSource | null {
  const image = sprites.get(name);
  if (!image) return null;
  if (!dimmed) return image;
  let dark = dimmedSprites.get(name) ?? null;
  if (!dark) {
    dark = dim(image);
    if (dark) dimmedSprites.set(name, dark);
  }
  return dark;
}

export function portraitSize(name: PortraitName): { w: number; h: number } | null {
  const image = sprites.get(name);
  return image ? { w: image.naturalWidth, h: image.naturalHeight } : null;
}

function spriteUrls(): Record<string, string> {
  return import.meta.glob('/assets/illust/*.png', { eager: true, query: '?url', import: 'default' });
}

/** assets/illust の PNG の読み込みを始めて、すぐ戻る。後から読めた絵も使う。例外は出さない */
export function loadIllustSprites(): void {
  for (const [path, url] of Object.entries(spriteUrls())) {
    const image = new Image();
    image.onload = () => sprites.set(spriteNameFromUrl(path), image);
    image.src = url;
  }
}
