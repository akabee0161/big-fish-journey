// 頼む人と大工の絵（assets/people/<場所の ID か carpenter>.png。32×32 のコマを横に 2 つ。大工だけ 4 列 × 5 行で、1 行目が止まる 2 つと木づちをふるう 2 つ、2〜5 行目が下・上・左・右へ歩く 4 つ）の読み込み。
// 絵は pixel-asset-forge の unit 型から書き出す（docs/development.md「頼む人の絵」）。PNG が読めなければ無かった扱いで、仮の絵で描く。
import type { PersonName } from '../game/journey';
import { spriteNameFromUrl } from './fish-sprites';

/** 読み込みを待つ長さ（ミリ秒）。これを過ぎたら、読めた絵だけで進む */
const LOAD_TIMEOUT_MS = 5000;

const sprites = new Map<string, CanvasImageSource>();

export function personSheet(name: PersonName): CanvasImageSource | null {
  return sprites.get(name) ?? null;
}

function spriteUrls(): Record<string, string> {
  return import.meta.glob('/assets/people/*.png', { eager: true, query: '?url', import: 'default' });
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

/** assets/people の PNG を読み込む。読めなかった絵は飛ばす。例外は出さない。遅いときは待ちすぎない */
export async function loadPeopleSprites(): Promise<void> {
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
