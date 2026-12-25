// マスに重ねる 16×16 の絵を、まわりのマスとマスの番号から選ぶ規則（純粋な関数。描くのは placeholder.ts の drawMapCell）。
// 絵の名前は pixel-asset-forge/assets/tile/<名前>.txt と同じ。木・家など、マスからはみ出す物は stand-art.ts。
import type { AreaId } from '../core/types';
import type { WorldMap } from '../world/map';
import {
  WATER_RANK, cliffPart, groundAt, hash, isCliff, isCoral, isSalt, isSeamount, isShipDeck, isWater, waterKind, type Ground, type WaterKind,
} from './field';

/** 8×8 の 4 つの位置 */
export type Quarter = 'nw' | 'ne' | 'sw' | 'se';
/** ふちの 8×8 の形。h=北か南が外、v=西か東が外、outer=2 辺が外、inner=斜めだけが外、open=ふち無し */
export type EdgeShape = 'open' | 'h' | 'v' | 'outer' | 'inner';
/** 1 枚の 16×16 の絵の名前。quarter があれば、その 8×8 だけを同じ位置に描く */
export type Layer = { art: string; quarter?: Quarter };

const QUARTERS: Quarter[] = ['nw', 'ne', 'sw', 'se'];

type CellTest = (x: number, y: number) => boolean;

/** 8×8 の quarter が見る 3 マス（縦・横・斜めの順）の、マスから見た向き */
function lookedCells(quarter: Quarter): [number, number][] {
  const sx = quarter.endsWith('w') ? -1 : 1;
  const sy = quarter.startsWith('n') ? -1 : 1;
  return [[0, sy], [sx, 0], [sx, sy]];
}

/** isOutside(dx, dy) は、このマスから見た隣のマスがふちの外側かどうか */
export function edgeShape(quarter: Quarter, isOutside: (dx: number, dy: number) => boolean): EdgeShape {
  const [v, h, d] = lookedCells(quarter).map(([dx, dy]) => isOutside(dx, dy));
  if (v && h) return 'outer';
  if (v) return 'h';
  if (h) return 'v';
  return d ? 'inner' : 'open';
}

/** ふちのある 8×8 ごとに、形と、外側になっている隣のマス（縦・横・斜めの順） */
function eachEdge(
  x: number, y: number, isOutside: CellTest, use: (quarter: Quarter, shape: EdgeShape, outside: [number, number][]) => void,
): void {
  for (const quarter of QUARTERS) {
    const shape = edgeShape(quarter, (dx, dy) => isOutside(x + dx, y + dy));
    if (shape === 'open') continue;
    const cells = lookedCells(quarter).map(([dx, dy]): [number, number] => [x + dx, y + dy]);
    use(quarter, shape, cells.filter(([cx, cy]) => isOutside(cx, cy)));
  }
}

// ---- 水 ----

function waterBase(map: WorldMap, x: number, y: number, kind: WaterKind, salt: boolean): string {
  if (kind === 'current') return `water_current_${salt ? 'salt_' : ''}${(x & 1) + (y & 1) * 2}`; // 2×2 マスで 1 回りする流れの筋
  if (kind === 'deep' && map.tile(x, y)?.area === 'deep') return `water_deep_abyss_${hash(x, y, 8) % 5}`; // しんかい
  return `water_${kind}_${salt ? 'salt' : 'fresh'}_${hash(x, y, 8) % (kind === 'weed' ? 4 : 5)}`;
}

function waterLayers(map: WorldMap, x: number, y: number): Layer[] {
  const kind = waterKind(map, x, y);
  const salt = isSalt(map, x, y);
  const out: Layer[] = [{ art: waterBase(map, x, y, kind, salt) }];
  // 浅い種類の水との境: 浅い方の絵を敷いて、深い方のふちを重ねる
  const rank = (cx: number, cy: number) => WATER_RANK[waterKind(map, cx, cy)];
  eachEdge(x, y, (cx, cy) => isWater(map, cx, cy) && rank(cx, cy) < WATER_RANK[kind], (quarter, shape, cells) => {
    const [cx, cy] = cells.reduce((a, b) => (rank(...b) > rank(...a) ? b : a));
    out.push({ art: waterBase(map, x, y, waterKind(map, cx, cy), isSalt(map, cx, cy)), quarter });
    const edge = kind === 'current' ? 'edge_current' : `edge_${kind}_${salt ? 'salt' : 'fresh'}`;
    out.push({ art: `${edge}_${shape}`, quarter });
  });
  // 岸: 隣の陸の種類に合わせる。地図の外（区画の外）には岸を描かず、海が続いて見えるようにする
  const isLand: CellTest = (cx, cy) => map.glyph(cx, cy) !== '' && !isWater(map, cx, cy);
  eachEdge(x, y, isLand, (quarter, shape, cells) => {
    const [cx, cy] = cells[0]!;
    const land = isCliff(map, cx, cy) ? 'cliff' : groundAt(map, cx, cy) ?? 'grass';
    const name = land === 'grass' ? 'shore_grass' : `shore_${land === 'reef' ? 'rock' : land}_${salt ? 'salt' : 'fresh'}`;
    out.push({ art: `${name}_${shape}`, quarter });
  });
  return out;
}

