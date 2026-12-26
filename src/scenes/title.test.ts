import { describe, expect, test } from 'vitest';
import { CONFIRM_CANCEL, CONFIRM_OK, afterStart, hasProgress } from './title';

describe('hasProgress（つづきから を出すか）', () => {
  test('釣った魚が無ければ false、1 種類でもあれば true', () => {
    expect(hasProgress({})).toBe(false);
    expect(hasProgress({ funa: 1 })).toBe(true);
  });
});

describe('afterStart（はじめる・つづきから の後の行き先）', () => {
  test('look が null なら選ぶ画面', () => {
    expect(afterStart({ look: null, caught: {} })).toBe('choose');
  });
  test('look があれば歩く画面（魚を釣っていなくても）', () => {
    expect(afterStart({ look: 'boy', caught: {} })).toBe('walk');
    expect(afterStart({ look: 'girl', caught: {} })).toBe('walk');
  });
  test('look が null でも、魚を釣っている古いセーブは歩く画面（つづきから で選ばせない）', () => {
    expect(afterStart({ look: null, caught: { funa: 1 } })).toBe('walk');
  });
});

test('消す前の確認は、やめる の方が大きく、2 つは重ならない', () => {
  expect(CONFIRM_CANCEL.w * CONFIRM_CANCEL.h).toBeGreaterThan(CONFIRM_OK.w * CONFIRM_OK.h);
  expect(CONFIRM_CANCEL.x + CONFIRM_CANCEL.w).toBeLessThan(CONFIRM_OK.x);
});
