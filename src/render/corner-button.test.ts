import { expect, test } from 'vitest';
import { CORNER_BUTTON, cornerReady } from './corner-button';
import { LOGICAL_W } from './viewport';

test('画面の中にあり、指で押せる大きさ', () => {
  expect(CORNER_BUTTON.x + CORNER_BUTTON.w).toBeLessThanOrEqual(LOGICAL_W);
  expect(Math.min(CORNER_BUTTON.w, CORNER_BUTTON.h)).toBeGreaterThanOrEqual(40);
});

test('出てすぐの連打は受け付けない', () => {
  expect([0, 0.39, 0.4].map(cornerReady)).toEqual([false, false, true]);
});
