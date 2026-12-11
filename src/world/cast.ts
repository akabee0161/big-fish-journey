import type { Vec2 } from '../core/types';
import { reachable, nearestWalkable } from './path';
import type { WorldMap } from './map';

/** 立つマスの中心から、投げられる距離（マス） */
export const CAST_RANGE = 5;

export type CastPlan = { kind: 'cast'; stand: Vec2; target: Vec2 } | { kind: 'walk'; to: Vec2 };

/**
 * 押した水のマス target へ、どう動くか。
 * 届くマスがあれば、歩く道のりがいちばん短いマスに立って投げる。
 * 届かなければ、いちばん近い歩けるマスまで歩くだけ。行ける所が今の場所しかなければ null
 */
export function findCastSpot(
  map: WorldMap, from: Vec2, target: Vec2, caught: Record<string, number>,
): CastPlan | null {
  if (map.tile(target.x, target.y)?.kind !== 'water') return null;
  const dist = reachable(map, from, caught);
  if (dist.size === 0) return null;

  let stand: Vec2 | null = null;
  let bestSteps = Infinity;
  let bestD = Infinity;
  for (const [k, steps] of dist) {
    const x = k % map.width;
    const y = Math.floor(k / map.width);
    const d = Math.hypot(x - target.x, y - target.y);
    if (d > CAST_RANGE) continue;
    if (steps < bestSteps || (steps === bestSteps && d < bestD)) {
      stand = { x, y };
      bestSteps = steps;
      bestD = d;
    }
  }
  if (stand) return { kind: 'cast', stand, target: { x: target.x, y: target.y } };

  if (dist.size === 1) return null;
  const to = nearestWalkable(map, from, target, caught);
  return to ? { kind: 'walk', to } : null;
}
