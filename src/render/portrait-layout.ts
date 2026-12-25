// 会話の立ち絵をどこに置くか（論理座標）。高さは設計書 2026-12-22-talk-portraits の値。
import type { PersonName } from '../game/journey';
import type { Look } from '../save/save';
import { LOGICAL_H, LOGICAL_W } from './viewport';

/** 吹き出しの上端（論理座標） */
export const BUBBLE_TOP = LOGICAL_H - 150;
/** 画面の左右の端との空き */
const SIDE_GAP = 8;
/** 足元が吹き出しに隠れる高さ */
const FOOT_HIDDEN = 15;

export type PortraitName = PersonName | 'player_boy' | 'player_girl';

const HEIGHTS: Record<PortraitName, number> = {
  pond: 280,
  brook: 225,
  stream: 280,
  beach: 270,
  tideflat: 240,
  rocky: 285,
  port: 275,
  offshore: 285,
  coral: 285,
  deep: 280,
  carpenter: 285,
  player_boy: 230,
  player_girl: 230,
};

/** 主人公の立ち絵の名前。見た目を選んでいない古いセーブは男の子 */
export function playerPortrait(look: Look | null): PortraitName {
  return look === 'girl' ? 'player_girl' : 'player_boy';
}

export function portraitHeight(name: PortraitName): number {
  return HEIGHTS[name];
}

export function portraitRect(
  name: PortraitName, side: 'left' | 'right', imageW: number, imageH: number,
): { x: number; y: number; w: number; h: number } {
  const h = HEIGHTS[name];
  const w = (imageW * h) / imageH;
  const x = side === 'left' ? SIDE_GAP : LOGICAL_W - SIDE_GAP - w;
  return { x, y: BUBBLE_TOP + FOOT_HIDDEN - h, w, h };
}
