// 仮の絵。魚・タイル・主人公・人を ID で描き分ける唯一の場所。
// 本番の絵に差し替えるときは、この関数の中身だけを替える。座標は論理 px。
import type { AreaId, Fish } from '../core/types';
import type { Look } from '../save/save';
import { AREAS } from '../data/areas';
import type { Tile, WorldMap } from '../world/map';
import { BIG_RING, shadowPose, type Ring } from './big-mark';
import { personSheet } from './people-sprites';
import type { PersonName } from '../game/journey';
import { personFrame, type PersonAct } from './person-frame';
import { STILL_FRAME, fishFrame, fishSprite, sheetRect } from './fish-sprites';
import { placeholderFishSize } from './placeholder-fish';
import { FOOT_X, FOOT_Y, FRAME, playerFrame, reelHandLevel, type Pose } from './player-frame';
import { playerReel, playerSheet } from './player-sprites';
import { isShipDeck } from './field';
import { standAt, standPosition, type Stand } from './stand-art';
import { cellLayers, type Layer, type Quarter } from './tile-art';
import { standSprite, tileSprite } from './tile-sprites';
import { LOGICAL_H, LOGICAL_W, TILE } from './viewport';
import { regionAt, regionMap } from '../world/regions';

export type Dir = 'down' | 'up' | 'left' | 'right';

const GROUND = '#86c46f';
const SAND = '#e8d9a0';
const WATER: Record<string, string> = {
  shore: '#8fd0e8',
  deep: '#2a6fb0',
  weed: '#4fa58a',
  rock: '#6a9fc0',
  current: '#5aaedc',
};

/** タイル 1 マス（左上が x, y）。glyph は地形の元の文字（木・岩・家の描き分け用） */
export function drawTile(ctx: CanvasRenderingContext2D, tile: Tile, x: number, y: number, glyph = ''): void {
  switch (tile.kind) {
    case 'ground':
      ctx.fillStyle = glyph === 'm' ? '#8a7a5a' : glyph === 'k' ? '#9a9a96' : glyph === 'q' ? '#b9bab4' : GROUND;
      ctx.fillRect(x, y, TILE, TILE);
      return;
    case 'sand':
      ctx.fillStyle = SAND;
      ctx.fillRect(x, y, TILE, TILE);
      return;
    case 'bridge':
      ctx.fillStyle = '#a9794a';
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#7d5530';
      for (let i = 0; i < TILE; i += 4) ctx.fillRect(x, y + i, TILE, 1);
      return;
    case 'gate':
      // 開くまでは「こわれた はし」。両側だけ残って、まん中が抜けている
      ctx.fillStyle = GROUND;
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#a9794a';
      ctx.fillRect(x, y, 4, TILE);
      ctx.fillRect(x + TILE - 4, y, 4, TILE);
      ctx.fillStyle = '#2a6fb0';
      ctx.fillRect(x + 4, y, TILE - 8, TILE);
      return;
    case 'block':
      ctx.fillStyle = GROUND;
      ctx.fillRect(x, y, TILE, TILE);
      if (glyph === 'H') {
        ctx.fillStyle = '#c9a77a';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = '#b5483a';
        ctx.fillRect(x, y, TILE, 6);
      } else if (glyph === 'B') {
        ctx.fillStyle = '#e8ecee';
        ctx.fillRect(x, y, TILE, TILE);
      } else if (glyph === 'C') {
        ctx.fillStyle = '#6a625a';
        ctx.fillRect(x, y, TILE, TILE);
      } else if (glyph === 'Y') {
        ctx.fillStyle = '#b5a24a';
        ctx.fillRect(x + 3, y + 2, 2, TILE - 3);
        ctx.fillRect(x + 8, y + 4, 2, TILE - 5);
        ctx.fillRect(x + 12, y + 1, 2, TILE - 2);
      } else if (glyph === 'P') {
        ctx.fillStyle = '#6b4a2b';
        ctx.fillRect(x + 7, y + 11, 2, 5);
        ctx.fillStyle = '#1f5a3a';
        ctx.fillRect(x + 6, y + 1, 4, 3);
        ctx.fillRect(x + 4, y + 4, 8, 4);
        ctx.fillRect(x + 2, y + 8, 12, 4);
      } else if (glyph === 'R') {
        ctx.fillStyle = '#8a8a8a';
        ctx.fillRect(x + 2, y + 4, TILE - 4, TILE - 6);
      } else {
        ctx.fillStyle = '#6b4a2b';
        ctx.fillRect(x + 7, y + 10, 3, 6);
        ctx.fillStyle = '#2f7d3a';
        ctx.fillRect(x + 2, y + 1, TILE - 4, 11);
      }
      return;
    case 'water': {
      ctx.fillStyle = WATER[tile.spot ?? 'shore'] ?? WATER.shore!;
      ctx.fillRect(x, y, TILE, TILE);
      const salt = tile.area !== null && AREAS[tile.area].water === 'salt';
      if (salt) {
        ctx.fillStyle = 'rgba(40, 90, 160, 0.18)';
        ctx.fillRect(x, y, TILE, TILE);
      }
      if (tile.spot === 'weed') {
        ctx.fillStyle = '#2f7d4a';
        ctx.fillRect(x + 3, y + 5, 2, 8);
        ctx.fillRect(x + 10, y + 3, 2, 9);
      } else if (tile.spot === 'rock') {
        ctx.fillStyle = '#7a7a7a';
        ctx.fillRect(x + 4, y + 6, 7, 5);
      } else if (tile.spot === 'current') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillRect(x + 2, y + 4, 8, 1);
        ctx.fillRect(x + 6, y + 11, 8, 1);
      }
      return;
    }
  }
}

