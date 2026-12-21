import { describe, expect, test } from 'vitest';
import { INTRO_TIME, introCamera } from './reel-intro';

describe('introCamera', () => {
  test('0 で 0、1 秒以上で target、途中は減らず 2 の倍数', () => {
    expect(introCamera(0, 500)).toBe(0);
    expect(introCamera(INTRO_TIME, 500)).toBe(500);
    expect(introCamera(INTRO_TIME * 3, 500)).toBe(500);
    let last = 0;
    for (let t = 0; t <= INTRO_TIME; t += 0.01) {
      const x = introCamera(t, 500);
      expect(x).toBeGreaterThanOrEqual(last);
      expect(x % 2).toBe(0);
      last = x;
    }
  });

  test('なめらかに始まり、終わる', () => {
    expect(introCamera(0.1, 1000)).toBeLessThan(60);
    expect(introCamera(0.9, 1000)).toBeGreaterThan(940);
  });
});
