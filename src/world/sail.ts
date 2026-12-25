// 船の停まる所と、船での行き来の規則（純粋な関数）。離れた区画どうしは、歩かず船だけがつなぐ。
import type { AreaId, Vec2 } from '../core/types';
import { isAreaOpen } from '../game/progress';
import { boatRect, isShipRect } from '../render/field';
import { START_POS, type WorldMap } from './map';
import { reachable } from './path';

type Caught = Record<string, number>;

/** dock は、船にさわるとき・船で着いたときに立つマス */
export type SailStop = { area: AreaId; dock: Vec2 };

/** 船の停まる所。行き先の画面には、この順に並ぶ */
export const SAIL_STOPS: SailStop[] = [
  { area: 'port', dock: { x: 69, y: 121 } },
  { area: 'offshore', dock: { x: 12, y: 152 } },
  { area: 'coral', dock: { x: 42, y: 162 } },
  { area: 'deep', dock: { x: 72, y: 152 } },
];

/** 大きな船の絵が、船べりのいちばん上の行（0）とその上の行に占める列（左端の船べりからの番号）。船首は地図の B より上へはみ出す */
const BOW: Record<number, [from: number, to: number]> = { 0: [0, 5], [-1]: [0, 5], [-2]: [1, 4], [-3]: [2, 3] };

/** 水のマスのうち、大きな船の船首の絵が重なるマスなら、その船の B のマス */
function shipUnderBow(map: WorldMap, x: number, y: number): Vec2 | null {
  for (let dy = 0; dy <= 3; dy++) {
    for (const dx of [0, -1, 1]) {
      if (map.glyph(x + dx, y + dy) !== 'B') continue;
      const r = boatRect(map, x + dx, y + dy);
      const cols = BOW[y - r.y];
      if (isShipRect(r) && cols && x - r.x >= cols[0] && x - r.x <= cols[1]) return { x: x + dx, y: y + dy };
    }
  }
  return null;
}

/** 押したマスが船（地図の B か、大きな船の船首の絵）なら、その場所の停まる所。船でなければ null */
export function sailStopAt(map: WorldMap, x: number, y: number, stops: SailStop[] = SAIL_STOPS): SailStop | null {
  const boat = map.glyph(x, y) === 'B' ? { x, y } : shipUnderBow(map, x, y);
  if (!boat) return null;
  const area = map.tile(boat.x, boat.y)?.area;
  return stops.find((s) => s.area === area) ?? null;
}

/** from から選べる行き先（from を除く）。open は開いているか */
export function destinations(
  from: AreaId, caught: Caught, stops: SailStop[] = SAIL_STOPS,
): { area: AreaId; open: boolean }[] {
  return stops.filter((s) => s.area !== from).map((s) => ({ area: s.area, open: isAreaOpen(s.area, caught) }));
}

/**
 * 開始位置から、歩きと船で行けるマス（キーは y * map.width + x）。
 * 歩いて着ける停まる所があれば、そこから船で、開いている停まる所の先へも行ける
 */
export function reachableBySea(map: WorldMap, caught: Caught, stops: SailStop[] = SAIL_STOPS): Set<number> {
  const cells = new Set(reachable(map, START_POS, caught).keys());
  if (!stops.some((s) => cells.has(s.dock.y * map.width + s.dock.x))) return cells;
  for (const s of stops) {
    if (!isAreaOpen(s.area, caught) || cells.has(s.dock.y * map.width + s.dock.x)) continue;
    for (const k of reachable(map, s.dock, caught).keys()) cells.add(k);
  }
  return cells;
}