const QUARTER_ORIGIN: Record<Quarter, [number, number]> = { nw: [0, 0], ne: [8, 0], sw: [0, 8], se: [8, 8] };

type CellArt = { layers: Layer[]; stand: string | null };
/** マスの絵の選び方は変わらないので、地図ごとに覚えておく（毎コマ選び直さない）。門だけは開くと変わる */
const cellArts = new WeakMap<WorldMap, Map<number, CellArt>>();

function cellArt(map: WorldMap, x: number, y: number, gateOpen: boolean): CellArt {
  let arts = cellArts.get(map);
  if (!arts) cellArts.set(map, (arts = new Map()));
  const key = (y * map.width + x) * 2 + (gateOpen ? 1 : 0);
  let art = arts.get(key);
  if (!art) {
    // 離れた区画のマスで、端の絵が変わらないようにする
    const part = regionMap(map, regionAt(x, y));
    // 甲板の板は船の絵に入っている
    const stand = isShipDeck(part, x, y) ? 'ship' : part.glyph(x, y) === 'C' ? null : standAt(part, x, y)?.art ?? null;
    arts.set(key, (art = { layers: cellLayers(part, x, y, gateOpen), stand }));
  }
  return art;
}

/**
 * マス (x, y) を、左上が (sx, sy) の位置に描く。tile-art.ts の cellLayers が選んだ絵を下から重ねる。
 * マスの絵か、そのマスに立つ物の絵が 1 枚でも読めていなければ、仮の絵（drawTile）で描く（PNG が無くても止まらない）。
 * 返り値は、本番の絵で描けたか
 */
function drawMapCell(
  ctx: CanvasRenderingContext2D, map: WorldMap, x: number, y: number, gateOpen: boolean, sx: number, sy: number,
): boolean {
  const tile = map.tile(x, y);
  if (!tile) return true;
  const { layers, stand } = cellArt(map, x, y, gateOpen);
  const images = layers.map((l) => tileSprite(l.art));
  if (images.some((img) => img === null) || (stand !== null && !standSprite(stand))) {
    const shown: Tile = tile.kind === 'gate' && gateOpen ? { kind: 'bridge', area: tile.area } : tile;
    drawTile(ctx, shown, sx, sy, map.glyph(x, y));
    return false;
  }
  const smoothing = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  layers.forEach((l, i) => {
    const img = images[i]!;
    if (l.quarter) {
      const [qx, qy] = QUARTER_ORIGIN[l.quarter];
      ctx.drawImage(img, qx, qy, 8, 8, sx + qx, sy + qy, 8, 8);
    } else {
      ctx.drawImage(img, sx, sy);
    }
  });
  ctx.imageSmoothingEnabled = smoothing;
  return true;
}

/** 地面を描きためる大きさ（マス） */
const CHUNK = 8;

/**
 * 地面（マスの絵と崖の苔）を描く関数を作る。地面は動かないので、CHUNK×CHUNK マスずつ 1 枚に描きためて使い回す。
 * まだ読めていない絵があるところは、読めるまで毎回描き直す。門の開き方が変わったら作り直すこと
 */
