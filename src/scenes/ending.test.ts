import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { AREA_ORDER } from '../data/areas';
import { LEGEND } from '../data/fish';
import { homeSteps, releaseSteps } from '../game/journey';
import { bigFishOf } from '../game/progress';
import { emptySave } from '../save/save';
import type { GameContext } from './context';
import { MIN_SHOW_TIME } from './dismiss';
import { createEndingScene } from './ending';

/** 何もしない描画先。文字だけ said に集める */
function fakeCanvas(said: string[] = []): CanvasRenderingContext2D {
  const target: Record<string, unknown> = { fillText: (t: string) => { said.push(t); } };
  return new Proxy(target, { get: (o, k) => o[k as string] ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
}

beforeEach(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => fakeCanvas() }) });
  vi.stubGlobal('Path2D', class {});
});
afterEach(() => vi.unstubAllGlobals());

function play() {
  const go = vi.fn();
  const persist = vi.fn();
  const save = { ...emptySave(), caught: { [bigFishOf('deep').id]: 1, [LEGEND.id]: 1 }, shown: AREA_ORDER };
  const scene = createEndingScene({ save, persist, latestSave: () => save, go } as unknown as GameContext);
  return {
    go, persist,
    press: (times = 1) => { for (let i = 0; i < times; i++) scene.onPointer({ kind: 'down', x: 135, y: 400, id: 1 }); },
    wait: (seconds: number) => { for (let i = 0; i < Math.round(seconds / 0.05); i++) scene.update(0.05); },
    texts: () => {
      const said: string[] = [];
      scene.draw(fakeCanvas(), fakeCanvas(said), { scale: 1, offsetX: 0, offsetY: 0 });
      return said;
    },
  };
}
const [release, home] = [releaseSteps(), homeSteps()];

describe('結び', () => {
  test('海へ帰す 2 段 → 暗転 → おじいさんとの 4 段 → 最後のお祝い', () => {
    expect([release.length, home.length]).toEqual([2, 4]);
    const g = play();
    for (const step of release) {
      expect(g.texts()).toEqual(step.lines);
      g.wait(MIN_SHOW_TIME + 0.05);
      g.press();
    }
    expect(g.texts()).toEqual([]);
    g.wait(1.05 + MIN_SHOW_TIME);
    for (const step of home) {
      expect(g.go).not.toHaveBeenCalled();
      expect(g.texts()).toEqual(step.lines);
      g.press();
    }
    expect(g.go.mock.calls).toEqual([['clear', 'legend']]);
    expect(g.persist).not.toHaveBeenCalled(); // 見終えたことは、お祝いを閉じたときに残す
  });

  test('連打しても、海へ帰す 2 段と、おじいさんの 1 段目は、読む前に進まない。暗転の 1 秒も進まない', () => {
    const g = play();
    g.press(5);
    expect(g.texts()).toEqual(release[0]!.lines);
    g.wait(MIN_SHOW_TIME + 0.05);
    g.press(5);
    expect(g.texts()).toEqual(release[1]!.lines);
    g.wait(MIN_SHOW_TIME + 0.05);
    g.press(5);
    g.wait(0.9);
    g.press(5);
    expect(g.texts()).toEqual([]);
    g.wait(0.15);
    g.press(5);
    expect(g.texts()).toEqual(home[0]!.lines);
  });

  test('終わった後の連打で、お祝いを 2 度始めない', () => {
    const g = play();
    for (let i = 0; i < 2; i++) { g.wait(MIN_SHOW_TIME + 0.05); g.press(); }
    g.wait(1.05 + MIN_SHOW_TIME);
    g.press(9);
    expect(g.go).toHaveBeenCalledTimes(1);
  });
});
