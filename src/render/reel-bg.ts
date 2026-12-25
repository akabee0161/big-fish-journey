// 釣る画面の背景。地形は data/shores.ts、底の高さは world/shore.ts、置く部品は data/shore-decor.ts。
// 絵は 1 倍の PNG を 2 倍で出す。魚・糸・主人公より奥のものだけをここで描く。
import type { AreaId, SpotKind } from '../core/types';
import { FAR, MATERIALS, PARTS, decorFor, type Placed } from '../data/shore-decor';
import { SHORES } from '../data/shores';
import { floorY, usedSpot } from '../world/shore';
import { reelSprite } from './reel-sprites';
import { LOGICAL_H, LOGICAL_W } from './viewport';

const SKY = '#bfe6f5';
/** 水の色を 1 段深くする高さ */
const BAND = 64;
/** 遠くの景色が画面に付いて動く割合 */
const FAR_SPEED = 0.2;

/** 2px の格子にそろえる */
const even = (v: number) => Math.round(v / 2) * 2;
const wrap = (v: number, n: number) => ((v % n) + n) % n;
/** 場所で決まる、ばらけた数（毎回同じ絵になる） */
const scatter = (a: number, b: number) => (Math.imul(a * 73 + b * 151 + 11, 2654435761) >>> 16) & 0xff;
/** 底の表面から、暗くし始めるまで */
const STRATUM = 56;

/** 岸の壁が、水ぎわの底より下へ続く深さ */
const WALL_FOOT = 16;

/** 世界の x の位置の、底の画面の y */
type FloorAt = (x: number) => number;

function drawFar(p: CanvasRenderingContext2D, area: AreaId, camX: number): void {
  const img = reelSprite(FAR[area]);
  if (!img) return;
  const w = img.width * 2;
  const top = SHORES[area].surfaceY - img.height * 2;
  for (let x = -wrap(even(camX * FAR_SPEED), w); x < LOGICAL_W; x += w) p.drawImage(img, x, top, w, img.height * 2);
}

/** 水: 深さで段に分け、境目は 2px の市松でつなぐ */
function drawWater(p: CanvasRenderingContext2D, area: AreaId): void {
  const { surfaceY, water } = SHORES[area];
  water.forEach((color, i) => {
    const top = surfaceY + i * BAND;
    p.fillStyle = color;
    p.fillRect(0, top, LOGICAL_W, LOGICAL_H - top);
    if (i === 0) return;
    for (let x = 0; x < LOGICAL_W; x += 4) {
      p.fillRect(x, top - 2, 2, 2);
      p.fillRect(x + 2, top - 4, 2, 2);
    }
  });
}

/** 水の通り道（みぞ）は、まわりの底より下の水を一段暗くして、深い所だと分かるようにする */
function drawChannel(p: CanvasRenderingContext2D, area: AreaId, floorAt: FloorAt, camX: number): void {
  const { channel } = SHORES[area];
  if (!channel) return;
  const lip = even(floorAt(channel[0]));
  p.fillStyle = 'rgba(0, 0, 0, 0.14)';
  for (let sx = 0; sx < LOGICAL_W; sx += 2) {
    const x = camX + sx;
    if (x < channel[0] || x > channel[1]) continue;
    const fy = even(floorAt(x));
    if (fy > lip) p.fillRect(sx, lip, 2, fy - lip);
  }
}

/** 流れの筋（すなはま は底の近くの砂の舞い）。岸の側へ流れる */
function drawFlow(p: CanvasRenderingContext2D, area: AreaId, floorAt: FloorAt, camX: number, t: number): void {
  const { surfaceY } = SHORES[area];
  const sand = area === 'beach';
  p.fillStyle = sand ? 'rgba(244, 234, 188, 0.8)' : 'rgba(255, 255, 255, 0.3)';
  for (let i = 0; i < 14; i++) {
    const x = even(wrap(i * 97 - t * 60 - camX, 424)) - 40;
    const floor = floorAt(camX + x);
    const y = sand ? even(floor - 4 - ((i * 7) % 18)) : surfaceY + 14 + even((i * 37) % 110);
    if (floor <= y || y <= surfaceY) continue;
    if (sand) p.fillRect(x, y, 4, 2);
    else p.fillRect(x, y, 14 + (i % 3) * 6, 2);
  }
}

