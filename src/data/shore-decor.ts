// 釣る画面に置く部品。名前は assets/reel の PNG の名前と同じ（絵は pixel-asset-forge の scene 型）。
// x は世界の座標（2 の倍数）。毎回同じ絵になるように、並びは決めて書く。物は魚より奥に描く。
import type { AreaId, SpotKind } from '../core/types';
import { usedSpot } from '../world/shore';

export type PartKind = 'plant' | 'rock' | 'small' | 'land' | 'fall';

export type Part = {
  kind: PartKind;
  /** 根元を止めて、上をゆらす */
  sway?: boolean;
  /** 生えてよい水の深さ */
  depth?: [min: number, max: number];
  /** 横に並べたコマの数（波と滝） */
  frames?: number;
  /** 水面に置く部品の、絵の上の端が水面より上に出る高さ（絵の画素）。負なら、その分だけ水の中に浮く */
  lift?: number;
};

export const PARTS: Record<string, Part> = {
  // ぬま
  grass_tuft: { kind: 'land' },
  reed: { kind: 'plant', sway: true, depth: [0, 45] },
  floating_leaf: { kind: 'plant', depth: [45, 92], lift: 3 },
  pond_weed: { kind: 'plant', sway: true, depth: [92, 220] },
  hornwort: { kind: 'plant', sway: true, depth: [92, 220] },
  sunk_branch: { kind: 'small' },
  pebble: { kind: 'small' },
  // かわ
  river_weed: { kind: 'plant', sway: true, depth: [40, 160] },
  round_rock_a: { kind: 'rock' },
  round_rock_b: { kind: 'rock' },
  round_rock_c: { kind: 'rock' },
  river_stone: { kind: 'land' },
  // けいりゅう
  big_boulder: { kind: 'land' },
  crag_a: { kind: 'rock' },
  crag_b: { kind: 'rock' },
  crag_c: { kind: 'rock' },
  waterfall: { kind: 'fall', frames: 2, lift: 44 },
  // すなはま
  beach_pine: { kind: 'land' },
  shell_a: { kind: 'small' },
  shell_b: { kind: 'small' },
  beach_wave: { kind: 'small', frames: 2, lift: 4 },
  // ひがた
  bank_reed: { kind: 'land', sway: true },
  burrow: { kind: 'small' },
  eelgrass: { kind: 'plant', sway: true, depth: [40, 100] },
  // いそ
  reef_crag: { kind: 'land' },
  reef_a: { kind: 'rock' },
  reef_b: { kind: 'rock' },
  reef_c: { kind: 'rock' },
  kelp: { kind: 'plant', sway: true, depth: [60, 310] },
  sargassum: { kind: 'plant', sway: true, depth: [60, 310] },
  rock_wave: { kind: 'small', frames: 2, lift: 12 },
  // みなと
  bollard: { kind: 'land' },
  block_a: { kind: 'rock' },
  block_b: { kind: 'rock' },
  old_tire: { kind: 'small' },
  quay_wave: { kind: 'small', frames: 2, lift: 4 },
  // おき
  drift_weed: { kind: 'small', frames: 2, lift: 3 },
  sea_wave: { kind: 'small', frames: 2, lift: 3 },
  // さんごのうみ
  palm_shore: { kind: 'land' },
  coral_branch_a: { kind: 'rock' },
  coral_branch_b: { kind: 'rock' },
  coral_table: { kind: 'rock' },
  coral_round: { kind: 'rock' },
  anemone: { kind: 'plant', sway: true, depth: [40, 170] },
  // しんかい
  seamount_a: { kind: 'rock' },
  seamount_b: { kind: 'rock' },
  seamount_c: { kind: 'rock' },
  sea_lily: { kind: 'plant', sway: true, depth: [190, 330] },
  glow_jelly: { kind: 'small', frames: 2, lift: -36 },
  glow_dots: { kind: 'small', frames: 2, lift: -58 },
};

export type Placed = { part: string; x: number; at: 'floor' | 'surface' | 'land' };

const on = (at: Placed['at'], part: string, ...xs: number[]): Placed[] => xs.map((x) => ({ part, x, at }));
const floor = (part: string, ...xs: number[]) => on('floor', part, ...xs);
const surface = (part: string, ...xs: number[]) => on('surface', part, ...xs);
const land = (part: string, ...xs: number[]) => on('land', part, ...xs);

