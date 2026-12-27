import { describe, expect, test, vi } from 'vitest';
import { BOY_BUTTON, GIRL_BUTTON, createChooseScene, handX } from './choose';
import { MIN_SHOW_TIME } from './dismiss';
import { emptySave, type SaveData } from '../save/save';
import type { GameContext } from './context';

function setup(stored: SaveData = emptySave()) {
  const go = vi.fn();
  const persist = vi.fn();
  const ctx = { save: emptySave(), go, persist, latestSave: () => stored } as unknown as GameContext;
  return { scene: createChooseScene(ctx), go, persist };
}
const tap = { kind: 'down' as const, x: BOY_BUTTON.x + 10, y: BOY_BUTTON.y + 10, id: 1 };

describe('選ぶ画面', () => {
  test('出た直後の押しは無視する（はじめる・けすの連打で勝手に選ばない）', () => {
    const { scene, go, persist } = setup();
    scene.onPointer(tap);
    expect(go).not.toHaveBeenCalled();
    expect(persist).not.toHaveBeenCalled();
  });
  test('別のタブで進んだ釣果を、選ぶ操作で消さない（保存済みの最新のセーブに look だけ足す）', () => {
    const { scene, persist } = setup({ ...emptySave(), caught: { funa: 3 } });
    scene.update(MIN_SHOW_TIME + 0.01);
    scene.onPointer(tap);
    expect(persist).toHaveBeenCalledWith(expect.objectContaining({ look: 'boy', caught: { funa: 3 } }));
  });
  test('少し待てば押して選べる', () => {
    const { scene, go, persist } = setup();
    scene.update(MIN_SHOW_TIME + 0.01);
    scene.onPointer(tap);
    expect(persist).toHaveBeenCalledWith(expect.objectContaining({ look: 'boy' }));
    expect(go).toHaveBeenCalledWith('walk');
  });
});

test('指の絵は、2 人の枠の下を行き来する', () => {
  const inside = (r: typeof BOY_BUTTON, x: number) => x > r.x && x < r.x + r.w;
  expect(inside(BOY_BUTTON, handX(0.3))).toBe(true);
  expect(inside(GIRL_BUTTON, handX(1.5))).toBe(true);
  expect(handX(2.4)).toBeCloseTo(handX(0));
});
