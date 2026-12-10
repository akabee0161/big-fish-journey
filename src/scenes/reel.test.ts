import { describe, expect, test } from 'vitest';
import { lineColor } from './reel';

describe('lineColor（糸の色は文字ではなく色で張りを伝える）', () => {
  test('0.5 未満は白、0.8 未満は黄、それ以上は赤', () => {
    expect(lineColor(0)).toBe('#ffffff');
    expect(lineColor(0.49)).toBe('#ffffff');
    expect(lineColor(0.5)).toBe('#ffe14a');
    expect(lineColor(0.79)).toBe('#ffe14a');
    expect(lineColor(0.8)).toBe('#ff3b30');
    expect(lineColor(1.2)).toBe('#ff3b30');
  });
});