export function groundPainter(
  map: WorldMap, gateOpen: (x: number, y: number) => boolean, mosses: Stand[],
): (ctx: CanvasRenderingContext2D, camX: number, camY: number) => void {
  const size = CHUNK * TILE;
  const cols = Math.ceil(map.width / CHUNK);
  const rows = Math.ceil(map.height / CHUNK);
  const chunks = new Map<number, { canvas: HTMLCanvasElement; done: boolean }>();

  /** (cx, cy) の地面を c に描く。返り値は、全部を本番の絵で描けたか */
  function paint(c: CanvasRenderingContext2D, cx: number, cy: number): boolean {
    c.clearRect(0, 0, size, size);
    let done = true;
    for (let y = cy * CHUNK; y < (cy + 1) * CHUNK; y++) {
      for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
        if (!drawMapCell(c, map, x, y, gateOpen(x, y), x * TILE - cx * size, y * TILE - cy * size)) done = false;
      }
    }
    for (const moss of mosses) {
      // 苔は隣へはみ出すので、2 マス外まで見る
      if (moss.x < cx * CHUNK - 2 || moss.x > (cx + 1) * CHUNK + 1 || moss.y < cy * CHUNK - 2 || moss.y > (cy + 1) * CHUNK + 1) continue;
      if (!standSprite(moss.art)) done = false;
      drawStand(c, moss, cx * size, cy * size);
    }
    return done;
  }

  return (ctx, camX, camY) => {
    for (let cy = Math.max(0, Math.floor(camY / size)); cy < rows && cy * size < camY + LOGICAL_H; cy++) {
      for (let cx = Math.max(0, Math.floor(camX / size)); cx < cols && cx * size < camX + LOGICAL_W; cx++) {
        const key = cy * cols + cx;
        let chunk = chunks.get(key);
        if (!chunk) {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          chunks.set(key, (chunk = { canvas, done: false }));
        }
        if (!chunk.done) chunk.done = paint(chunk.canvas.getContext('2d')!, cx, cy);
        ctx.drawImage(chunk.canvas, cx * size - camX, cy * size - camY);
      }
    }
  };
}

/** 木・家など、マスからはみ出す物。camX, camY は画面の左上の地図の px。絵が読めていなければ描かない（drawMapCell が仮の絵で描いている） */
export function drawStand(ctx: CanvasRenderingContext2D, stand: Stand, camX: number, camY: number): void {
  const img = standSprite(stand.art);
  if (!img) return;
  const { x, y } = standPosition(stand, img.naturalWidth, img.naturalHeight);
  const smoothing = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, x - camX, y - camY);
  ctx.imageSmoothingEnabled = smoothing;
}

/**
 * 主人公。x, y は足もとの中心。t は秒、castMs は投げ始めからの時間。
 * 本番の絵（assets/player のシート）があれば等倍で描く。無ければ仮の絵（女の子は服の色だけ変える）。look が null なら男の子
 */
export function drawPlayer(
  ctx: CanvasRenderingContext2D, look: Look | null, x: number, y: number, dir: Dir, pose: Pose, t = 0, castMs = 0,
): void {
  const sheet = playerSheet(look ?? 'boy');
  if (sheet) {
    const { row, col } = playerFrame(pose, dir, t * 1000, castMs);
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, col * FRAME, row * FRAME, FRAME, FRAME, Math.round(x - FOOT_X), Math.round(y - FOOT_Y), FRAME, FRAME);
    ctx.imageSmoothingEnabled = smoothing;
    return;
  }
  drawPlaceholderPlayer(ctx, look, x, y, dir, pose, t);
}

/** 釣る画面の主人公（竿を持った 1 コマ）。x, foot は足もとの中心、scale は整数倍、tension は糸の張り（前の手が竿のしなりに沿って下がる） */
export function drawPlayerReel(
  ctx: CanvasRenderingContext2D, look: Look | null, x: number, foot: number, scale: number, tension = 0,
): void {
  const img = playerReel(look ?? 'boy', reelHandLevel(tension));
  if (img) {
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, Math.round(x - FOOT_X * scale), Math.round(foot - FOOT_Y * scale), FRAME * scale, FRAME * scale);
    ctx.imageSmoothingEnabled = smoothing;
    return;
  }
  drawPlaceholderPlayer(ctx, look, x, foot, 'right', 'stand', 0);
}

