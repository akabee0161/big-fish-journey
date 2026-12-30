// 魚の絵（assets/fish/<魚の ID>.png、1 匹 1 枚のシート）の読み込みと、コマの選び方・画面ごとの拡大の決まり。
// 絵は pixel-asset-forge の fish 型から書き出す（docs/development.md「魚の絵」）。PNG が無い魚は、placeholder.ts の仮の絵で描く。
import type { Fish } from '../core/types';

/** 魚が出る画面の種類。拡大はここだけで決める（整数倍だけ。にじむのを防ぐ） */
export type FishView = 'caught' | 'detail' | 'zukan' | 'reel' | 'bubble' | 'clear';

/** 影の色（placeholder.ts の仮の影と同じ） */
export const SHADOW_COLOR = '#10202c';

/** 影の中でも元の色で光る所の色（竿先の光など）。実物が自分で光る魚と、背の点で見分ける「ほしの さかな」だけ。色は forge の palette/swatches/<ID>.json と同じ */
export const GLOW_COLORS: Record<string, string[]> = { chouchinankou: ['#6fe3e0', '#e9fff4'], jinbeizame: ['#f6f0c8'] };

/** 読み込みを待つ長さ（ミリ秒）。これを過ぎたら、読めた絵だけでタイトルへ進む */
const LOAD_TIMEOUT_MS = 5000;

/**
 * 画面ごとの拡大（整数）。釣れた画面（図鑑の詳しい画面 detail も）は普通 4・大物 3（魚の表に caughtScale があればその値）、図鑑の一覧とクリア画面は 1、
 * 釣る画面と歩く画面の吹き出しは 2。論理解像度 270×480 に、大物 3 倍（144×72）・普通 4 倍（128×64。48×24 で描く長い魚は 192×96）が収まる。
 * 隠しボス（80×40）は、釣れた画面 3（240×120）、図鑑の詳しい画面 2（枠の横 230 に収める）、吹き出し 1
 */
