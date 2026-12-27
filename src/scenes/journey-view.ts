// 旅の進み方の見せ方のうち、数で決まる所（純粋な関数）。描画と操作は walk.ts。
import type { AreaId, Vec2 } from '../core/types';
import { AREAS } from '../data/areas';
import { CARPENTER_SPOTS, readyToShow } from '../game/journey';
import { doctorWaits, legendWaits } from '../game/legend';
import { RING_RADIUS } from '../render/big-mark';
import { FOOT_X, FOOT_Y, FRAME } from '../render/player-frame';
import { LOGICAL_H, LOGICAL_W, TILE } from '../render/viewport';
import type { SaveData } from '../save/save';
import { regionAt } from '../world/regions';
import { SAIL_STOPS } from '../world/sail';

/** 大物の場所を映す動きの長さ（秒）: 行き・止まる・戻り */
const PAN = { go: 1, stay: 2.4, back: 0.9 };

/** 大物の場所を映す動き。k は 0 で主人公、1 で大物の場所。label は大物の場所の印（▼）を出す間 */
export function panAt(t: number): { k: number; label: boolean; done: boolean } {
  const backAt = PAN.go + PAN.stay;
  const u = t < PAN.go ? t / PAN.go : Math.min(1, Math.max(0, 1 - (t - backAt) / PAN.back));
  return { k: u * u * (3 - 2 * u), label: t >= PAN.go && t < backAt, done: t >= backAt + PAN.back };
}

/** 帯の高さ */
export const BANNER_H = 46;
/** 帯の上端（ふだん） */
export const BANNER_TOP = 74;

/** 大物の場所の ▼ の高さ（大きさ 62 のアイコンの、図形の高さ） */
export const PAN_MARK_H = 31;
/** ▼ の上の端は、左上の札と右上の本より下 */
const PAN_MARK_TOP = 50;

/**
 * 大物の場所を映している間の ▼。ringY は輪の中心の高さ（論理座標）。tip は先の高さ。
 * ふだんは輪の上から下向き。上に空きが無ければ、輪の下から上向き（up）
 */
export function panMark(ringY: number): { tip: number; up: boolean } {
  const gap = RING_RADIUS + 16;
  const up = ringY - gap - PAN_MARK_H < PAN_MARK_TOP;
  return { tip: up ? ringY + gap : ringY - gap, up };
}

/** 木づちをふるう時刻（秒）: 最初・間・回数 */
export const HIT = { first: 0.35, every: 0.45, times: 4 };

/** 橋を直す動き。hits はふるった数、fixed は橋が直ったか */
export function mendAt(t: number): { hits: number; fixed: boolean; done: boolean } {
  const hits = t < HIT.first ? 0 : Math.min(HIT.times, Math.floor((t - HIT.first) / HIT.every) + 1);
  return { hits, fixed: t >= 2.1, done: t >= 3 };
}

/** マス cell に立つ人の絵（32×32、足もとはマスの下端の中央）が、画面に 1 画素でも映るか。cam は画面の左上の、地図の画素 */
export function spriteOnScreen(cell: Vec2, cam: Vec2): boolean {
  const x = Math.round((cell.x + 0.5) * TILE - Math.round(cam.x) - FOOT_X);
  const y = Math.round((cell.y + 1) * TILE - Math.round(cam.y) - FOOT_Y);
  return x + FRAME > 0 && x < LOGICAL_W && y + FRAME > 0 && y < LOGICAL_H;
}

/** 相手のマスの中心から、頭の上の「!」の上端まで */
export const MARK_TOP = 42;
/** 矢印の中心と、画面の端との空き。上下は右上の本のボタンと左上の場所の札に重ならない長さ */
const ARROW_GAP = { x: 26, y: 68 };

/** 画面の端の矢印。相手（と頭の上の「!」）が画面の中なら null。x・y・target は論理座標 */
export function edgeArrow(target: Vec2): { x: number; y: number; angle: number } | null {
  if (target.x >= 8 && target.x <= LOGICAL_W - 8 && target.y >= MARK_TOP && target.y <= LOGICAL_H - 8) return null;
  const cx = LOGICAL_W / 2;
  const cy = LOGICAL_H / 2;
  const angle = Math.atan2(target.y - cy, target.x - cx);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const reach = Math.min((cx - ARROW_GAP.x) / Math.max(0.001, Math.abs(cos)), (cy - ARROW_GAP.y) / Math.max(0.001, Math.abs(sin)));
  return { x: cx + cos * reach, y: cy + sin * reach, angle };
}

/** 船の「!」を出すマス。押すと船に乗れる、船の上のマス（大きな船は船首） */
const SHIP_SPOTS: Partial<Record<AreaId, Vec2>> = {
  port: { x: 71, y: 121 },
  offshore: { x: 12, y: 150 },
  coral: { x: 44, y: 163 },
  deep: { x: 72, y: 150 },
};

/** いまいる区画の船の「!」のマス */
function shipSpot(at: Vec2): Vec2 | null {
  const here = regionAt(at.x, at.y);
  const stop = SAIL_STOPS.find((s) => regionAt(s.dock.x, s.dock.y) === here);
  return (stop && SHIP_SPOTS[stop.area]) ?? null;
}

/** 行き先の画面で「!」を付ける場所。博士の しんかい か、ほしの魚の影が出た おき */
export function markedStop(save: Pick<SaveData, 'caught' | 'shown'>): 'deep' | 'offshore' | null {
  if (doctorWaits(save)) return 'deep';
  return legendWaits(save) ? 'offshore' : null;
}

/** 行き先が決まっているときの目印。そこにいれば博士（おき では影と輪が見えるので無し）、ほかの場所では船 */
function goalSpot(save: Pick<SaveData, 'caught' | 'shown'>, at: Vec2): Vec2 | null {
  const goal = markedStop(save);
  if (!goal) return null;
  const { requester } = AREAS[goal];
  if (regionAt(at.x, at.y) !== regionAt(requester.x, requester.y)) return shipSpot(at);
  return goal === 'deep' ? { x: requester.x, y: requester.y } : null;
}

/** 見せる相手のいるマス。大工・船長本人・いまいる区画の船。bridge は大工が着いている橋（歩いていれば null）。大工がまだその橋にいなければ null。橋も船も全部開いた後は、博士と、ほしの魚の影への目印 */
export function showSpot(save: Pick<SaveData, 'caught' | 'shown'>, at: Vec2, bridge: AreaId | null): Vec2 | null {
  const area = readyToShow(save);
  if (!area) return goalSpot(save, at);
  const spot = CARPENTER_SPOTS[area];
  if (spot) return bridge === area ? spot : null;
  if (area === 'offshore') return { x: AREAS.port.requester.x, y: AREAS.port.requester.y };
  return shipSpot(at);
}