/** 船の横腹（船から投げる場所だけ）: 右の端が水ぎわ、上の端が甲板。船底の下は水のまま */
function drawHull(p: CanvasRenderingContext2D, area: AreaId, floorAt: FloorAt, camX: number): void {
  const { hull, color, landColor } = MATERIALS[area];
  if (!hull) return;
  const right = SHORES[area].waterlineX - camX;
  if (right <= 0) return;
  const top = even(floorAt(0));
  const img = reelSprite(hull);
  if (img) {
    p.drawImage(img, right - img.width * 2, top, img.width * 2, img.height * 2);
    return;
  }
  p.fillStyle = color;
  p.fillRect(right - SHORES[area].waterlineX, top, SHORES[area].waterlineX, 84);
  p.fillStyle = landColor;
  p.fillRect(right - SHORES[area].waterlineX, top, SHORES[area].waterlineX, 8);
}

/** 底と岸（底の無い海では何も描かない）: 2px の列ごとに、中身を積み、地面の線に表面を貼る。崖の面も表面の絵で覆う */
function drawFloor(p: CanvasRenderingContext2D, area: AreaId, floorAt: FloorAt, camX: number): void {
  const { surfaceY, waterlineX } = SHORES[area];
  const material = MATERIALS[area];
  if (material.top === undefined) return;
  const body = reelSprite(material.body);
  const top = reelSprite(material.top);
  const land = reelSprite(material.land);
  const wall = material.wall ? reelSprite(material.wall) : null;
  const wallBottom = material.wall ? even(floorAt(waterlineX + 2)) + WALL_FOOT : 0;
  // 船の下にも海の底が続く。甲板の高さは drawHull が使う
  const from = material.hull === undefined ? -Infinity : waterlineX + 2;
  const heightAt = (sx: number) => even(floorAt(Math.max(camX + sx, from)));
  for (let sx = 0; sx < LOGICAL_W; sx += 2) {
    const fy = heightAt(sx);
    const u = wrap((camX + sx) / 2, 16);
    p.fillStyle = material.color;
    p.fillRect(sx, fy, 2, LOGICAL_H - fy);
    if (body) {
      const h = body.height * 2;
      const cell = Math.floor((camX + sx) / (body.width * 2));
      for (let y = Math.floor(fy / h) * h; y < LOGICAL_H; y += h) {
        // 模様は場所で決まる一部の升にだけ貼る。全部に貼ると格子に並んで見える
        if (scatter(cell, y / h) % 5 > 1) continue;
        const from = Math.max(y, fy);
        p.drawImage(body, u, (from - y) / 2, 1, (y + h - from) / 2, sx, from, 2, y + h - from);
      }
    }
    // 岸壁: 水ぎわまでの陸は、底まで続くコンクリートの壁
    const walled = material.wall !== undefined && camX + sx <= waterlineX;
    if (walled) {
      p.fillStyle = material.landColor;
      p.fillRect(sx, fy, 2, wallBottom - fy);
      if (wall) {
        const h = wall.height * 2;
        for (let y = fy; y < wallBottom; y += h) {
          const rows = Math.min(h, wallBottom - y);
          p.drawImage(wall, u, 0, 1, rows / 2, sx, y, 2, rows);
        }
      }
    }
    // 底の深い所は一段暗くする（地面の線に沿わせて、厚みを出す）
    const deep = (walled ? wallBottom - WALL_FOOT : fy) + STRATUM + (scatter(Math.floor((camX + sx) / 6), 0) % 3) * 2;
    p.fillStyle = 'rgba(0, 0, 0, 0.12)';
    p.fillRect(sx, deep, 2, Math.max(0, LOGICAL_H - deep));
    const dry = fy < surfaceY;
    const cap = dry || walled ? land : top;
    if (!cap) {
      if (dry) {
        p.fillStyle = material.landColor;
        p.fillRect(sx, fy, 2, 8);
      }
      continue;
    }
    const capH = cap.height * 2;
    // 壁の面は壁の絵が見えるので、岸の上の表面は 1 段だけ
    const face = walled ? capH : Math.max(capH, Math.max(heightAt(sx - 2), heightAt(sx + 2)) - fy + 4);
    for (let y = fy; y < fy + face; y += capH) {
      const h = Math.min(capH, fy + face - y);
      p.drawImage(cap, u, 0, 1, h / 2, sx, y, 2, h);
    }
  }
}

