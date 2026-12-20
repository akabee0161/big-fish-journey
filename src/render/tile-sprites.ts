// タイルの絵（assets/tile/<名前>.png、1 枚 16×16）の読み込み。絵は pixel-asset-forge の tile 型から書き出す（README「タイルの絵」）。
// PNG が読めなかった絵は無かった扱い。そのマスは placeholder.ts の仮の絵で描く（魚と同じ）。
import { spriteNameFromUrl } from './fish-sprites';

/** 読み込みを待つ長さ（ミリ秒）。これを過ぎたら、読めた絵だけで進む */
const LOAD_TIMEOUT_MS = 5000;

const sprites = new Map<string, CanvasImageSource>();

export function tileSprite(name: string): CanvasImageSource | null {
  return sprites.get(name) ?? null;
}

/** 絵の URL（ビルド時に取り込む。パス付きの base でも壊れない） */
function spriteUrls(): Record<string, string> {
  return import.meta.glob('/assets/tile/*.png', { eager: true, query: '?url', import: 'default' });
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

/** assets/tile の PNG を読み込む。読めなかった絵は飛ばす。例外は出さない。遅いときは待ちすぎない */
export async function loadTileSprites(): Promise<void> {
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
