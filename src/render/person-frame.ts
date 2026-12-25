// 頼む人のコマの選び方と、主人公・頼む人・立っている物（木・家など）の描く順（絵の読み込みは people-sprites.ts、描くのは placeholder.ts の drawPerson）
import type { AreaId } from '../core/types';
import { AREAS } from '../data/areas';
import { STAND_FRAME_MS } from './player-frame';
import type { Stand } from './stand-art';

/** 木づちを上げた・下ろした 1 コマの長さ（ミリ秒） */
const HAMMER_FRAME_MS = 220;

/** どのコマを描くか（timeMs は止まる絵の時計）。止まっている 2 コマか、hammering なら木づちをふるう 2 コマ（大工だけ） */
export function personFrame(timeMs: number, hammering = false): 0 | 1 | 2 | 3 {
  if (hammering) return Math.floor(timeMs / HAMMER_FRAME_MS) % 2 === 0 ? 2 : 3;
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
