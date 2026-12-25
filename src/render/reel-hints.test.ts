import { describe, expect, test, vi } from 'vitest';
import { drawFinger } from './reel-hints';

/** roundRect の無いブラウザ（Safari 16 より前）の描画先 */
function oldContext() {
  const names = ['save', 'restore', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'fill', 'stroke', 'translate', 'rotate'];
  return Object.fromEntries(names.map((n) => [n, vi.fn()])) as unknown as CanvasRenderingContext2D;
}

describe('drawFinger', () => {
  test('roundRect の無いブラウザでも例外にならない（指の手本は最初の 1 匹で必ず出る）', () => {
    for (const down of [true, false]) expect(() => drawFinger(oldContext(), 150, 330, down)).not.toThrow();
  });
});
