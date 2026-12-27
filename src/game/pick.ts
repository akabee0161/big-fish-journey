import type { Rng } from '../core/rng';
import type { AreaId, Fish, SpotKind, Vec2 } from '../core/types';
import { AREAS } from '../data/areas';
import { FISH, LEGEND } from '../data/fish';
import type { SaveData } from '../save/save';
import { LEGEND_RANGE, LEGEND_SPOT, isLegendOut } from './legend';
import { bigFishOf, isBigAvailable } from './progress';

/** 大物が出るようになった後、大物の位置に投げたときに大物が釣れる確率 */
export const BIG_CHANCE = 0.6;
/** 大物の位置（bigSpot）から何マス以内（斜めも）なら大物が食いつくか。2 なら 5×5 マス */
export const BIG_RANGE = 2;

const within = (a: Vec2, b: Vec2, range: number) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= range;

/**
 * 釣れる魚を決める。
 * おき に影が出ていて、target がその範囲なら、必ずジンベエザメ。
 * 大物が出るようになっていて、target が bigSpot から BIG_RANGE マス以内なら、BIG_CHANCE で大物。
 * そうでなければ、その場所の大物以外の魚から、spot の重みで抽選する
 */
export function pickFish(
  area: AreaId, spot: SpotKind, target: Vec2, save: Pick<SaveData, 'caught' | 'shown'>, rng: Rng,
): Fish {
  if (area === 'offshore' && isLegendOut(save) && within(target, LEGEND_SPOT, LEGEND_RANGE)) return LEGEND;
  if (within(target, AREAS[area].bigSpot, BIG_RANGE) && isBigAvailable(area, save.caught) && rng() < BIG_CHANCE) return bigFishOf(area);

  const pool = FISH.filter((f) => f.area === area && !f.big && !f.legend);
  const total = pool.reduce((sum, f) => sum + (f.weights[spot] ?? 0), 0);
  if (total <= 0) return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))]!;
  let r = rng() * total;
  for (const f of pool) {
    r -= f.weights[spot] ?? 0;
    if (r < 0) return f;
  }
  return pool[pool.length - 1]!;
}
