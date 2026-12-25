// 旅の進み方の見せ方のうち、数で決まる所（純粋な関数）。描画と操作は walk.ts。
import type { AreaId, Vec2 } from '../core/types';
import { AREAS } from '../data/areas';
import { CARPENTER_SPOTS, carpenterBridge, readyToShow } from '../game/journey';
import { isAreaOpen } from '../game/progress';
import { RING_RADIUS } from '../render/big-mark';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import type { SaveData } from '../save/save';
import { regionAt } from '../world/regions';
import { SAIL_STOPS } from '../world/sail';

/** 大物の場所を映す動きの長さ（秒）: 行き・止まる・戻り */
const PAN = { go: 1, stay: 2.4, back: 0.9 };

/** 大物の場所を映す動き。k は 0 で主人公、1 で大物の場所。label は「この あたりだよ！」を出す間 */
export function panAt(t: number): { k: number; label: boolean; done: boolean } {
  const backAt = PAN.go + PAN.stay;
  const u = t < PAN.go ? t / PAN.go : Math.min(1, Math.max(0, 1 - (t - backAt) / PAN.back));
  return { k: u * u * (3 - 2 * u), label: t >= PAN.go && t < backAt, done: t >= backAt + PAN.back };
}

/** 帯の高さ */
export const BANNER_H = 46;
/** 帯の上端（ふだん） */
export const BANNER_TOP = 74;

/** 大物の場所を映している間の、帯の上端。ringY は輪の中心の高さ（論理座標）。輪に重なるなら輪の下へ */
export function panBannerTop(ringY: number): number {
  const gap = RING_RADIUS + 8;
  return ringY + gap <= BANNER_TOP || ringY - gap >= BANNER_TOP + BANNER_H ? BANNER_TOP : ringY + gap;
}

/** 木づちをふるう時刻（秒）: 最初・間・回数 */
export const HIT = { first: 0.35, every: 0.45, times: 4 };

/** 橋を直す動き。hits はふるった数、fixed は橋が直ったか */
export function mendAt(t: number): { hits: number; fixed: boolean; done: boolean } {
  const hits = t < HIT.first ? 0 : Math.min(HIT.times, Math.floor((t - HIT.first) / HIT.every) + 1);
  return { hits, fixed: t >= 2.1, done: t >= 3 };
}

/** 直した大工が、つぎの橋へ移るまでに離れる長さ（マス） */
const LEAVE_RANGE = 20;

/** 大工のいる橋。bridge は今いる橋、at は主人公の位置。直した後は、主人公が離れるまでそこにいて、つぎの橋へ移る */
export function workingBridge(bridge: AreaId | null, shown: readonly AreaId[], at: Vec2): AreaId | null {
  const spot = bridge && isAreaOpen(bridge, shown) ? CARPENTER_SPOTS[bridge] : null;
  const stays = spot && Math.hypot(at.x - spot.x, at.y - spot.y) < LEAVE_RANGE;
  return stays ? bridge : carpenterBridge(shown);
}

/** 相手のマスの中心から、頭の上の「!」の上端まで */
export const MARK_TOP = 42;
/** 矢印の中心と、画面の端との空き。上下は図鑑の枠に重ならない長さ */
const ARROW_GAP = { x: 26, y: 58 };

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

/** 見せる相手のいるマス。大工・船長本人・いまいる区画の船。bridge は大工が今いる橋。見せる大物が無いか、大工がまだその橋にいなければ null */
export function showSpot(save: Pick<SaveData, 'caught' | 'shown'>, at: Vec2, bridge: AreaId | null): Vec2 | null {
  const area = readyToShow(save);
  if (!area) return null;
  const spot = CARPENTER_SPOTS[area];
  if (spot) return bridge === area ? spot : null;
  if (area === 'offshore') return { x: AREAS.port.requester.x, y: AREAS.port.requester.y };
  const here = regionAt(at.x, at.y);
  const stop = SAIL_STOPS.find((s) => regionAt(s.dock.x, s.dock.y) === here);
  return (stop && SHIP_SPOTS[stop.area]) ?? null;
}
