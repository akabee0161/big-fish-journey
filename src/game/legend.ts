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

/** 影が出ていて、まだ釣っていないか */
export function legendWaits(save: Progress): boolean {
  return isLegendOut(save) && !isLegendCaught(save.caught);
}
