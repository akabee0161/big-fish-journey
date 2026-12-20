import { describe, expect, test, vi } from 'vitest';
import { BOY_BUTTON, createChooseScene } from './choose';
import { MIN_SHOW_TIME } from './dismiss';
import { emptySave } from '../save/save';
import type { GameContext } from './context';

function setup() {
  const go = vi.fn();
  const persist = vi.fn();
  const ctx = { save: emptySave(), go, persist } as unknown as GameContext;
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
  test('少し待てば押して選べる', () => {
    const { scene, go, persist } = setup();
    scene.update(MIN_SHOW_TIME + 0.01);
    scene.onPointer(tap);
    expect(persist).toHaveBeenCalledWith(expect.objectContaining({ look: 'boy' }));
    expect(go).toHaveBeenCalledWith('walk');
  });
});
