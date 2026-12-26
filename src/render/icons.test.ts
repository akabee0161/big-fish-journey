import { expect, test } from 'vitest';
import { bob } from './icons';

test('▼ の揺れは 0〜px の間で動く', () => {
  const ys = Array.from({ length: 200 }, (_, i) => bob(i / 60, 6));
  expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
  expect(Math.min(...ys)).toBeLessThan(0.1);
  expect(Math.max(...ys)).toBeLessThanOrEqual(6);
  expect(Math.max(...ys)).toBeGreaterThan(5.9);
});
