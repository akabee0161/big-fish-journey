// 橋を直した大工が、次の橋へ歩く規則（純粋な関数）。描画と、歩かせる・止めるの判断は scenes/walk.ts。
import type { AreaId, Vec2 } from '../core/types';
import { isWalkable, type WorldMap } from '../world/map';
import { findPath } from '../world/path';
import { CARPENTER_SPOTS, carpenterBridge } from './journey';

/** 大工。bridge は今いる、または向かっている橋。path が空なら、その橋に着いている */
export type Mender = { bridge: AreaId; pos: Vec2; path: Vec2[]; dir: 'down' | 'up' | 'left' | 'right' };

/** 大工のいるはずの橋。橋が全部直ったら、最後に直した みなと に残る */
export function menderBridge(shown: readonly AreaId[]): AreaId {
  return carpenterBridge(shown) ?? 'port';
}

function arrivedAt(bridge: AreaId): Mender {
  return { bridge, pos: CARPENTER_SPOTS[bridge]!, path: [], dir: 'down' };
}

/** 歩く画面を開いたときの大工。もう着いている */
export function startMender(shown: readonly AreaId[]): Mender {
  return arrivedAt(menderBridge(shown));
}

/** いまの位置にいちばん近い、歩けるマス。まわりに無ければ null */
function nearestCell(map: WorldMap, pos: Vec2, shown: readonly AreaId[]): Vec2 | null {
  const cx = Math.round(pos.x);
  const cy = Math.round(pos.y);
  const cells = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: cx + dx!, y: cy + dy! }));
  const far = (c: Vec2) => Math.hypot(c.x - pos.x, c.y - pos.y);
  return cells.filter((c) => isWalkable(map, c.x, c.y, shown)).sort((a, b) => far(a) - far(b))[0] ?? null;
}

/** 向かう橋が変わっていれば、そこへの道を付ける。道が無ければ、着いたことにする */
export function sendMender(m: Mender, map: WorldMap, shown: readonly AreaId[]): Mender {
  const bridge = menderBridge(shown);
  if (bridge === m.bridge) return m;
  const from = nearestCell(map, m.pos, shown);
  const found = from && findPath(map, from, CARPENTER_SPOTS[bridge]!, shown);
  if (!from || !found) return arrivedAt(bridge);
  const path = from.x === m.pos.x && from.y === m.pos.y ? found : [from, ...found]; // マスの途中にいたら、まずマスのまん中へ
  return path.length > 0 ? { ...m, bridge, path } : arrivedAt(bridge);
}

/** dist マス進める。大工も向かう橋も画面の外なら、待たせずに着いたことにする */
export function stepMender(m: Mender, dist: number, onScreen: (cell: Vec2) => boolean): Mender {
  if (m.path.length === 0) return m;
  let { pos, dir } = m;
  let left = dist;
  let done = 0;
  while (left > 0 && done < m.path.length) {
    const next = m.path[done]!;
    const dx = next.x - pos.x;
    const dy = next.y - pos.y;
    const d = Math.hypot(dx, dy);
    if (dx !== 0) dir = dx > 0 ? 'right' : 'left';
    else if (dy !== 0) dir = dy > 0 ? 'down' : 'up';
    if (d <= left) {
      pos = next;
      left -= d;
      done += 1;
    } else {
      pos = { x: pos.x + (dx / d) * left, y: pos.y + (dy / d) * left };
      left = 0;
    }
  }
  const path = m.path.slice(done);
  if (path.length === 0 || (!onScreen(pos) && !onScreen(CARPENTER_SPOTS[m.bridge]!))) return arrivedAt(m.bridge);
  return { bridge: m.bridge, pos, path, dir };
}
