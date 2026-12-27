import type { AreaId } from '../core/types';
import { AREA_ORDER, CLEAR_AREAS } from '../data/areas';
import { FISH, LEGEND } from '../data/fish';
import type { Fish } from '../core/types';
import type { SaveData } from '../save/save';

type Caught = Record<string, number>;

/** 大物でも珍しい魚でも隠しボスでもない魚 */
export function regularFishOf(area: AreaId): Fish[] {
  return FISH.filter((f) => f.area === area && !f.big && !f.rare && !f.legend);
}

export function bigFishOf(area: AreaId): Fish {
  const big = FISH.find((f) => f.area === area && f.big);
  if (!big) throw new Error(`場所 ${area} に大物がいない`);
  return big;
}

/** 大物が出るようになるのに要る、普通の魚の種類数（半分を切り上げ） */
export function bigThreshold(area: AreaId): number {
  return Math.ceil(regularFishOf(area).length * 0.5);
}

/** 大物が出るまでに足りない、普通の魚の種類数。足りていれば 0 */
export function bigsLeft(area: AreaId, caught: Caught): number {
  const n = regularFishOf(area).filter((f) => (caught[f.id] ?? 0) > 0).length;
  return Math.max(0, bigThreshold(area) - n);
}

export function isBigAvailable(area: AreaId, caught: Caught): boolean {
  return bigsLeft(area, caught) === 0;
}

/** 最初の場所は最初から、ほかは 1 つ前の場所の大物を大工か船長に見せると開く。shown は大物を見せた場所 */
export function isAreaOpen(area: AreaId, shown: readonly AreaId[]): boolean {
  const i = AREA_ORDER.indexOf(area);
  if (i <= 0) return true;
  return shown.includes(AREA_ORDER[i - 1]!);
}

/** 釣った魚を、大工か船長に見せると開く場所。大物をはじめて釣り、しかもつぎの場所があるときだけ。無ければ null */
export function openedArea(fish: Fish, firstTime: boolean): AreaId | null {
  if (!fish.big || !firstTime) return null;
  return AREA_ORDER[AREA_ORDER.indexOf(fish.area) + 1] ?? null;
}

/** 最初の 6 か所の大物を全部釣ったか */
export function isCleared(caught: Caught): boolean {
  return CLEAR_AREAS.every((a) => (caught[bigFishOf(a).id] ?? 0) > 0);
}

/** 10 か所の大物を全部釣ったか */
export function isAllCleared(caught: Caught): boolean {
  return AREA_ORDER.every((a) => (caught[bigFishOf(a).id] ?? 0) > 0);
}

/** お祝いの種類。最初の 6 か所・10 か所の全部・結びの後 */
export type Celebration = 'six' | 'all' | 'legend';

/** ジンベエザメを釣ったか */
export function isLegendCaught(caught: Caught): boolean {
  return (caught[LEGEND.id] ?? 0) > 0;
}

/** ジンベエザメを釣って、結びをまだ見終えていないか */
export function needsEnding(save: Pick<SaveData, 'caught' | 'legendSeen'>): boolean {
  return isLegendCaught(save.caught) && !save.legendSeen;
}

export type NextScene = { to: 'clear'; arg: Celebration } | { to: 'ending' } | { to: 'walk' };

/** 釣れた画面やお祝いのつぎの場面。6 か所 → 10 か所 → 結び の順で、もう見たものは飛ばす */
export function nextScene(save: Pick<SaveData, 'caught' | 'clearSeen' | 'allClearSeen' | 'legendSeen'>): NextScene {
  if (isCleared(save.caught) && !save.clearSeen) return { to: 'clear', arg: 'six' };
  if (isAllCleared(save.caught) && !save.allClearSeen) return { to: 'clear', arg: 'all' };
  return { to: needsEnding(save) ? 'ending' : 'walk' };
}

/** 図鑑の進み具合。隠しボスは、釣るまで数えない（いることを見せないため） */
export function areaCounts(area: AreaId, caught: Caught): { caught: number; total: number } {
  const all = FISH.filter((f) => f.area === area && (!f.legend || (caught[f.id] ?? 0) > 0));
  return { caught: all.filter((f) => (caught[f.id] ?? 0) > 0).length, total: all.length };
}