/** どの位置の種類でも同じ所（始まりのまわりの外） */
const OUTSIDE: Record<AreaId, Placed[]> = {
  pond: [
    ...land('grass_tuft', 10, 40),
    ...floor('reed', 96, 110, 142, 158),
    ...surface('floating_leaf', 190, 228, 282),
    ...floor('pond_weed', 334, 392, 418, 502, 866, 952),
    ...floor('hornwort', 362, 468, 544, 908),
    ...floor('sunk_branch', 452),
    ...floor('pebble', 214, 522),
  ],
  brook: [
    ...land('river_stone', 20, 58),
    ...floor('round_rock_a', 130, 556),
    ...floor('round_rock_b', 262, 906),
    ...floor('round_rock_c', 372),
    ...floor('river_weed', 236, 330, 440, 522, 870, 948),
    ...floor('pebble', 158, 488),
  ],
  stream: [
    ...land('big_boulder', 18),
    ...floor('crag_a', 352, 812),
    ...floor('crag_b', 152, 740),
    ...floor('crag_c', 250, 414),
  ],
  beach: [
    ...land('beach_pine', 42),
    ...surface('beach_wave', 80),
    ...floor('shell_a', 152, 322, 592, 1162),
    ...floor('shell_b', 236, 452, 716, 1224),
  ],
  tideflat: [
    ...land('bank_reed', 24),
    ...floor('burrow', 172, 218, 344, 418, 906),
    ...floor('eelgrass', 522, 546, 872),
    ...floor('pebble', 262),
  ],
  rocky: [
    ...land('reef_crag', 20),
    ...surface('rock_wave', 98),
    ...floor('kelp', 102, 116, 178, 232, 470, 882, 962),
    ...floor('sargassum', 302, 414),
    ...floor('reef_a', 372, 924),
    ...floor('reef_b', 528),
    ...floor('reef_c', 200),
  ],
  port: [
    ...land('bollard', 16),
    ...surface('quay_wave', 106),
    ...floor('old_tire', 214),
    ...floor('block_b', 318, 946),
    ...floor('block_a', 436),
    ...floor('shell_a', 150, 520),
    ...floor('pebble', 266, 372, 912),
  ],
  // 底が見えないので、水面の物だけ
  offshore: [...surface('sea_wave', 262, 352, 470, 912)],
  // 釣り上げるまでの間ずっとサンゴの海に見えるよう、途中の浅瀬にも置く
  coral: [
    ...land('palm_shore', 28),
    ...surface('beach_wave', 90),
    ...floor('coral_round', 192, 526),
    ...floor('coral_branch_b', 226, 868),
    ...floor('coral_branch_a', 436),
    ...floor('coral_table', 348, 956),
    ...floor('anemone', 288, 478, 908),
    ...floor('shell_a', 160, 394, 558),
    ...floor('shell_b', 256),
  ],
  // 光る物は、暗い水の中の目印。1 画面に 3 つまで
  deep: [
    ...floor('seamount_b', 196),
    ...floor('seamount_a', 334, 930),
    ...floor('seamount_c', 462),
    ...floor('sea_lily', 262, 404, 520, 884),
    ...surface('glow_jelly', 230, 540),
    ...surface('glow_dots', 392, 930),
  ],
};

