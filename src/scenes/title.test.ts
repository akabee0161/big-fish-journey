import { describe, expect, test, vi } from 'vitest';
import { CONFIRM_CANCEL, CONFIRM_OK, MAIN_BUTTON, RESTART_BUTTON, afterStart, createTitleScene, hasProgress } from './title';
import { emptySave } from '../save/save';
import type { GameContext } from './context';

describe('hasProgress（つづきから を出すか）', () => {
  test('釣った魚が無ければ false、1 種類でもあれば true', () => {
    expect(hasProgress({})).toBe(false);
    expect(hasProgress({ funa: 1 })).toBe(true);
  });
});

describe('afterStart（はじめる・つづきから の後の行き先）', () => {
  test('look が null なら選ぶ画面', () => {
    expect(afterStart({ look: null, caught: {}, legendSeen: false })).toBe('choose');
  });
  test('look があれば歩く画面（魚を釣っていなくても）', () => {
    expect(afterStart({ look: 'boy', caught: {}, legendSeen: false })).toBe('walk');
    expect(afterStart({ look: 'girl', caught: {}, legendSeen: false })).toBe('walk');
  });
  test('look が null でも、魚を釣っている古いセーブは歩く画面（つづきから で選ばせない）', () => {
    expect(afterStart({ look: null, caught: { funa: 1 }, legendSeen: false })).toBe('walk');
  });
  test('ジンベエザメを釣って、結びを見終えていなければ、結びの続きから', () => {
    expect(afterStart({ look: 'girl', caught: { jinbeizame: 1 }, legendSeen: false })).toBe('ending');
    expect(afterStart({ look: 'girl', caught: { jinbeizame: 1 }, legendSeen: true })).toBe('walk');
  });
});

test('消す前の確認は、やめる の方が大きく、2 つは重ならない', () => {
  expect(CONFIRM_CANCEL.w * CONFIRM_CANCEL.h).toBeGreaterThan(CONFIRM_OK.w * CONFIRM_OK.h);
  expect(CONFIRM_CANCEL.x + CONFIRM_CANCEL.w).toBeLessThan(CONFIRM_OK.x);
});

test('確認の「やめる」を連打しても、ゲームは始まらない。0.4 秒後は押せる', () => {
  const go = vi.fn();
  const scene = createTitleScene({ save: { ...emptySave(), caught: { funa: 1 } }, go } as unknown as GameContext);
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
