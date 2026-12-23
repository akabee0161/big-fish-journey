import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** 音の出口の偽物。作られた数と resume の回数を数える */
function fakeContext(state: string, resume = vi.fn(async () => {})) {
  const made: unknown[] = [];
  class Ctor {
    state = state;
    resume = resume;
    constructor() {
      made.push(this);
    }
  }
  return { Ctor, made, resume };
}

// 出口はモジュールに 1 つだけ持つので、テストごとに読み直す
const load = () => import('./context');

describe('音の出口', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('触れるまでは出口が無い', async () => {
    const { audioContext } = await load();
    expect(audioContext()).toBeNull();
  });

  it.each(['suspended', 'interrupted'])('%s なら動かし直す', async (state) => {
    const { Ctor, made, resume } = fakeContext(state);
    vi.stubGlobal('window', { AudioContext: Ctor });
    const { unlockAudio, audioContext } = await load();
    unlockAudio();
    unlockAudio();
    expect(made).toHaveLength(1);
    expect(audioContext()).toBe(made[0]);
    expect(resume).toHaveBeenCalledTimes(2);
  });

  it('動いていれば何もしない', async () => {
    const { Ctor, resume } = fakeContext('running');
    vi.stubGlobal('window', { AudioContext: Ctor });
    const { unlockAudio } = await load();
    unlockAudio();
    expect(resume).not.toHaveBeenCalled();
  });

  it('動かし直しに失敗しても例外を出さない', async () => {
    const { Ctor } = fakeContext('suspended', vi.fn(() => Promise.reject(new Error('no'))));
    vi.stubGlobal('window', { AudioContext: Ctor });
    const { unlockAudio } = await load();
    expect(() => unlockAudio()).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
  });

  it('古い Safari の名前（webkitAudioContext）でも作る', async () => {
    const { Ctor, made } = fakeContext('running');
    vi.stubGlobal('window', { webkitAudioContext: Ctor });
    const { unlockAudio } = await load();
    unlockAudio();
    expect(made).toHaveLength(1);
  });

  it('AudioContext が無いブラウザでも例外を出さない', async () => {
    vi.stubGlobal('window', {});
    const { unlockAudio, audioContext } = await load();
    expect(() => unlockAudio()).not.toThrow();
    expect(audioContext()).toBeNull();
  });
});
