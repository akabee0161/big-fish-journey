// 主人公の絵（assets/player/<boy|girl>.png のシートと、釣る画面の 1 コマ <boy|girl>_reel(_mid|_high).png）の読み込み。
// 絵は pixel-asset-forge の unit 型から書き出す（docs/development.md「主人公の絵」）。PNG が読めなければ無かった扱いで、仮の絵で描く。
import type { Look } from '../save/save';
import { spriteNameFromUrl } from './fish-sprites';

/** 読み込みを待つ長さ（ミリ秒）。これを過ぎたら、読めた絵だけで進む */
const LOAD_TIMEOUT_MS = 5000;

const sprites = new Map<string, CanvasImageSource>();

/** 歩く・止まる・投げるのシート（32×32 のコマ、12 行 × 4 列） */
export function playerSheet(look: Look): CanvasImageSource | null {
  return sprites.get(look) ?? null;
}

const REEL_SUFFIX = ['_reel', '_reel_mid', '_reel_high'] as const;

/** 釣る画面の 1 コマ（32×32）。level は糸の張りの段（0 ゆるい・1 半分・2 強い）。その段の絵が無ければゆるい段の絵 */
export function playerReel(look: Look, level: 0 | 1 | 2 = 0): CanvasImageSource | null {
  return sprites.get(`${look}${REEL_SUFFIX[level]}`) ?? sprites.get(`${look}_reel`) ?? null;
}

function spriteUrls(): Record<string, string> {
  return import.meta.glob('/assets/player/*.png', { eager: true, query: '?url', import: 'default' });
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

/** assets/player の PNG を読み込む。読めなかった絵は飛ばす。例外は出さない。遅いときは待ちすぎない */
export async function loadPlayerSprites(): Promise<void> {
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