/** 仮の絵の主人公（PNG が無いとき） */
function drawPlaceholderPlayer(
  ctx: CanvasRenderingContext2D, look: Look | null, x: number, y: number, dir: Dir, pose: Pose, t: number,
): void {
  const bob = pose === 'walk' ? Math.round(Math.sin(t * 14)) : 0;
  ctx.fillStyle = look === 'girl' ? '#b8434f' : '#2c3a6b';
  ctx.fillRect(x - 4, y - 10 + bob, 8, 8); // からだ
  ctx.fillStyle = '#f2c9a0';
  ctx.fillRect(x - 3, y - 16 + bob, 6, 6); // あたま
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(x - 4, y - 17 + bob, 8, 3); // ぼうし
  ctx.fillStyle = '#222';
  if (dir === 'down') ctx.fillRect(x - 2, y - 13 + bob, 4, 1);
  else if (dir === 'left') ctx.fillRect(x - 3, y - 13 + bob, 1, 1);
  else if (dir === 'right') ctx.fillRect(x + 2, y - 13 + bob, 1, 1);
  if (pose === 'cast') {
    ctx.fillStyle = '#7d5530';
    const dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
    const dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    ctx.fillRect(x + dx * 5 - 1 + (dx === 0 ? 4 : 0), y - 8 + dy * 5, Math.abs(dx) * 8 + 1, Math.abs(dy) * 8 + 1);
  }
}

export const AREA_COLORS: Record<AreaId, string> = {
  pond: '#e08a3a', brook: '#7fb36a', stream: '#6aa0d8', beach: '#e0c05a', tideflat: '#a07ac0', rocky: '#d86a6a',
  port: '#4a7fa8', offshore: '#2f6fa8', coral: '#3ab0a8', deep: '#3a4a8a',
};

/** 頼む人と大工。x, y は足もとの中心。timeMs は動きの時計。act は動き（省けば止まっている）。本番の絵（assets/people のシート）があれば等倍で描き、無ければ仮の絵 */
export function drawPerson(
  ctx: CanvasRenderingContext2D, name: PersonName, x: number, y: number, timeMs: number, act?: PersonAct,
): void {
  const sheet = personSheet(name);
  if (sheet) {
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    const { row, col } = personFrame(timeMs, act);
    ctx.drawImage(sheet, col * FRAME, row * FRAME, FRAME, FRAME, Math.round(x - FOOT_X), Math.round(y - FOOT_Y), FRAME, FRAME);
    ctx.imageSmoothingEnabled = smoothing;
    return;
  }
  ctx.fillStyle = name === 'carpenter' ? '#8a5a2e' : AREA_COLORS[name];
  ctx.fillRect(x - 4, y - 10, 8, 8);
  ctx.fillStyle = '#f2c9a0';
  ctx.fillRect(x - 3, y - 16, 6, 6);
  ctx.fillStyle = '#4a3200';
  ctx.fillRect(x - 3, y - 17, 6, 2);
}

/**
 * 魚。x, y は中心。silhouette が true なら黒い影（光る魚は、光の所だけ元の色。GLOW_COLORS）。
 * 本番の絵（assets/fish/<ID>.png のシート）があれば、整数倍で拡大してにじませずに描く。無ければ仮の絵。
 * timeMs を渡すとその時間のコマで動かす（釣る画面・釣れた画面・図鑑の詳しい画面）。渡さなければ止まった 1 コマ（c3）
 */
export function drawFish(
  ctx: CanvasRenderingContext2D, fish: Fish, x: number, y: number, scale: number, silhouette: boolean,
  timeMs?: number, zukan = false,
): void {
  const sprite = fishSprite(fish.id, zukan);
  if (sprite) {
    const w = sprite.w * scale;
    const h = sprite.h * scale;
    const src = sheetRect(sprite.w, sprite.h, timeMs === undefined ? STILL_FRAME : fishFrame(timeMs, sprite.columns));
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(silhouette ? sprite.shadow : sprite.image, src.sx, src.sy, src.w, src.h,
      Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    ctx.imageSmoothingEnabled = smoothing;
    return;
  }
  drawPlaceholderFish(ctx, fish, x, y, scale, silhouette);
}

/** 魚の頭の先（drawFish と同じ x・y・scale で描いたとき）。釣る画面で糸を結ぶ位置 */
export function fishHead(fish: Fish, x: number, y: number, scale: number): { x: number; y: number } {
  const sprite = fishSprite(fish.id);
  if (sprite) {
    return {
      x: Math.round(x - (sprite.w * scale) / 2) + sprite.head.x * scale,
      y: Math.round(y - (sprite.h * scale) / 2) + sprite.head.y * scale,
    };
  }
  return { x: x - placeholderFishSize(!!fish.big, scale).w / 2, y };
}

/** 仮の絵の魚（色の付いた四角）。PNG が無い魚の代わり */
function drawPlaceholderFish(
  ctx: CanvasRenderingContext2D, fish: Fish, x: number, y: number, scale: number, silhouette: boolean,
): void {
  const { w, h, tailW, tailH } = placeholderFishSize(!!fish.big, scale);
  ctx.fillStyle = silhouette ? '#10202c' : fish.color;
  ctx.fillRect(x - w / 2, y - h / 2, w, h); // からだ
  ctx.fillRect(x + w / 2, y - h / 2 - h * 0.2, tailW, tailH); // 尾
  if (!silhouette) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - w / 2 + w * 0.15, y - h * 0.25, h * 0.3, h * 0.3);
    ctx.fillStyle = '#222222';
    ctx.fillRect(x - w / 2 + w * 0.17, y - h * 0.2, h * 0.15, h * 0.2);
    if (fish.rare) {
      ctx.fillStyle = '#ffd54a';
      ctx.fillRect(x - w * 0.1, y - h / 2 - h * 0.35, w * 0.3, h * 0.3);
    }
  }
}

