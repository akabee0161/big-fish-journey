import { describe, expect, test, vi } from 'vitest';
import { CONFIRM_CANCEL, CONFIRM_OK, MAIN_BUTTON, RESTART_BUTTON, afterStart, createTitleScene, hasProgress } from './title';
import { AREA_ORDER } from '../data/areas';
import { bigFishOf } from '../game/progress';
import { emptySave, type SaveData } from '../save/save';
import type { GameContext } from './context';

describe('hasProgress（つづきから を出すか）', () => {
  test('釣った魚が無ければ false、1 種類でもあれば true', () => {
    expect(hasProgress({})).toBe(false);
    expect(hasProgress({ funa: 1 })).toBe(true);
  });
});

describe('afterStart（はじめる・つづきから の後の行き先）', () => {
  const start = (part: Partial<SaveData>) => afterStart({ ...emptySave(), ...part });
  test('look が null なら選ぶ画面', () => {
    expect(start({})).toEqual({ to: 'choose' });
  });
  test('look があれば歩く画面（魚を釣っていなくても）', () => {
    expect(start({ look: 'boy' })).toEqual({ to: 'walk' });
    expect(start({ look: 'girl' })).toEqual({ to: 'walk' });
  });
  test('look が null でも、魚を釣っている古いセーブは歩く画面（つづきから で選ばせない）', () => {
    expect(start({ caught: { funa: 1 } })).toEqual({ to: 'walk' });
  });
  test('ジンベエザメを釣って、結びを見終えていなければ、結びから', () => {
    expect(start({ look: 'girl', caught: { jinbeizame: 1 } })).toEqual({ to: 'ending' });
    expect(start({ look: 'girl', caught: { jinbeizame: 1 }, legendSeen: true })).toEqual({ to: 'walk' });
  });
  test('10 か所のお祝いも見ていなければ、結びより先にお祝い（話が逆もどりしない）', () => {
    const caught = Object.fromEntries([...AREA_ORDER.map((a) => bigFishOf(a).id), 'jinbeizame'].map((id) => [id, 1]));
    expect(start({ look: 'girl', caught, clearSeen: true })).toEqual({ to: 'clear', arg: 'all' });
  });
});

test('消す前の確認は、やめる の方が大きく、2 つは重ならない', () => {
  expect(CONFIRM_CANCEL.w * CONFIRM_CANCEL.h).toBeGreaterThan(CONFIRM_OK.w * CONFIRM_OK.h);
  expect(CONFIRM_CANCEL.x + CONFIRM_CANCEL.w).toBeLessThan(CONFIRM_OK.x);
});

test('確認の「やめる」を連打しても、ゲームは始まらない。0.4 秒後は押せる', () => {
  const go = vi.fn();
  const save = { ...emptySave(), caught: { funa: 1 } };
  const scene = createTitleScene({ save, latestSave: () => save, go } as unknown as GameContext);
  const tap = (x: number, y: number) => scene.onPointer({ kind: 'down', x, y, id: 1 });
  tap(RESTART_BUTTON.x + 5, RESTART_BUTTON.y + 5);
  const low = [CONFIRM_CANCEL.x + 40, MAIN_BUTTON.y + 5] as const; // やめる の下の方は、つづきから と重なる
  tap(...low);
  tap(...low);
  expect(go).not.toHaveBeenCalled();
  scene.update(0.4);
  tap(...low);
  expect(go).toHaveBeenCalledWith('walk');
});

test('タイトルを開いた後に別のタブで結びを見終えたら、つづきから は結びをくり返さず歩く画面へ', () => {
  const go = vi.fn();
  const save: SaveData = { ...emptySave(), look: 'girl', caught: { jinbeizame: 1 } };
  const latest: SaveData = { ...save, legendSeen: true };
  const ctx = { save, latestSave: () => latest, go } as unknown as GameContext;
  createTitleScene(ctx).onPointer({ kind: 'down', x: MAIN_BUTTON.x + 5, y: MAIN_BUTTON.y + 5, id: 1 });
  expect(go.mock.calls).toEqual([['walk']]);
  expect(ctx.save).toEqual(latest);
});
