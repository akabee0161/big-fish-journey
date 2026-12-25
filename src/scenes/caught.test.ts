import { expect, test, vi } from 'vitest';
import { AREA_ORDER } from '../data/areas';
import { bigFishOf } from '../game/progress';
import { emptySave, type SaveData } from '../save/save';
import { createCaughtScene } from './caught';
import type { GameContext } from './context';
import { MIN_SHOW_TIME } from './dismiss';

/** 「釣れた」画面を押して進む。save はこのタブの記録、stored は別のタブが書いた後の保存 */
function dismiss(save: SaveData, stored: SaveData) {
  const go = vi.fn();
  const ctx = { save, persist: vi.fn(), latestSave: () => stored, go } as unknown as GameContext;
  const scene = createCaughtScene(ctx, bigFishOf('deep'), true);
  scene.update(MIN_SHOW_TIME + 0.01);
  scene.onPointer({ kind: 'down', x: 135, y: 240, id: 1 });
  return go.mock.calls;
}

const all = {
  ...emptySave(), clearSeen: true,
  caught: Object.fromEntries(AREA_ORDER.map((a) => [bigFishOf(a).id, 1])),
};

test('10 匹そろっていて、まだ見ていなければ 10 か所のお祝いへ', () => {
  expect(dismiss(all, all)).toEqual([['clear', 'all']]);
});

test('別のタブでお祝いを見ていれば、もう出さずに歩く画面へ', () => {
  expect(dismiss(all, { ...all, allClearSeen: true })).toEqual([['walk']]);
});
