import type { AreaId, Fish } from '../core/types';
import { AREAS } from '../data/areas';
import { fishById } from '../data/fish';
import type { SaveData } from '../save/save';

export type TalkResult = { kind: 'ask'; fish: Fish } | { kind: 'thanks'; area: AreaId; firstTime: boolean };

/**
 * 頼む人に話しかける。頼まれた魚を図鑑に載せていれば達成（魚は持ち歩かない）。
 * 元のセーブは書き換えず、新しいセーブを返す
 */
export function talkTo(area: AreaId, save: SaveData): { result: TalkResult; save: SaveData } {
  const want = fishById(AREAS[area].requester.wantFishId);
  if (!want) throw new Error(`頼む魚 ${AREAS[area].requester.wantFishId} が魚の表に無い`);
  if (save.requestsDone.includes(area)) {
    return { result: { kind: 'thanks', area, firstTime: false }, save };
  }
  if ((save.caught[want.id] ?? 0) <= 0) {
    return { result: { kind: 'ask', fish: want }, save };
  }
  return {
    result: { kind: 'thanks', area, firstTime: true },
    save: { ...save, requestsDone: [...save.requestsDone, area] },
  };
}

/** ヒント（大物の位置の印）を出すか */
export function hintVisible(area: AreaId, save: SaveData): boolean {
  return save.requestsDone.includes(area);
}
