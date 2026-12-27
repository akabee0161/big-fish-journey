import { describe, expect, test, vi } from 'vitest';
import { AREA_ORDER, CLEAR_AREAS } from '../data/areas';
import { LEGEND } from '../data/fish';
import { bigFishOf, type Celebration } from '../game/progress';
import { LOGICAL_W } from '../render/viewport';
import { emptySave, type SaveData } from '../save/save';
import { clearCards, createClearScene } from './clear';
import type { GameContext } from './context';
import { MIN_SHOW_TIME } from './dismiss';

const CARD = { w: 100, h: 48 };
const bigs = (areas: typeof AREA_ORDER) => Object.fromEntries(areas.map((a) => [bigFishOf(a).id, 1]));

/** お祝いを出し、押せるようになってから押す。before は、押す直前に別のタブが書いた分 */
function dismiss(kind: Celebration, save: SaveData, before: (stored: SaveData) => SaveData = (s) => s) {
  let stored = save;
  const go = vi.fn();
  const ctx = {
    save,
    persist(next: SaveData) { ctx.save = stored = next; },
    latestSave: () => stored,
    go,
  } as unknown as GameContext;
  const scene = createClearScene(ctx, kind);
  const press = () => scene.onPointer({ kind: 'down', x: 135, y: 240, id: 1 });
  press(); // 出てすぐは進まない
  expect(go).not.toHaveBeenCalled();
  scene.update(MIN_SHOW_TIME + 0.01);
  stored = before(stored);
  press();
  return { go, stored };
}

describe('カードの並び', () => {
  test('並べる大物は、6 か所と 10 か所のぶん（題の数字と、カードの並べ方がこの数で決まる）', () => {
    expect(CLEAR_AREAS).toHaveLength(6);
    expect(AREA_ORDER).toHaveLength(10);
  });

  test('10 匹のカードは重ならず、題（y=106）より下・下の文（y=420）より上に収まる', () => {
    const cards = clearCards(10);
    expect(cards).toHaveLength(10);
    cards.forEach((c, i) => {
      expect(c.x - CARD.w / 2).toBeGreaterThanOrEqual(0);
      expect(c.x + CARD.w / 2).toBeLessThanOrEqual(LOGICAL_W);
      expect(c.y - CARD.h / 2).toBeGreaterThan(106 + 11);
      expect(c.y + CARD.h / 2).toBeLessThan(420 - 8);
      for (const o of cards.slice(i + 1)) {
        expect(Math.abs(c.x - o.x) >= CARD.w || Math.abs(c.y - o.y) >= CARD.h, `${i}`).toBe(true);
      }
    });
  });

  test('6 匹のカードは 2 列 × 3 段で、段の間は 70', () => {
    expect(clearCards(6).map((c) => c.y)).toEqual([190, 190, 260, 260, 330, 330]);
    expect(new Set(clearCards(6).map((c) => c.x)).size).toBe(2);
  });
});

describe('押した後', () => {
  test('6 か所のお祝いは clearSeen だけが true になり、歩く画面へ', () => {
    const save = { ...emptySave(), caught: bigs(CLEAR_AREAS) };
    const { go, stored } = dismiss('six', save);
    expect(stored).toEqual({ ...save, clearSeen: true });
    expect(go.mock.calls).toEqual([['walk']]);
  });

  test('6 か所のお祝いのとき 10 匹そろっていれば、続けて 10 か所のお祝いへ', () => {
    const save = { ...emptySave(), caught: bigs(AREA_ORDER) };
    const { go, stored } = dismiss('six', save);
    expect(stored).toEqual({ ...save, clearSeen: true });
    expect(go.mock.calls).toEqual([['clear', 'all']]);
  });

  test('10 か所のお祝いは allClearSeen が true になり、歩く画面へ', () => {
    const save = { ...emptySave(), caught: bigs(AREA_ORDER), clearSeen: true };
    const { go, stored } = dismiss('all', save);
    expect(stored).toEqual({ ...save, allClearSeen: true });
    expect(go.mock.calls).toEqual([['walk']]);
  });

  test('10 か所のお祝いのときジンベエザメも釣っていれば、続けて結びへ', () => {
    const { go } = dismiss('all', { ...emptySave(), caught: { ...bigs(AREA_ORDER), [LEGEND.id]: 1 }, clearSeen: true });
    expect(go.mock.calls).toEqual([['ending']]);
  });

  test('最後のお祝いは、閉じたときに legendSeen だけが true になり、歩く画面へ', () => {
    const save = { ...emptySave(), caught: { ...bigs(AREA_ORDER), [LEGEND.id]: 1 }, clearSeen: true, allClearSeen: true };
    const { go, stored } = dismiss('legend', save, (s) => {
      expect(s.legendSeen).toBe(false);
      return s;
    });
    expect(stored).toEqual({ ...save, legendSeen: true });
    expect(go.mock.calls).toEqual([['walk']]);
  });

  test('お祝いの間に別のタブで釣った魚が、押した後の保存に残る', () => {
    const caught = bigs(CLEAR_AREAS);
    const { stored } = dismiss('six', { ...emptySave(), caught }, (s) => ({ ...s, caught: { ...s.caught, medaka: 2 } }));
    expect(stored.caught).toEqual({ ...caught, medaka: 2 });
    expect(stored.clearSeen).toBe(true);
  });

  test.each(['six', 'all', 'legend'] as const)('お祝い（%s）の間に別のタブで「はじめから」にしたら、見たことにせず、消した記録も戻さない', (kind) => {
    const legend = kind === 'legend';
    const caught = { ...bigs(AREA_ORDER), ...(legend ? { [LEGEND.id]: 1 } : {}) };
    const save = { ...emptySave(), caught, clearSeen: kind !== 'six', allClearSeen: legend };
    const { go, stored } = dismiss(kind, save, () => emptySave());
    expect(stored).toEqual(emptySave());
    expect(go.mock.calls).toEqual([['walk']]);
  });
});
