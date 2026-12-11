// 魚の絵（assets/fish/<魚の ID>.png）の読み込みと、画面ごとの拡大の決まり。
// 絵は pixel-asset-forge の fish 型から書き出す（README「魚の絵」）。PNG が無い魚は、placeholder.ts の仮の絵で描く。
import type { Fish } from '../core/types';

/** 魚が出る画面の種類。拡大はここだけで決める（整数倍だけ。にじむのを防ぐ） */
export type FishView = 'caught' | 'zukan' | 'reel' | 'bubble' | 'clear';

/** 影の色（placeholder.ts の仮の影と同じ） */
export const SHADOW_COLOR = '#10202c';

/** 読み込みを待つ長さ（ミリ秒）。これを過ぎたら、読めた絵だけでタイトルへ進む */
const LOAD_TIMEOUT_MS = 5000;

/**
 * 画面ごとの拡大（整数）。釣れた画面（図鑑の詳細も）は普通 4・大物 3、図鑑の一覧とクリア画面は 1、
 * 釣る画面と歩く画面の吹き出しは 2。論理解像度 270×480 に、大物 3 倍（144×72）・普通 4 倍（128×64）が収まる
 */
export function fishScale(view: FishView, fish: Pick<Fish, 'big'>): number {
  switch (view) {
    case 'caught':
      return fish.big ? 3 : 4;
    case 'zukan':
    case 'clear':
      return 1;
    case 'reel':
    case 'bubble':
      return 2;
  }
}

/** '/…/assets/fish/funa.png?x' → 'funa' */
export function spriteNameFromUrl(url: string): string {
  const file = url.split('?')[0]!.split('#')[0]!.split('/').pop() ?? '';
  return file.replace(/\.[^.]+$/, '');
}

export interface FishSprite {
  image: CanvasImageSource;
  /** 不透明な画素だけを影の色にした絵 */
  shadow: CanvasImageSource;
  w: number;
  h: number;
}

const sprites = new Map<string, FishSprite>();

export function fishSprite(id: string): FishSprite | null {
  return sprites.get(id) ?? null;
}

/** 絵の URL（ビルド時に取り込む。パス付きの base でも壊れない） */
function spriteUrls(): Record<string, string> {
  return import.meta.glob('/assets/fish/*.png', { eager: true, query: '?url', import: 'default' });
}

function makeShadow(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const c = canvas.getContext('2d')!;
  c.drawImage(image, 0, 0);
  c.globalCompositeOperation = 'source-in'; // 絵の不透明な画素だけに色を塗る
  c.fillStyle = SHADOW_COLOR;
  c.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function loadOne(name: string, url: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      try {
        sprites.set(name, { image, shadow: makeShadow(image), w: image.naturalWidth, h: image.naturalHeight });
      } catch {
        // 影が作れなければ、この魚は仮の絵で描く
      }
      resolve();
    };
    image.onerror = () => resolve();
    image.src = url;
  });
}

/** assets/fish の PNG を読み込む。読めなかった魚は無かった扱い。例外は出さない。遅いときは待ちすぎない */
export async function loadFishSprites(): Promise<void> {
  const all = Promise.all(
    Object.entries(spriteUrls()).map(([path, url]) => loadOne(spriteNameFromUrl(path), url)),
  ).then(() => undefined);
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, LOAD_TIMEOUT_MS));
  try {
    await Promise.race([all, timeout]);
  } catch {
    // 読み込みの失敗でゲームを止めない
  }
}
