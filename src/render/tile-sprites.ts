// 歩く画面の絵の読み込み。マスの絵（assets/tile/<名前>.png、1 枚 16×16）と、マスからはみ出す物（assets/stand/<名前>.png、大きさは絵ごと）。
// 絵は pixel-asset-forge の tile 型と stand 型から書き出す（docs/development.md「タイルの絵」）。
// PNG が読めなかった絵は無かった扱い。そのマスは placeholder.ts の仮の絵で描く（魚と同じ）。
import { spriteNameFromUrl } from './fish-sprites';

/** 読み込みを待つ長さ（ミリ秒）。これを過ぎたら、読めた絵だけで進む */
const LOAD_TIMEOUT_MS = 5000;

const tiles = new Map<string, HTMLImageElement>();
const stands = new Map<string, HTMLImageElement>();

export function tileSprite(name: string): HTMLImageElement | null {
  return tiles.get(name) ?? null;
}

/** マスからはみ出す物の絵 */
export function standSprite(name: string): HTMLImageElement | null {
  return stands.get(name) ?? null;
}

/** 絵の URL（ビルド時に取り込む。パス付きの base でも壊れない） */
function tileUrls(): Record<string, string> {
  return import.meta.glob('/assets/tile/*.png', { eager: true, query: '?url', import: 'default' });
}
function standUrls(): Record<string, string> {
  return import.meta.glob('/assets/stand/*.png', { eager: true, query: '?url', import: 'default' });
}

function loadOne(into: Map<string, HTMLImageElement>, name: string, url: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      into.set(name, image);
      resolve();
    };
    image.onerror = () => resolve();
    image.src = url;
  });
}

/** assets/tile と assets/stand の PNG を読み込む。読めなかった絵は飛ばす。例外は出さない。遅いときは待ちすぎない */
export async function loadTileSprites(): Promise<void> {
  const load = (into: Map<string, HTMLImageElement>, urls: Record<string, string>) =>
    Object.entries(urls).map(([path, url]) => loadOne(into, spriteNameFromUrl(path), url));
  const all = Promise.all([...load(tiles, tileUrls()), ...load(stands, standUrls())]).then(() => undefined);
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, LOAD_TIMEOUT_MS));
  try {
    await Promise.race([all, timeout]);
  } catch {
    // 読み込みの失敗でゲームを止めない
  }
}
