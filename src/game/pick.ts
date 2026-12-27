import type { Rng } from '../core/rng';
import type { AreaId, Fish, SpotKind, Vec2 } from '../core/types';
import { AREAS } from '../data/areas';
import { FISH } from '../data/fish';
import { bigFishOf, isBigAvailable } from './progress';

/** 大物が出るようになった後、大物の位置に投げたときに大物が釣れる確率 */
export const BIG_CHANCE = 0.6;
/** 大物の位置（bigSpot）から何マス以内（斜めも）なら大物が食いつくか。2 なら 5×5 マス */
export const BIG_RANGE = 2;

/**
 * 釣れる魚を決める。
 * 大物が出るようになっていて、target が bigSpot から BIG_RANGE マス以内なら、BIG_CHANCE で大物。
 * そうでなければ、その場所の大物以外の魚から、spot の重みで抽選する
 */
export function pickFish(
  area: AreaId, spot: SpotKind, target: Vec2, caught: Record<string, number>, rng: Rng,
): Fish {
  const big = AREAS[area].bigSpot;
  const nearBig = Math.max(Math.abs(target.x - big.x), Math.abs(target.y - big.y)) <= BIG_RANGE;
  if (nearBig && isBigAvailable(area, caught) && rng() < BIG_CHANCE) return bigFishOf(area);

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