/** ウキ。x, y は水面の位置 */
export function drawFloat(ctx: CanvasRenderingContext2D, x: number, y: number, sinking: boolean): void {
  const dy = sinking ? 3 : 0;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 1, y - 5 + dy, 3, 3);
  ctx.fillStyle = '#e03a3a';
  ctx.fillRect(x - 1, y - 2 + dy, 3, 3);
  if (sinking) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(x - 5, y + 2, 11, 1);
  }
}

/** 届かない水の「×」（赤、12 ドット、白いふち）。x, y は押したマスの中心 */
export function drawMiss(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  for (const [edge, color] of [[1, '#ffffff'], [0, '#e03030']] as const) {
    ctx.fillStyle = color;
    for (let i = 0; i < 10; i++) {
      for (const dx of [i - 6, 3 - i]) ctx.fillRect(x + dx - edge, y - 6 + i - edge, 3 + edge * 2, 3 + edge * 2);
    }
  }
}

/** つぎに行く所を示す「!」。x は中央、top は上端 */
export function drawGoalMark(ctx: CanvasRenderingContext2D, x: number, top: number): void {
  ctx.fillStyle = '#7a4f00';
  ctx.fillRect(x - 7, top, 14, 18);
  ctx.fillStyle = '#ffd54a';
  ctx.fillRect(x - 6, top + 1, 12, 16);
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(x - 1, top + 3, 3, 7);
  ctx.fillRect(x - 1, top + 12, 3, 3);
}

/** 大物の範囲を囲む黄色い点の輪（頼みごとのお礼で教わる）。x, y は輪の中心、t は秒 */
export function drawBigRing(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, ring: Ring = BIG_RING): void {
  const r = ring.radius - 2 + Math.sin(t * 3) * 1.5;
  for (let i = 0; i < ring.dots; i++) {
    if (i % 4 === 3) continue; // 3 つずつの切れ目で、回っているのが分かる
    const a = (i / ring.dots) * Math.PI * 2 + t * 0.25;
    const dx = Math.round(x + Math.cos(a) * r) - 3;
    const dy = Math.round(y + Math.sin(a) * r) - 2;
    ctx.fillStyle = 'rgba(60, 40, 0, 0.55)';
    ctx.fillRect(dx, dy + 2, 6, 4);
    ctx.fillStyle = '#ffd54a';
    ctx.fillRect(dx, dy, 6, 4);
  }
}

/** 輪の中を泳ぐ大物の影（大物が出るようになった印）。x, y は輪の中心、t は秒、seed は場所ごとの動きの違い */
export function drawBigShadow(
  ctx: CanvasRenderingContext2D, fish: Fish, x: number, y: number, t: number, seed: number,
): void {
  const pose = shadowPose(t, seed);
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.translate(Math.round(x + pose.x), Math.round(y + pose.y));
  if (pose.flip) ctx.scale(-1, 1); // 魚の絵は左向き
  // しんかい の暗い水や、いその岩の上でも形が分かるように、まわりをうすく光らせる
  ctx.shadowColor = '#bfe6f5';
  ctx.shadowBlur = 4;
  drawFish(ctx, fish, 0, 0, 1, true, t * 1000);
  ctx.shadowColor = 'transparent'; // 光は体の下にも入るので、体だけもう一度重ねて濃くする
  drawFish(ctx, fish, 0, 0, 1, true, t * 1000);
  ctx.restore();
}