/** 始まりのまわり（始まりの x ± 135）の、位置の種類ごとの並び */
const AROUND_START: Record<AreaId, { shore: Placed[] } & Partial<Record<SpotKind, Placed[]>>> = {
  pond: {
    shore: [...floor('pond_weed', 610), ...floor('hornwort', 702), ...floor('pebble', 780)],
    weed: [...floor('pond_weed', 592, 618, 660, 694, 752, 800), ...floor('hornwort', 640, 726, 776, 828)],
    deep: [...floor('hornwort', 640), ...floor('sunk_branch', 752)],
  },
  brook: {
    shore: [...floor('round_rock_c', 562), ...floor('river_weed', 640), ...floor('round_rock_a', 690), ...floor('round_rock_b', 762)],
    weed: [...floor('river_weed', 590, 618, 652, 690, 736, 786, 822), ...floor('round_rock_b', 762)],
    current: [...floor('river_weed', 606, 668, 746, 810), ...floor('round_rock_c', 704)],
  },
  stream: {
    shore: [...floor('crag_b', 500), ...surface('waterfall', 604)],
    deep: [...floor('crag_c', 520), ...surface('waterfall', 604)],
    current: [...floor('crag_b', 486), ...surface('waterfall', 604), ...floor('crag_c', 678)],
    rock: [...floor('crag_a', 468, 612), ...floor('crag_b', 516, 670), ...floor('crag_c', 560), ...surface('waterfall', 604)],
  },
  beach: {
    shore: [...floor('shell_a', 930), ...floor('shell_b', 1060)],
    deep: [...floor('shell_b', 1008)],
    current: [...floor('shell_a', 900), ...floor('shell_b', 1048)],
  },
  tideflat: {
    shore: [...floor('eelgrass', 600), ...floor('burrow', 722)],
    weed: [...floor('eelgrass', 584, 612, 642, 678, 724, 772, 826)],
    current: [...floor('eelgrass', 590, 636, 804), ...floor('burrow', 722)],
  },
  rocky: {
    shore: [...floor('kelp', 640), ...floor('reef_b', 772)],
    weed: [...floor('kelp', 588, 662, 750, 830), ...floor('sargassum', 620, 700, 792)],
    deep: [...floor('reef_a', 772)],
    rock: [...floor('reef_a', 590, 776), ...floor('reef_b', 650, 830), ...floor('reef_c', 712)],
  },
  port: {
    shore: [...floor('shell_b', 612), ...floor('pebble', 664), ...floor('block_b', 800)],
    deep: [...floor('old_tire', 630), ...floor('pebble', 784)],
    rock: [...floor('block_a', 604, 778), ...floor('block_b', 668, 840)],
  },
  offshore: {
    shore: [...surface('sea_wave', 604, 748)],
    deep: [...surface('sea_wave', 604, 748)],
    current: [...surface('drift_weed', 598, 668, 790), ...surface('sea_wave', 722)],
  },
  coral: {
    shore: [...floor('coral_round', 612), ...floor('coral_branch_b', 794), ...floor('anemone', 640), ...floor('shell_b', 744)],
    rock: [
      ...floor('coral_table', 604, 772), ...floor('coral_branch_a', 660, 826), ...floor('coral_round', 632, 740),
      ...floor('coral_branch_b', 694, 798), ...floor('anemone', 716),
    ],
    deep: [...floor('coral_round', 806), ...floor('shell_a', 636), ...floor('shell_b', 752)],
  },
  deep: {
    shore: [...floor('seamount_c', 610), ...floor('seamount_b', 806), ...floor('sea_lily', 668, 742), ...surface('glow_dots', 672), ...surface('glow_jelly', 800)],
    rock: [
      ...floor('seamount_a', 604, 770), ...floor('seamount_c', 662, 836), ...floor('seamount_b', 712), ...floor('sea_lily', 640),
      ...surface('glow_dots', 672), ...surface('glow_jelly', 800),
    ],
  },
};

export function decorFor(area: AreaId, spot: SpotKind): Placed[] {
  const around = AROUND_START[area];
  return [...OUTSIDE[area], ...(around[usedSpot(area, spot)] ?? around.shore)];
}

/** 底の表面・中身・岸の上の PNG と、読めないときの色 */
type Ground = {
  top: string; body: string; land: string; color: string; landColor: string;
  /** 岸がまっすぐな壁のとき、水ぎわまでの陸の中身。無ければ底と同じ中身 */
  wall?: string;
  /** 船から投げる場所で、陸の代わりに置く船の横腹 */
  hull?: string;
};
/** 底の無い海（shores.ts の bottomless）で、底と陸の代わりに置く船の横腹の PNG と、読めないときの色（横腹と甲板） */
type Hull = { top?: undefined; hull: string; color: string; landColor: string };
export type Material = Ground | Hull;

export const MATERIALS: Record<AreaId, Material> = {
  pond: { top: 'mud_top', body: 'mud_body', land: 'grass_land', color: '#7e7060', landColor: '#4f8c36' },
  brook: { top: 'pebble_top', body: 'pebble_body', land: 'gravel_land', color: '#6b7380', landColor: '#9fa8b4' },
  stream: { top: 'crag_top', body: 'crag_body', land: 'crag_land', color: '#6e6478', landColor: '#8a8f98' },
  beach: { top: 'sand_top', body: 'sand_body', land: 'sand_land', color: '#c4ac6a', landColor: '#e8d9a0' },
  tideflat: { top: 'flat_top', body: 'flat_body', land: 'flat_land', color: '#a48e58', landColor: '#8a7a5a' },
  rocky: { top: 'reef_top', body: 'reef_body', land: 'reef_land', color: '#58565c', landColor: '#7a7a78' },
  port: { top: 'port_top', body: 'port_body', land: 'quay_land', color: '#837d6c', landColor: '#aeb1ac', wall: 'quay_wall' },
  offshore: { hull: 'ship_side', color: '#3d7fbb', landColor: '#c08b52' },
  coral: { top: 'coral_top', body: 'coral_body', land: 'sand_land', color: '#eadfbd', landColor: '#e8d9a0' },
  // 水ぎわの陸の側は船で隠れるので、land は画面に出ない
  deep: { top: 'abyss_top', body: 'abyss_body', land: 'abyss_top', color: '#5d6985', landColor: '#c08b52', hull: 'ship_side' },
};

/** 遠くの景色の PNG */
export const FAR: Record<AreaId, string> = {
  pond: 'far_pond', brook: 'far_brook', stream: 'far_stream', beach: 'far_beach', tideflat: 'far_tideflat', rocky: 'far_rocky', port: 'far_port',
  offshore: 'far_offshore', coral: 'far_coral', deep: 'far_deep',
};
