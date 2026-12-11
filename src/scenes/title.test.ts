import { describe, expect, test } from 'vitest';
import { hasProgress } from './title';

describe('hasProgress（つづきから を出すか）', () => {
  test('釣った魚が無ければ false、1 種類でもあれば true', () => {
    expect(hasProgress({})).toBe(false);
    expect(hasProgress({ funa: 1 })).toBe(true);
  });
});
