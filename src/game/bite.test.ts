import { describe, expect, test } from 'vitest';
import { startBite, tickBite } from './bite';

describe('bite', () => {
  test('rng が 0 なら 2 秒', () => {
    expect(startBite(() => 0).left).toBe(2);
  });

  test('rng が 0.999… なら 5 秒未満', () => {
    const left = startBite(() => 0.9999999).left;
    expect(left).toBeLessThan(5);
    expect(left).toBeGreaterThan(4.99);
  });

  test('tickBite は、合計が沈むまでの秒数に達したときに初めて true', () => {
    const t = startBite(() => 0);
    expect(tickBite(t, 0.5)).toBe(false);
    expect(tickBite(t, 0.5)).toBe(false);
    expect(tickBite(t, 0.5)).toBe(false);
    expect(tickBite(t, 0.5)).toBe(true);
  });

  test('一度に大きく進めても、沈んだら true', () => {
    const t = startBite(() => 0.5);
    expect(tickBite(t, 10)).toBe(true);
  });
});
