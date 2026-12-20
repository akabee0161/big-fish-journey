import { describe, expect, test } from 'vitest';
import { afterStart, hasProgress } from './title';

describe('hasProgress（つづきから を出すか）', () => {
  test('釣った魚が無ければ false、1 種類でもあれば true', () => {
    expect(hasProgress({})).toBe(false);
    expect(hasProgress({ funa: 1 })).toBe(true);
  });
});

describe('afterStart（はじめる・つづきから の後の行き先）', () => {
  test('look が null なら選ぶ画面', () => {
    expect(afterStart({ look: null })).toBe('choose');
  });
  test('look があれば歩く画面（魚を釣っていなくても）', () => {
    expect(afterStart({ look: 'boy' })).toBe('walk');
    expect(afterStart({ look: 'girl' })).toBe('walk');
  });
});
