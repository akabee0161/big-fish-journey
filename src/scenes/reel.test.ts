import { describe, expect, test } from 'vitest';
import { fishById } from '../data/fish';
import { startReel, stepReel } from '../game/reel';
import type { SaveData } from '../save/save';
import type { GameContext, SceneName } from './context';
import { createReelScene, lineColor } from './reel';
import { INTRO_TIME } from './reel-intro';

describe('lineColor（糸の色は文字ではなく色で張りを伝える）', () => {
  test('0.5 未満は白、0.8 未満は黄、それ以上は赤', () => {
    expect(lineColor(0)).toBe('#ffffff');
    expect(lineColor(0.49)).toBe('#ffffff');
    expect(lineColor(0.5)).toBe('#ffe14a');
    expect(lineColor(0.79)).toBe('#ffe14a');
    expect(lineColor(0.8)).toBe('#ff3b30');
    expect(lineColor(1.2)).toBe('#ff3b30');
  });
});

describe('始まりの動き', () => {
  const DT = 1 / 60;
  /** 切れたあと歩く画面へ戻るまで */
  const SNAP = 1;
  const fish = fishById('funa')!;
  const rng = () => 0.5;

  function setup() {
    const gone: SceneName[] = [];
    const ctx = {
      save: { caught: {} } as unknown as SaveData,
      persist: () => {},
      go: (to: SceneName) => { gone.push(to); },
      rng,
    } as unknown as GameContext;
    return { gone, scene: createReelScene(ctx, { fish, spot: 'shore' }) };
  }
  const press = { kind: 'down', x: 100, y: 300, id: 1 } as const;
  const release = { kind: 'up', x: 100, y: 300, id: 1 } as const;

  test('始まりの 1 秒は釣りが進まない', () => {
    let s = startReel(fish.fight, rng);
    let direct = 0;
    while (s.result === 'playing') {
      s = stepReel(s, true, DT, fish.fight, rng);
      direct += DT;
    }
    const { gone, scene } = setup();
    scene.onPointer(press);
    let elapsed = 0;
    while (gone.length === 0 && elapsed < 60) {
      scene.update(DT);
      elapsed += DT;
    }
    const expected = direct + INTRO_TIME + (s.result === 'snapped' ? SNAP : 0);
    expect(Math.abs(elapsed - expected)).toBeLessThanOrEqual(0.05);
  });

  test('始まりの間に押して離したら、着いても巻かない', () => {
    const { gone, scene } = setup();
    scene.onPointer(press);
    for (let t = 0; t < INTRO_TIME / 2; t += DT) scene.update(DT);
    scene.onPointer(release);
    for (let t = 0; t < 20; t += DT) scene.update(DT);
    expect(gone).toEqual([]);
  });
});
