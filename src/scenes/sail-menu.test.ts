import { describe, expect, test } from 'vitest';
import type { AreaId } from '../core/types';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import { CANCEL_BUTTON, SAIL_FADE, choiceAt, menuCards, sailFade } from './sail-menu';

const list: { area: AreaId; open: boolean }[] = [
  { area: 'port', open: true }, { area: 'rocky', open: false }, { area: 'beach', open: false },
];

describe('行き先を選ぶ画面', () => {
  test('3 つの行き先と「やめる」が、画面の中で重ならず、どれも高さ 48 以上', () => {
    const cards = menuCards(list);
    expect(cards.map(({ area, open }) => ({ area, open }))).toEqual(list);
    const all = [...cards, CANCEL_BUTTON];
    for (const r of all) {
      expect(r.h).toBeGreaterThanOrEqual(48);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(LOGICAL_W);
      expect(r.y + r.h).toBeLessThanOrEqual(LOGICAL_H);
    }
    for (let i = 1; i < all.length; i++) expect(all[i]!.y).toBeGreaterThanOrEqual(all[i - 1]!.y + all[i - 1]!.h);
    expect(cards[0]!.y).toBeGreaterThanOrEqual(48); // 見出しの場所
    expect(cards[2]!.y + cards[2]!.h).toBeLessThan(CANCEL_BUTTON.y); // 3 枚目も「やめる」に触れない
  });

  test('開いた行き先を押すと go、まだの行き先は null、やめるは cancel', () => {
    const cards = menuCards(list);
    const mid = (r: { x: number; y: number; w: number; h: number }) => [r.x + r.w / 2, r.y + r.h / 2] as const;
    expect(choiceAt(cards, ...mid(cards[0]!))).toEqual({ kind: 'go', area: 'port' });
    expect(choiceAt(cards, ...mid(cards[1]!))).toBeNull();
    expect(choiceAt(cards, ...mid(CANCEL_BUTTON))).toEqual({ kind: 'cancel' });
    expect(choiceAt(cards, 1, 1)).toBeNull();
  });
});

describe('暗転', () => {
  test('0 → 1 → 0。真っ暗になってから着く', () => {
    expect(sailFade(0)).toEqual({ dark: 0, arrived: false, done: false });
    expect(sailFade(SAIL_FADE / 2)).toEqual({ dark: 0.5, arrived: false, done: false });
    expect(sailFade(SAIL_FADE)).toEqual({ dark: 1, arrived: true, done: false });
    expect(sailFade(SAIL_FADE * 2)).toEqual({ dark: 0, arrived: true, done: true });
    expect(sailFade(SAIL_FADE * 3)).toEqual({ dark: 0, arrived: true, done: true });
  });
});