// ---- 崖 ----

function cliffLayers(map: WorldMap, x: number, y: number): Layer[] {
  const part = cliffPart(map, x, y);
  if (part === 'top') {
    const k = hash(x, y, 31) % 20;
    const out: Layer[] = [{ art: `cliff_top_${k >= 1 && k <= 3 ? k : 0}` }];
    eachEdge(x, y, (cx, cy) => !isCliff(map, cx, cy), (quarter, shape) => out.push({ art: `cliff_rim_${shape}`, quarter }));
    return out;
  }
  const out: Layer[] = [{ art: `cliff_face_${part}_${x % 3}` }];
  if (!isCliff(map, x - 1, y)) out.push({ art: 'cliff_side', quarter: 'nw' }, { art: 'cliff_side', quarter: 'sw' });
  if (!isCliff(map, x + 1, y)) out.push({ art: 'cliff_side', quarter: 'ne' }, { art: 'cliff_side', quarter: 'se' });
  return out;
}

// ---- 地面 ----

/** 地面の濃淡（明るい草・乾いた砂・濡れた泥・一段高い岩）が広がる所。ゆるい大きな模様 */
function inPatch(x: number, y: number): boolean {
  return Math.sin(x * 0.55 + y * 0.21) + Math.sin(y * 0.62 - x * 0.17 + 1.3) + Math.sin((x + y) * 0.33 + 0.6) > 0.75;
}

function groundLayers(map: WorldMap, x: number, y: number, ground: Ground): Layer[] {
  // 岸壁は 2×3 マスで 1 枚の板。継ぎ目がつながるように、番号をマスの位置で決める
  const variant = ground === 'quay' ? (x & 1) + (y % 3) * 2 : hash(x, y, 5) % 6;
  const out: Layer[] = [{ art: `${ground}_${variant}` }];
  const patch: CellTest = (cx, cy) => groundAt(map, cx, cy) === ground && inPatch(cx, cy);
  if (patch(x, y)) {
    for (const quarter of QUARTERS) {
      const shape = edgeShape(quarter, (dx, dy) => !patch(x + dx, y + dy));
      out.push({ art: `${ground}_lt_${shape === 'open' ? variant : shape}`, quarter });
    }
  }
  if (ground !== 'grass') {
    eachEdge(x, y, (cx, cy) => groundAt(map, cx, cy) === 'grass',
      (quarter, shape) => out.push({ art: `fringe_grass_${shape}`, quarter }));
  }
  if (map.glyph(x, y - 1) === 'C') out.push({ art: `shade_${ground}_n` });
  if (map.glyph(x - 1, y) === 'C') out.push({ art: `shade_${ground}_w` });
  return out;
}

// ---- 飾り ----

/** 草地の飾り。0〜2=花、3=草むら、4=小石、5=シダ。けいりゅうは花を減らしてシダと小石を増やす */
const GRASS_DECO = [0, 1, 2, 3, 3, 3, 4];
const STREAM_DECO = [5, 5, 4, 3, 3, 0];
/** 砂・泥・岩場・岸壁の飾りの種類の数と、出やすさ（この数のうち種類の数だけ出る）。岸壁の 0 番（杭）は水ぎわだけなので数えない */
const COAST_DECO: Record<Exclude<Ground, 'grass'>, [number, number]> = { sand: [5, 34], mud: [4, 26], reef: [4, 26], quay: [3, 34] };
/** 水草の絵と種類の数（この数 + 1 マスに 1 マスは何も置かない） */
const WEED_ART: Record<AreaId, [string, number]> = {
  pond: ['lily', 4], brook: ['riverweed', 3], stream: ['riverweed', 3], beach: ['eelgrass', 3], tideflat: ['eelgrass', 3], rocky: ['kelp', 3],
  port: ['kelp', 3], offshore: ['kelp', 3], coral: ['kelp', 3], deep: ['kelp', 3],
};

