// 頼む人のコマの選び方と、主人公・頼む人・立っている物（木・家など）の描く順（絵の読み込みは people-sprites.ts、描くのは placeholder.ts の drawPerson）
import type { AreaId } from '../core/types';
import { AREAS } from '../data/areas';
import { STAND_FRAME_MS } from './player-frame';
import type { Stand } from './stand-art';

/** 止まっている 2 コマのどちらを描くか（timeMs は止まる絵の時計） */
export function personFrame(timeMs: number): 0 | 1 {
  return Math.floor(timeMs / STAND_FRAME_MS) % 2 === 0 ? 0 : 1;
}

export type Standing = { kind: 'player' } | { kind: 'person'; area: AreaId } | { kind: 'stand'; stand: Stand };

/** 奥から順。足もとの y（マスの単位、小数可）が小さい順で、同じなら 物・頼む人・主人公の順 */
export function standingOrder(playerY: number, openAreas: AreaId[], stands: Stand[] = []): Standing[] {
  const things = stands.map((stand) => ({ y: stand.foot, who: { kind: 'stand', stand } as Standing }));
  const people = openAreas.map((area) => ({ y: AREAS[area].requester.y, who: { kind: 'person', area } as Standing }));
  return [...things, ...people, { y: playerY, who: { kind: 'player' } as Standing }]
    .sort((a, b) => a.y - b.y) // 同じ y は並べた順のまま
    .map((s) => s.who);
}
