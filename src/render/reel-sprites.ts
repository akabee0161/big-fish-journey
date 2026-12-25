// 釣る画面の部品の絵（assets/reel/<名前>.png）の読み込み。絵は pixel-asset-forge の scene 型から書き出す。
// PNG が読めなかった部品は無かった扱い。底は材質の色で塗り、ほかは描かない。
import { spriteNameFromUrl } from './fish-sprites';

/** 読み込みを待つ長さ（ミリ秒）。これを過ぎたら、読めた絵だけで進む */
const LOAD_TIMEOUT_MS = 5000;

const sprites = new Map<string, HTMLImageElement>();

export function reelSprite(name: string): HTMLImageElement | null {
  return sprites.get(name) ?? null;
}

function spriteUrls(): Record<string, string> {
  return import.meta.glob('/assets/reel/*.png', { eager: true, query: '?url', import: 'default' });
}

function loadOne(name: string, url: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      sprites.set(name, image);
      resolve();
    };
    image.onerror = () => resolve();
    image.src = url;
  });
}

/** assets/reel の PNG を読み込む。読めなかった絵は飛ばす。例外は出さない。遅いときは待ちすぎない */
export async function loadReelSprites(): Promise<void> {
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