function drawPart(
  p: CanvasRenderingContext2D, area: AreaId, spot: SpotKind, floorAt: FloorAt, placed: Placed, camX: number, t: number,
): void {
  const part = PARTS[placed.part]!;
  const img = reelSprite(placed.part);
  if (!img) return;
  const frames = part.frames ?? 1;
  const w = img.width / frames;
  const h = img.height;
  const left = placed.x - camX - w;
  if (left + w * 2 < -8 || left > LOGICAL_W + 8) return;
  const frame = frames > 1 ? Math.floor(t * 4) % frames : 0;
  // 坂では低い方に根元を合わせて、浮かないようにする
  const top = placed.at === 'surface'
    ? SHORES[area].surfaceY - (part.lift ?? 0) * 2
    : even(Math.max(...[-w / 2, 0, w / 2].map((d) => floorAt(placed.x + d)))) + 2 - h * 2;
  const slice = (row: number, rows: number, dx: number) =>
    p.drawImage(img, frame * w, row, w, rows, left + dx, top + row * 2, w * 2, rows * 2);
  if (!part.sway) {
    // 水面の草の茎は、底より下を描かない
    const rows = placed.at === 'surface' && part.kind === 'plant'
      ? Math.min(h, Math.floor((even(floorAt(placed.x)) + 2 - top) / 2))
      : h;
    slice(0, rows, 0);
    return;
  }
  // 根元を止めて上半分を 1 画素ゆらす。流れの中では岸の側へなびく
  const sway = Math.round(Math.sin(t * 1.6 + placed.x * 0.13)) * 2;
  const lean = usedSpot(area, spot) === 'current' && part.kind === 'plant' ? -2 : 0;
  const q = Math.floor(h / 4);
  slice(0, q, sway + lean * 2);
  slice(q, q, sway + lean);
  slice(q * 2, h - q * 2, 0);
}

/** camX は画面の左端の世界の x（2 の倍数）。shape は底の形の番号 */
export function drawReelBg(
  p: CanvasRenderingContext2D, area: AreaId, spot: SpotKind, camX: number, t: number, shape = 0,
): void {
  const { surfaceY } = SHORES[area];
  const floorAt: FloorAt = (x) => floorY(area, spot, x, shape);
  const smoothing = p.imageSmoothingEnabled;
  p.imageSmoothingEnabled = false;
  p.fillStyle = SKY;
  p.fillRect(0, 0, LOGICAL_W, surfaceY);
  drawFar(p, area, camX);
  drawWater(p, area);
  drawChannel(p, area, floorAt, camX);
  if (usedSpot(area, spot) === 'current') drawFlow(p, area, floorAt, camX, t);
  drawFloor(p, area, floorAt, camX);
  drawHull(p, area, floorAt, camX);
  for (const placed of decorFor(area, spot)) drawPart(p, area, spot, floorAt, placed, camX, t);

  // 水面のきらめき（水のある所だけ）
  p.fillStyle = 'rgba(255, 255, 255, 0.6)';
  for (let i = 0; i < 8; i++) {
    const x = even(wrap(i * 53 + t * 20 - camX, 424)) - 40;
    if (floorAt(camX + x) > surfaceY + 8) p.fillRect(x, surfaceY + 2 + (i % 2) * 4, 12, 2);
  }
  p.imageSmoothingEnabled = smoothing;
}
