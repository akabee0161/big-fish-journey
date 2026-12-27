// 隠しボス（ジンベエザメ）が現れる条件と場所（純粋な関数）。
import type { Fish, Vec2 } from '../core/types';
import { LEGEND } from '../data/fish';
import type { SaveData } from '../save/save';
import { bigFishOf } from './progress';

type Progress = Pick<SaveData, 'caught' | 'shown'>;

/** 影と輪の中心。おき の、クロマグロとは船をはさんで反対側の海 */
export const LEGEND_SPOT: Vec2 = { x: 6, y: 154 };
/** 中心から何マス以内（斜めも）なら食いつくか。3 なら 7×7 マス */
export const LEGEND_RANGE = 3;

const has = (save: Progress, fish: Fish) => (save.caught[fish.id] ?? 0) > 0;

/** 博士に見せるダイオウイカを持っているか */
export function doctorWaits(save: Progress): boolean {
  return has(save, bigFishOf('deep')) && !save.shown.includes('deep');
}

/** おき に、ほしの魚の影が出ているか。釣った後も出る */
export function isLegendOut(save: Progress): boolean {
  return save.shown.includes('deep');
}

/** 影が出ていて、まだ釣っていないか */
export function legendWaits(save: Progress): boolean {
  return isLegendOut(save) && !has(save, LEGEND);
}
