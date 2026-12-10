import type { Vec2 } from '../core/types';
import { isWalkable } from './map';
import type { WorldMap } from './map';

type Caught = Record<string, number>;
const DIRS = [
  { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
];

/** from から歩いて行けるマスと、そこまでの歩数。from が歩けなければ空 */
export function reachable(map: WorldMap, from: Vec2, caught: Caught): Map<number, number> {
  const dist = new Map<number, number>();
  if (!isWalkable(map, from.x, from.y, caught)) return dist;
  const key = (x: number, y: number) => y * map.width + x;
  const queue: Vec2[] = [from];
  dist.set(key(from.x, from.y), 0);
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]!;
    const d = dist.get(key(c.x, c.y))!;
    for (const dir of DIRS) {
      const nx = c.x + dir.x;
      const ny = c.y + dir.y;
      if (!isWalkable(map, nx, ny, caught) || dist.has(key(nx, ny))) continue;
      dist.set(key(nx, ny), d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

/** 4 方向の A*。出発点を含まず到着点を含む道を返す。到着点が歩けない・行けないなら null */
export function findPath(map: WorldMap, from: Vec2, to: Vec2, caught: Caught): Vec2[] | null {
  if (!isWalkable(map, from.x, from.y, caught) || !isWalkable(map, to.x, to.y, caught)) return null;
  if (from.x === to.x && from.y === to.y) return [];
  const key = (x: number, y: number) => y * map.width + x;
  const h = (x: number, y: number) => Math.abs(x - to.x) + Math.abs(y - to.y);
  const g = new Map<number, number>([[key(from.x, from.y), 0]]);
  const prev = new Map<number, number>();
  const open: { x: number; y: number; f: number }[] = [{ x: from.x, y: from.y, f: h(from.x, from.y) }];
  const closed = new Set<number>();
  while (open.length > 0) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i]!.f < open[best]!.f) best = i;
    const cur = open.splice(best, 1)[0]!;
    const ck = key(cur.x, cur.y);
    if (closed.has(ck)) continue;
    closed.add(ck);
    if (cur.x === to.x && cur.y === to.y) {
      const path: Vec2[] = [];
      let k = ck;
      while (k !== key(from.x, from.y)) {
        path.push({ x: k % map.width, y: Math.floor(k / map.width) });
        k = prev.get(k)!;
      }
      return path.reverse();
    }
    const cg = g.get(ck)!;
    for (const dir of DIRS) {
      const nx = cur.x + dir.x;
      const ny = cur.y + dir.y;
      if (!isWalkable(map, nx, ny, caught)) continue;
      const nk = key(nx, ny);
      if (closed.has(nk)) continue;
      const ng = cg + 1;
      if (ng < (g.get(nk) ?? Infinity)) {
        g.set(nk, ng);
        prev.set(nk, ck);
        open.push({ x: nx, y: ny, f: ng + h(nx, ny) });
      }
    }
  }
  return null;
}

/** from から歩いて行けるマスのうち、target にいちばん近いもの（同じなら歩数が少ない方）。from が歩けなければ null */
export function nearestWalkable(map: WorldMap, from: Vec2, target: Vec2, caught: Caught): Vec2 | null {
  const dist = reachable(map, from, caught);
  if (dist.size === 0) return null;
  let best: Vec2 | null = null;
  let bestD = Infinity;
  let bestSteps = Infinity;
  for (const [k, steps] of dist) {
    const x = k % map.width;
    const y = Math.floor(k / map.width);
    const d = (x - target.x) ** 2 + (y - target.y) ** 2;
    if (d < bestD || (d === bestD && steps < bestSteps)) {
      best = { x, y };
      bestD = d;
      bestSteps = steps;
    }
  }
  return best;
}
