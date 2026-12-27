// 隠しボス（ジンベエザメ）が現れる条件と場所（純粋な関数）。
import type { Vec2 } from '../core/types';
import type { SaveData } from '../save/save';
import { bigFishOf, isLegendCaught } from './progress';

type Progress = Pick<SaveData, 'caught' | 'shown'>;

/** 影と輪の中心。おき の、クロマグロとは船をはさんで反対側の海 */
export const LEGEND_SPOT: Vec2 = { x: 6, y: 154 };
/** 中心から何マス以内（斜めも）なら食いつくか。3 なら 7×7 マス */
export const LEGEND_RANGE = 3;

/** 博士に見せるダイオウイカを持っているか */
export function doctorWaits(save: Progress): boolean {
  return (save.caught[bigFishOf('deep').id] ?? 0) > 0 && !save.shown.includes('deep');
}

/** おき に、ほしの魚の影が出ているか。釣った後も出る */
export function isLegendOut(save: Progress): boolean {
  return save.shown.includes('deep');
}

/** 船の上から投げて届く、いちばん左の列 */
const REACH_X = 5;

/** 影が出ている間に押した水 cell の、投げる先。輪の左の端は船から届かないので、同じ高さの届くマスへ寄せる */
export function legendTarget(cell: Vec2, save: Progress): Vec2 {
  const inRing = Math.max(Math.abs(cell.x - LEGEND_SPOT.x), Math.abs(cell.y - LEGEND_SPOT.y)) <= LEGEND_RANGE;
  return isLegendOut(save) && inRing ? { x: Math.max(cell.x, REACH_X), y: cell.y } : cell;
}

/** 影が出ていて、まだ釣っていないか */
export function legendWaits(save: Progress): boolean {
  return isLegendOut(save) && !isLegendCaught(save.caught);
}