/** 海の底の岩山: 暗いすそを敷いてから、尾根を 1 枚置く。すそは、となりの岩山とつなげ、外側だけ丸める */
function seamountLayers(map: WorldMap, x: number, y: number): Layer[] {
  const foot = QUARTERS.map((quarter): Layer => (
    { art: `seabed_${edgeShape(quarter, (dx, dy) => !isSeamount(map, x + dx, y + dy))}`, quarter }));
  return [...foot, { art: `seamount_${(hash(x * 3 + 2, y * 7 + 1, 59) >>> 5) % 5}` }];
}

function decoLayer(map: WorldMap, x: number, y: number): Layer[] {
  const glyph = map.glyph(x, y);
  const area = map.tile(x, y)?.area ?? null;
  if (glyph === 'v') {
    const [name, count] = WEED_ART[area ?? 'pond'];
    const k = (name === 'lily' ? hash(x, y, 55) : hash(x * 5 + 1, y * 11 + 2, 55) >>> 5) % (count + 1);
    return k < count ? [{ art: `${name}_${k}` }] : [];
  }
  if (isCoral(map, x, y)) return [{ art: `coral_${(hash(x * 3 + 2, y * 7 + 1, 57) >>> 5) % 5}` }];
  if (isSeamount(map, x, y)) return seamountLayers(map, x, y);
  const ground = groundAt(map, x, y);
  // 綱をつなぐ杭は、岸壁の水ぎわに 4 マスおき（桟橋の入口は空ける）
  if (glyph === 'q' && map.tile(x, y + 1)?.kind === 'water') return x % 4 === 2 ? [{ art: 'deco_quay_0' }] : [];
  // ほかの飾りは、物の下・崖の影・岸のふちには置かない
  if (!ground || !'.smkq'.includes(glyph) || map.glyph(x, y - 1) === 'C' || isWater(map, x, y + 1)) return [];
  if (ground === 'grass') {
    const k = (area === 'stream' ? STREAM_DECO : GRASS_DECO)[hash(x, y, 91) % 34];
    return k === undefined ? [] : [{ art: `deco_grass_${k}` }];
  }
  const [count, of] = COAST_DECO[ground];
  const k = (hash(x * 7 + 3, y * 13 + 5, 91) >>> 7) % of;
  return k < count ? [{ art: `deco_${ground}_${ground === 'quay' ? k + 1 : k}` }] : [];
}

/** マス (x, y) に下から順に重ねる絵。範囲の外は空 */
export function cellLayers(map: WorldMap, x: number, y: number, gateOpen: boolean): Layer[] {
  const tile = map.tile(x, y);
  if (!tile) return [];
  const glyph = map.glyph(x, y);
  if (glyph === 'B' || isShipDeck(map, x, y)) return waterLayers(map, x, y); // 船は stand-art.ts が描く
  if (glyph === 'd') {
    // 桟橋は幅 2 マス。板の影も絵に入っているので、橋の影は重ねない
    const side = map.glyph(x - 1, y) === 'd' ? 'e' : 'w';
    const beside = side === 'e' ? groundAt(map, x + 1, y) : null;
    // 東どなりが陸なら、水に落ちる影の無い板を、その地面の上に置く
    if (beside) return [...groundLayers(map, x, y, beside), { art: `pier_e_land_${y & 1}` }];
    return [...waterLayers(map, x, y), { art: `pier_${side}_${y & 1}` }];
  }
  if (tile.kind === 'water') return [...waterLayers(map, x, y), ...decoLayer(map, x, y)];
  if (tile.kind === 'bridge' || tile.kind === 'gate') {
    const kind = waterKind(map, x, y);
    const shade = kind === 'current' ? 'current' : isSalt(map, x, y) ? 'shore_salt' : 'shore_fresh';
    const deck = tile.kind === 'gate' && !gateOpen ? 'bridge_broken' : 'bridge';
    return [...waterLayers(map, x, y), { art: `bridge_shade_${shade}` }, { art: deck }];
  }
  if (isCliff(map, x, y)) return cliffLayers(map, x, y);
  return [...groundLayers(map, x, y, groundAt(map, x, y) ?? 'grass'), ...decoLayer(map, x, y)];
}
