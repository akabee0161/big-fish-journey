import type { AreaId, Vec2 } from '../core/types';
import { START_POS, type WorldMap } from '../world/map';
import { reachableBySea } from '../world/sail';

/** 待っている間に押した水が、いまのウキから 1 マス以内（斜めも）なら、同じ投げとみなす */
export function isSameCast(floatCell: Vec2, tap: Vec2): boolean {
  return Math.max(Math.abs(floatCell.x - tap.x), Math.abs(floatCell.y - tap.y)) <= 1;
}

/**
 * 保存された位置から始めてよいか。START_POS から歩きと船で行ける所だけ使う。
 * まだ開いていない場所の中（見せた記録が消えた保存など）に閉じ込められないため
 */
export function startCellFor(map: WorldMap, saved: Vec2 | null, shown: readonly AreaId[]): Vec2 {
  if (!saved || !Number.isInteger(saved.x) || !Number.isInteger(saved.y) || !map.tile(saved.x, saved.y)) {
    return START_POS;
  }
  return reachableBySea(map, shown).has(saved.y * map.width + saved.x) ? { x: saved.x, y: saved.y } : START_POS;
}

/** ウキが沈んでいる間は、図鑑へ移らない（投げた状態を失うため） */
export function canOpenZukan(casting: { sinkLeft: number | null } | null): boolean {
  return casting?.sinkLeft == null;
}
