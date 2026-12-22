// 頼む人のコマの選び方と、主人公との描く順（絵の読み込みは people-sprites.ts、描くのは placeholder.ts の drawPerson）
import type { AreaId } from '../core/types';
import { AREAS } from '../data/areas';
import { STAND_FRAME_MS } from './player-frame';

/** 止まっている 2 コマのどちらを描くか（timeMs は止まる絵の時計） */
export function personFrame(timeMs: number): 0 | 1 {
  return Math.floor(timeMs / STAND_FRAME_MS) % 2 === 0 ? 0 : 1;
}

export type Standing = { kind: 'player' } | { kind: 'person'; area: AreaId };

/** 奥から順。足もとの y（マスの単位、小数可）が小さい順で、同じなら主人公が最後 */
export function standingOrder(playerY: number, openAreas: AreaId[]): Standing[] {
  const people = openAreas.map((area) => ({ y: AREAS[area].requester.y, who: { kind: 'person', area } as Standing }));
  return [...people, { y: playerY, who: { kind: 'player' } as Standing }]
    .sort((a, b) => a.y - b.y) // 同じ y は並べた順のまま（主人公が最後）
    .map((s) => s.who);
}
