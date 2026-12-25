import { describe, expect, it } from 'vitest';
import { playSfx, sfxSeconds } from './sfx';

describe('効果音', () => {
  it('長さは音の長さの合計', () => {
    expect(sfxSeconds('caught')).toBeCloseTo(0.6);
    expect(sfxSeconds('cast')).toBeCloseTo(0.18);
  });

  it('出口が無いときは何もしない', () => {
    expect(() => playSfx('caught')).not.toThrow();
  });
});