export function fishScale(view: FishView, fish: Pick<Fish, 'big' | 'caughtScale' | 'legend'>): number {
  if (fish.legend) return view === 'caught' ? 3 : view === 'detail' || view === 'reel' ? 2 : 1;
  switch (view) {
    case 'caught':
    case 'detail':
      return fish.caughtScale ?? (fish.big ? 3 : 4);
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

/**
 * 魚の絵は 1 匹 1 枚のシート（4 列か 12 列 × 2 段）。上の段がコマ c1〜（口を閉じる）、下の段が o1〜（口を伸ばすか開く）。
 * 動くのは尾・ひれ・口だけ（pixel-asset-forge の types/fish/SPEC.md「コマの表」）
 */
export interface FishFrame {
  /** シートの列。0 から（コマ 1 が 0） */
  frame: number;
  /** 口を伸ばすか開く周か（シートの下の段） */
  mouth: boolean;
}

/** シートの列の数（1 周のコマの数） */
export type SheetColumns = 4 | 12;

/** 列の数ごとの、1 コマの長さ（ミリ秒）。forge の tools/fish_sheet.py の FRAME_MS と同じ */
export const FRAME_MS: Record<SheetColumns, number> = { 4: 120, 12: 150 };
const SHEET_ROWS = 2;

/** 止まった 1 コマ（c3）。動かさない画面（図鑑の一覧・吹き出し・クリア画面）はこれで描く */
export const STILL_FRAME: FishFrame = { frame: 2, mouth: false };

/** 経った時間のコマ。全部のコマを口を閉じて 1 周、伸ばすか開いて 1 周、と 1 周おきに切り替える */
export function fishFrame(timeMs: number, columns: SheetColumns): FishFrame {
  const step = Math.max(0, Math.floor(timeMs / FRAME_MS[columns]));
  return { frame: step % columns, mouth: Math.floor(step / columns) % 2 === 1 };
}

/** 縦に長い魚のコマは正方形（24×24） */
const TALL_SIZE = 24;

/**
 * シートの大きさから、1 コマの大きさと列の数。1 コマは横が縦の 2 倍（32×16・48×24）か、24×24。
 * 高さ 24 のシートは 48×24 と 24×24 の両方を試す（4 列か 12 列になるのは、どちらか一方だけ）
 */
export function sheetLayout(sheetW: number, sheetH: number): { w: number; h: number; columns: SheetColumns } {
  const h = sheetH / SHEET_ROWS;
  for (const w of h === TALL_SIZE ? [h * 2, h] : [h * 2]) {
    const columns = sheetW / w;
    if (columns === 4 || columns === 12) return { w, h, columns };
  }
  throw new Error(`魚のシートの大きさ ${sheetW}×${sheetH} が、4 列でも 12 列でもない`);
}

/** シートの中の、そのコマの位置 */
export function sheetRect(w: number, h: number, f: FishFrame): { sx: number; sy: number; w: number; h: number } {
  return { sx: f.frame * w, sy: f.mouth ? h : 0, w, h };
}

/**
 * 止まった 1 コマ（c3）の、いちばん左の列の不透明な画素のうち、上下の中心にいちばん近いもの（コマの中の x, y）。
 * 釣る画面で糸を頭の先に結ぶのに使う。中心の高さが透明な絵（はさみが低いテナガエビなど）でも、糸が絵に届く。
 * rgba はシート全体の RGBA（ImageData.data）。c3 が透明なら、左端の中心
 */
export function headPoint(rgba: Uint8ClampedArray, sheetW: number, sheetH: number): { x: number; y: number } {
  const { w, h } = sheetLayout(sheetW, sheetH);
  const { sx, sy } = sheetRect(w, h, STILL_FRAME);
  const middle = Math.floor(h / 2);
  for (let x = 0; x < w; x++) {
    let best: number | null = null;
    for (let y = 0; y < h; y++) {
      if ((rgba[((sy + y) * sheetW + sx + x) * 4 + 3] ?? 0) === 0) continue;
      if (best === null || Math.abs(y - middle) < Math.abs(best - middle)) best = y;
    }
    if (best !== null) return { x, y: best };
  }
  return { x: 0, y: middle };
}

export interface FishSprite {
  /** シート（4 列か 12 列 × 2 段） */
  image: CanvasImageSource;
  /** 不透明な画素だけを影の色にしたシート。GLOW_COLORS の色の画素は元の色のまま */
  shadow: CanvasImageSource;
  /** 1 コマの幅・高さ */
  w: number;
  h: number;
  /** 1 周のコマの数 */
  columns: SheetColumns;
  /** 頭の先の画素（headPoint） */
  head: { x: number; y: number };
}

const sprites = new Map<string, FishSprite>();
/** 図鑑だけに使う絵。ある魚は、図鑑でこちらを出す（モクズガニの正面の絵） */
const zukanSprites = new Map<string, FishSprite>();

export function fishSprite(id: string, zukan = false): FishSprite | null {
  return (zukan ? zukanSprites.get(id) : undefined) ?? sprites.get(id) ?? null;
}

/** 絵の URL（ビルド時に取り込む。パス付きの base でも壊れない） */
function spriteUrls(): Record<string, string> {
  return import.meta.glob('/assets/fish/*.png', { eager: true, query: '?url', import: 'default' });
}

function zukanSpriteUrls(): Record<string, string> {
  return import.meta.glob('/assets/fish-zukan/*.png', { eager: true, query: '?url', import: 'default' });
}

/** 光る色の画素だけを、元の色で描き直す */
function drawGlow(c: CanvasRenderingContext2D, rgba: Uint8ClampedArray, colors: string[]): void {
  const glow = new Set(colors.map((v) => parseInt(v.slice(1), 16)));
  c.globalCompositeOperation = 'source-over';
  for (let i = 0; i < rgba.length; i += 4) {
    const rgb = (rgba[i]! << 16) | (rgba[i + 1]! << 8) | rgba[i + 2]!;
    if (rgba[i + 3] !== 255 || !glow.has(rgb)) continue;
    c.fillStyle = `#${rgb.toString(16).padStart(6, '0')}`;
    c.fillRect((i / 4) % c.canvas.width, Math.floor(i / 4 / c.canvas.width), 1, 1);
  }
}

/** 影のシートと、頭の先の画素 */
function makeShadow(name: string, image: HTMLImageElement): { shadow: HTMLCanvasElement; head: FishSprite['head'] } {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const c = canvas.getContext('2d')!;
  c.drawImage(image, 0, 0);
  const { data } = c.getImageData(0, 0, canvas.width, canvas.height);
  const head = headPoint(data, canvas.width, canvas.height);
  c.globalCompositeOperation = 'source-in'; // 絵の不透明な画素だけに色を塗る
  c.fillStyle = SHADOW_COLOR;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const glow = GLOW_COLORS[name];
  if (glow) drawGlow(c, data, glow);
  return { shadow: canvas, head };
}

function loadOne(into: Map<string, FishSprite>, name: string, url: string): Promise<void> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      try {
        into.set(name, { image, ...makeShadow(name, image), ...sheetLayout(image.naturalWidth, image.naturalHeight) });
      } catch {
        // 影が作れない・シートの大きさが決まりに合わないなら、この魚は仮の絵で描く
      }
      resolve();
    };
    image.onerror = () => resolve();
    image.src = url;
  });
}

/** assets/fish と assets/fish-zukan の PNG を読み込む。読めなかった魚は無かった扱い。例外は出さない。遅いときは待ちすぎない */
export async function loadFishSprites(): Promise<void> {
  const all = Promise.all(
    ([[sprites, spriteUrls()], [zukanSprites, zukanSpriteUrls()]] as const).flatMap(([into, urls]) =>
      Object.entries(urls).map(([path, url]) => loadOne(into, spriteNameFromUrl(path), url)),
    ),
  ).then(() => undefined);
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, LOAD_TIMEOUT_MS));
  try {
    await Promise.race([all, timeout]);
  } catch {
    // 読み込みの失敗でゲームを止めない
  }
}
