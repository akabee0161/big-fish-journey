// 頼む人のコマの選び方と、主人公・頼む人・大工・立っている物（木・家など）の描く順（絵の読み込みは people-sprites.ts、描くのは placeholder.ts の drawPerson）
import type { AreaId, Vec2 } from '../core/types';
import { AREAS } from '../data/areas';
import type { Dir } from './placeholder';
import { STAND_FRAME_MS, WALK_FRAME_MS } from './player-frame';
import type { Stand } from './stand-art';

/** 木づちを上げた・下ろした 1 コマの長さ（ミリ秒） */
const HAMMER_FRAME_MS = 220;

/** 人の動き。木づちをふるう（hammer）と歩く（walk）のは大工だけ */
export type PersonAct = { kind: 'stand' } | { kind: 'hammer' } | { kind: 'walk'; dir: Dir };

/** 歩くコマの行（大工のシートの 2〜5 行目） */
const WALK_ROW: Record<Dir, number> = { down: 1, up: 2, left: 3, right: 4 };

/** シートの行と列（timeMs は動きの時計） */
export function personFrame(timeMs: number, act: PersonAct = { kind: 'stand' }): { row: number; col: number } {
  switch (act.kind) {
    case 'stand':
      return { row: 0, col: Math.floor(timeMs / STAND_FRAME_MS) % 2 };
    case 'hammer':
      return { row: 0, col: 2 + (Math.floor(timeMs / HAMMER_FRAME_MS) % 2) };
    case 'walk':
      return { row: WALK_ROW[act.dir], col: Math.floor(timeMs / WALK_FRAME_MS) % 4 };
  }
}

export type Standing = { kind: 'player' } | { kind: 'person'; area: AreaId } | { kind: 'carpenter' } | { kind: 'stand'; stand: Stand };

/** 奥から順。足もとの y（マスの単位、小数可）が小さい順で、同じなら 物・頼む人・大工・主人公の順。carpenter は大工のいるマス */
export function standingOrder(playerY: number, openAreas: AreaId[], stands: Stand[] = [], carpenter: Vec2 | null = null): Standing[] {
  const things = stands.map((stand) => ({ y: stand.foot, who: { kind: 'stand', stand } as Standing }));
  const people = openAreas.map((area) => ({ y: AREAS[area].requester.y, who: { kind: 'person', area } as Standing }));
  const mender = carpenter ? [{ y: carpenter.y, who: { kind: 'carpenter' } as Standing }] : [];
  return [...things, ...people, ...mender, { y: playerY, who: { kind: 'player' } as Standing }]
    .sort((a, b) => a.y - b.y) // 同じ y は並べた順のまま
    .map((s) => s.who);
}
