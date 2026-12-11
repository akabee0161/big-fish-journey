import { describe, expect, test } from 'vitest';
import { MIN_SHOW_TIME, canDismiss } from './dismiss';

describe('canDismiss（連打で釣れたときの画面を飛ばさない）', () => {
  test('出てから MIN_SHOW_TIME 秒たつまでは閉じられない', () => {
    expect(canDismiss(0)).toBe(false);
    expect(canDismiss(MIN_SHOW_TIME - 0.01)).toBe(false);
    expect(canDismiss(MIN_SHOW_TIME)).toBe(true);
  });
  test('MIN_SHOW_TIME は 0.8 秒', () => {
    expect(MIN_SHOW_TIME).toBe(0.8);
  });
});
