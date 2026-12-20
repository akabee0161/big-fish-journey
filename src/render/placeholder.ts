// 仮の絵。魚・タイル・主人公・人を ID で描き分ける唯一の場所。
// 本番の絵に差し替えるときは、この関数の中身だけを替える。座標は論理 px。
import type { AreaId, Fish } from '../core/types';
import type { Look } from '../save/save';
import { AREAS } from '../data/areas';
import type { Tile, WorldMap } from '../world/map';
import { STILL_FRAME, fishFrame, fishSprite, sheetRect } from './fish-sprites';
import { FOOT_X, FOOT_Y, FRAME, playerFrame, reelHandLevel, type Pose } from './player-frame';
import { playerReel, playerSheet } from './player-sprites';
import { cellLayers, type Quarter } from './tile-art';
import { tileSprite } from './tile-sprites';
import { TILE } from './viewport';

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
      ctx.fillStyle = glyph === 'm' ? '#8a7a5a' : glyph === 'k' ? '#9a9a96' : GROUND;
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
      } else if (glyph === 'C') {
        ctx.fillStyle = '#6a625a';
        ctx.fillRect(x, y, TILE, TILE);
      } else if (glyph === 'X') {
        ctx.fillStyle = '#7d5530';
        ctx.fillRect(x + 2, y + 6, TILE - 4, 4);
        ctx.fillRect(x + 6, y + 2, 4, TILE - 4);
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

/**
 * マス (x, y) を、左上が (sx, sy) の位置に描く。tile-art.ts の cellLayers が選んだ絵を下から重ねる。
 * 絵が 1 枚でも読めていなければ、そのマスは仮の絵（drawTile）で描く（PNG が無くても止まらない）
 */
export function drawMapCell(
  ctx: CanvasRenderingContext2D, map: WorldMap, x: number, y: number, gateOpen: boolean, sx: number, sy: number,
): void {
  const tile = map.tile(x, y);
  if (!tile) return;
  const layers = cellLayers(map, x, y, gateOpen);
  const images = layers.map((l) => tileSprite(l.art));
  if (images.some((img) => img === null)) {
    const shown: Tile = tile.kind === 'gate' && gateOpen ? { kind: 'bridge', area: tile.area } : tile;
    drawTile(ctx, shown, sx, sy, map.glyph(x, y));
    return;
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
};

/** 頼む人。x, y は足もとの中心 */
export function drawPerson(ctx: CanvasRenderingContext2D, area: AreaId, x: number, y: number): void {
  ctx.fillStyle = AREA_COLORS[area];
  ctx.fillRect(x - 4, y - 10, 8, 8);
  ctx.fillStyle = '#f2c9a0';
  ctx.fillRect(x - 3, y - 16, 6, 6);
  ctx.fillStyle = '#4a3200';
  ctx.fillRect(x - 3, y - 17, 6, 2);
}

/**
 * 魚。x, y は中心。silhouette が true なら黒い影。
 * 本番の絵（assets/fish/<ID>.png のシート）があれば、整数倍で拡大してにじませずに描く。無ければ仮の絵。
 * timeMs を渡すとその時間のコマで動かす（釣る画面・釣れた画面・図鑑の詳しい画面）。渡さなければ止まった 1 コマ（c3）
 */
export function drawFish(
  ctx: CanvasRenderingContext2D, fish: Fish, x: number, y: number, scale: number, silhouette: boolean,
  timeMs?: number,
): void {
  const sprite = fishSprite(fish.id);
  if (sprite) {
    const w = sprite.w * scale;
    const h = sprite.h * scale;
    const src = sheetRect(sprite.w, sprite.h, timeMs === undefined ? STILL_FRAME : fishFrame(timeMs));
    const smoothing = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(silhouette ? sprite.shadow : sprite.image, src.sx, src.sy, src.w, src.h,
      Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    ctx.imageSmoothingEnabled = smoothing;
    return;
  }
  drawPlaceholderFish(ctx, fish, x, y, scale, silhouette);
}

/** 魚の頭の先の x（drawFish と同じ x・scale で描いたとき）。釣る画面で糸を結ぶ位置 */
export function fishHeadX(fish: Fish, x: number, scale: number): number {
  const sprite = fishSprite(fish.id);
  if (sprite) return Math.round(x - (sprite.w * scale) / 2) + sprite.head * scale;
  return x - ((fish.big ? 36 : 24) * scale) / 2;
}

/** 仮の絵の魚（色の付いた四角）。PNG が無い魚の代わり */
function drawPlaceholderFish(
  ctx: CanvasRenderingContext2D, fish: Fish, x: number, y: number, scale: number, silhouette: boolean,
): void {
  const w = (fish.big ? 36 : 24) * scale;
  const h = (fish.big ? 16 : 10) * scale;
  ctx.fillStyle = silhouette ? '#10202c' : fish.color;
  ctx.fillRect(x - w / 2, y - h / 2, w, h); // からだ
  ctx.fillRect(x + w / 2, y - h / 2 - h * 0.2, h * 0.7, h * 1.4); // 尾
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

/** 大物の位置の印（頼まれごとのヒント） */
export function drawHintMark(ctx: CanvasRenderingContext2D, x: number, y: number, t = 0): void {
  const bob = Math.round(Math.sin(t * 5) * 2);
  ctx.fillStyle = '#ffd54a';
  ctx.fillRect(x - 1, y - 14 + bob, 3, 7);
  ctx.fillRect(x - 1, y - 5 + bob, 3, 3);
  ctx.fillStyle = '#7a4f00';
  ctx.fillRect(x - 2, y - 15 + bob, 1, 9);
  ctx.fillRect(x + 2, y - 15 + bob, 1, 9);
}

/** 水面の小さな波紋（大物が出るようになった印） */
export function drawRipple(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const phase = (t * 0.8) % 1;
  const r = 2 + Math.floor(phase * 6);
  ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - phase) * 0.9})`;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - r + 0.5, y - r / 2 + 0.5, r * 2, r);
}

/** 釣り上げる画面の背景（水面は y = 150。上は空と岸、下が水の中）。場所ごとに水底が違う */
export function drawReelBackground(ctx: CanvasRenderingContext2D, area: AreaId, t: number): void {
  const W = 270;
  const H = 480;
  const SURFACE = 150;
  const WATER_COLORS: Record<AreaId, [string, string]> = {
    pond: ['#4a9a9a', '#1f5a66'],
    brook: ['#5ab0d0', '#2a6f95'],
    stream: ['#6ab8e0', '#2f7fb0'],
    beach: ['#7fd0e8', '#2f8fc0'],
    tideflat: ['#8aa89a', '#566f66'],
    rocky: ['#3f8fbf', '#14507f'],
  };
  const [top, bottom] = WATER_COLORS[area];
  ctx.fillStyle = '#bfe6f5';
  ctx.fillRect(0, 0, W, SURFACE);
  ctx.fillStyle = top;
  ctx.fillRect(0, SURFACE, W, 120);
  ctx.fillStyle = bottom;
  ctx.fillRect(0, SURFACE + 120, W, H - SURFACE - 120);
  // 水面のきらめき
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  for (let i = 0; i < 6; i++) ctx.fillRect(((i * 53 + t * 20) % W) | 0, SURFACE + 2 + (i % 2) * 3, 12, 1);
  // 岸（左）
  ctx.fillStyle = area === 'beach' || area === 'tideflat' ? '#e8d9a0' : GROUND;
  ctx.fillRect(0, SURFACE - 30, 84, 30);
  ctx.fillRect(0, SURFACE, 22, H - SURFACE);

  // 水底
  const floorY = H - 50;
  const floor: Record<AreaId, string> = {
    pond: '#5a4a32', brook: '#7d7360', stream: '#6b6f78', beach: '#e6d3a1', tideflat: '#7a6a4a', rocky: '#4a4f5a',
  };
  ctx.fillStyle = floor[area];
  ctx.fillRect(0, floorY, W, 50);
  if (area === 'pond' || area === 'rocky' || area === 'tideflat') {
    ctx.fillStyle = area === 'rocky' ? '#2f6a4a' : '#2f7d4a';
    for (let x = 30; x < W; x += 34) ctx.fillRect(x, floorY - 34 - ((x / 34) % 3) * 8, 3, 36);
  }
  if (area === 'brook' || area === 'stream' || area === 'rocky') {
    ctx.fillStyle = area === 'stream' ? '#8a8f98' : '#9a9080';
    for (let x = 10; x < W; x += 46) ctx.fillRect(x, floorY - 10 - (x % 3) * 4, 26, 16);
  }
  if (area === 'beach') {
    ctx.fillStyle = '#f5ebd0';
    for (let x = 24; x < W; x += 52) ctx.fillRect(x, floorY + 12, 6, 4);
  }
}
