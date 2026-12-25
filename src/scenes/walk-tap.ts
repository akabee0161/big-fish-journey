// 歩く画面で、押した所が何を意味するか（純粋な関数）。動かすのは walk.ts。
import type { AreaId, Vec2 } from '../core/types';
import { AREA_ORDER, AREAS } from '../data/areas';
import { TILE } from '../render/viewport';
import type { CastPlan } from '../world/cast';
import type { WorldMap } from '../world/map';
import { sailStopAt, type SailStop } from '../world/sail';

/** 人の絵を押せる範囲。足もと（マスの下端の中央）からの長さ（ドット）。markedUp は、頭の上に「!」がある間の上 */
const PERSON = { side: 14, up: 34, markedUp: 50, down: 8 };

/** tap（地図の画素）が、マス cell に立つ人の絵か、頭の上の「!」に当たるか */
export function hitsPerson(tap: Vec2, cell: Vec2, marked: boolean): boolean {
  const dx = tap.x - (cell.x + 0.5) * TILE;
  const dy = tap.y - (cell.y + 1) * TILE;
  return Math.abs(dx) <= PERSON.side && dy >= -(marked ? PERSON.markedUp : PERSON.up) && dy < PERSON.down;
}

/** 人も船も無いときの、押した所 */
export type CellTarget = { kind: 'water'; cell: Vec2 } | { kind: 'ground'; cell: Vec2 };
export type TapTarget =
  | { kind: 'board'; stop: SailStop; ship: Vec2 }
  | { kind: 'carpenter' }
  | { kind: 'talk'; area: AreaId }
  | CellTarget
  | null;

/** 押したマスが、水か、それ以外か。地図の外は null */
export function cellTarget(map: WorldMap, tap: Vec2): CellTarget | null {
  const cell = { x: Math.floor(tap.x / TILE), y: Math.floor(tap.y / TILE) };
  const tile = map.tile(cell.x, cell.y);
  return tile && { kind: tile.kind === 'water' ? 'water' : 'ground', cell };
}

/**
 * tap（地図の画素）が指すもの。船・大工・頼む人・水・地面の順に見る。地図の外は null。
 * carpenter は大工の立つマス（歩いている間は null）、open は開いている場所、marked は「!」のあるマス
 */
export function tapTarget(
  map: WorldMap, tap: Vec2, people: { carpenter: Vec2 | null; open: readonly AreaId[]; marked: Vec2 | null },
): TapTarget {
  const target = cellTarget(map, tap);
  if (!target) return null;
  const { cell } = target;
  const stop = sailStopAt(map, cell.x, cell.y);
  if (stop) return { kind: 'board', stop, ship: cell };
  const { carpenter, open, marked } = people;
  const hits = (at: Vec2) => hitsPerson(tap, at, marked !== null && marked.x === at.x && marked.y === at.y);
  if (carpenter && hits(carpenter)) return { kind: 'carpenter' };
  const area = AREA_ORDER.find((id) => open.includes(id) && hits(AREAS[id].requester));
  return area ? { kind: 'talk', area } : target;
}

/** 届かない水に「×」を出す長さ（秒） */
export const MISS_TIME = 0.8;

/** 押した水に「×」を出すか。plan は findCastSpot の答え */
export function missMark(plan: CastPlan | null): boolean {
  return plan?.kind !== 'cast';
}
