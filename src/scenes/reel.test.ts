import { describe, expect, test, vi } from 'vitest';
import { fishById } from '../data/fish';
import { flickReel, foeOf, rollLuck, startReel, stepReel } from '../game/reel';
import type { FlickDir } from '../game/flick';
import type { SaveData } from '../save/save';
import type { GameContext, SceneName } from './context';
import { createReelScene, lineColor } from './reel';
import { INTRO_TIME } from './reel-intro';
import type { Scene } from './scene';

// 本物の規則を呼びつつ、画面がはじきを規則へ渡したかを見る
vi.mock('../game/reel', async (original) => {
  const actual = await original<typeof import('../game/reel')>();
  return { ...actual, flickReel: vi.fn(actual.flickReel) };
});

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

const DT = 1 / 60;
const fish = fishById('funa')!;
const rng = () => 0.5;

function setup(escapes = 0, stored: Record<string, number> = {}) {
  const gone: { to: SceneName; arg: unknown }[] = [];
  const persist = vi.fn<(save: SaveData) => void>();
  const ctx = {
    save: { caught: {} } as unknown as SaveData,
    persist,
    latestSave: () => ({ caught: stored }) as unknown as SaveData,
    go: (to: SceneName, arg?: unknown) => { gone.push({ to, arg }); },
    rng,
    escapes,
  } as unknown as GameContext;
  return { ctx, gone, persist, scene: createReelScene(ctx, { fish, spot: 'shore' }) };
}

const down = (scene: Scene, x = 100) => scene.onPointer({ kind: 'down', x, y: 300, id: 1 });
const move = (scene: Scene, x: number, y = 300) => scene.onPointer({ kind: 'move', x, y, id: 1 });
const up = (scene: Scene) => scene.onPointer({ kind: 'up', x: 100, y: 300, id: 1 });

function flick(scene: Scene, dir: FlickDir) {
  down(scene);
  move(scene, dir === 'left' ? 70 : 100, dir === 'up' ? 270 : dir === 'down' ? 330 : 300);
  up(scene);
}

function passIntro(scene: Scene) {
  for (let t = 0; t < INTRO_TIME - 1e-9; t += DT) scene.update(DT);
}

/** 画面と同じ規則を並べて進め、正しい向きへはじき続ける。場面が替わるまでのコマ数を返す */
function playPerfect({ scene, gone }: ReturnType<typeof setup>, escapes = 0): number {
  const foe = foeOf(fish, rollLuck(rng), escapes);
  let s = startReel(rng);
  let frames = 0;
  for (; gone.length === 0 && frames < 3600; frames++) {
    const dir = s.run ? s.run.need : 'left';
    flick(scene, dir);
    s = flickReel(s, dir, foe, rng).state;
    scene.update(DT);
    s = stepReel(s, DT, foe, rng);
  }
  return frames;
}

describe('始まりの動き', () => {
  test('始まりの 1 秒は、はじいても釣りが進まない', () => {
    const a = setup();
    vi.mocked(flickReel).mockClear();
    for (let i = 0; i < 40; i++) flick(a.scene, 'left');
    expect(flickReel).not.toHaveBeenCalled();
    passIntro(a.scene);
    for (let t = 0; t < 30; t += DT) a.scene.update(DT);
    expect(a.gone.map((g) => g.to)).not.toContain('caught');
  });

  test('始まりの間から押していた指は、離すまで数えない', () => {
    const a = setup();
    down(a.scene);
    passIntro(a.scene);
    vi.mocked(flickReel).mockClear();
    for (let i = 0; i < 40; i++) {
      move(a.scene, 60);
      move(a.scene, 100);
    }
    expect(flickReel).not.toHaveBeenCalled();
    up(a.scene);
    flick(a.scene, 'left');
    expect(flickReel).toHaveBeenCalledTimes(1);
  });
});

describe('引き合いの終わり', () => {
  test('正しくはじき続けると釣れた画面へ進む', () => {
    const a = setup();
    passIntro(a.scene);
    playPerfect(a);
    expect(a.gone).toEqual([{ to: 'caught', arg: { fish, firstTime: true } }]);
  });

  test('釣れたときは最新のセーブに足す', () => {
    const a = setup(0, { namazu: 2, funa: 1 });
    passIntro(a.scene);
    playPerfect(a);
    expect(a.persist).toHaveBeenCalledTimes(1);
    expect(a.persist.mock.calls[0]![0].caught).toEqual({ namazu: 2, funa: 2 });
    expect(a.gone[0]!.arg).toEqual({ fish, firstTime: false });
  });

  test('逃げられると escapes が 1 増え、1.5 秒で歩く画面へ', () => {
    const a = setup();
    passIntro(a.scene);
    let t = 0;
    for (; a.ctx.escapes === 0 && t < 60; t += DT) a.scene.update(DT);
    expect(a.ctx.escapes).toBe(1);
    let after = 0;
    for (; a.gone.length === 0 && after < 10; after += DT) a.scene.update(DT);
    expect(after).toBeGreaterThan(1.45);
    expect(after).toBeLessThan(1.55);
    expect(a.gone.map((g) => g.to)).toEqual(['walk']);
    expect(a.persist).not.toHaveBeenCalled();
    expect(a.ctx.escapes).toBe(1);
  });

  test('釣れると escapes が 0 に戻る', () => {
    const a = setup(3);
    passIntro(a.scene);
    playPerfect(a, 3);
    expect(a.gone[0]!.to).toBe('caught');
    expect(a.ctx.escapes).toBe(0);
  });

  test('長く止まってから戻っても一気に進まない', () => {
    const a = setup();
    passIntro(a.scene);
    a.scene.update(30);
    expect(a.gone).toEqual([]);
    expect(a.ctx.escapes).toBe(0);
  });
});
