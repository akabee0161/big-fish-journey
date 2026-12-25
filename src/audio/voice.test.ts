import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVoicePlayer } from './voice';

class FakeSource {
  buffer: unknown = null;
  connect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class FakeContext {
  state = 'running';
  currentTime = 10;
  destination = {};
  sources: FakeSource[] = [];
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  // 古い Safari はコールバックでしか返さない
  decodeAudioData = vi.fn((data: ArrayBuffer, done?: (buffer: unknown) => void): unknown => {
    done?.({ bytes: data.byteLength });
    return undefined;
  });
  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
}

const response = (ok = true, bytes = 8) => ({ ok, status: ok ? 200 : 404, arrayBuffer: async () => new ArrayBuffer(bytes) });

/** 約束の続きを全部走らせる */
const flush = () => new Promise((r) => setTimeout(r, 0));

/** あとで答える fetch。answer() を呼ぶまで読み込み中のまま */
function slowFetch() {
  const waiting: ((value: unknown) => void)[] = [];
  const fetchFn = vi.fn((_url: string, _init?: RequestInit) => new Promise((resolve) => waiting.push(resolve)));
  return { fetchFn, answer: (i = 0, value: unknown = response()) => waiting[i]!(value) };
}

function make(fetchFn: unknown = vi.fn(async () => response()), context: FakeContext | null = new FakeContext()) {
  const player = createVoicePlayer({ context: () => context as never, fetchFn: fetchFn as never, baseUrl: '/base/' });
  return { player, context: context!, fetchFn: fetchFn as ReturnType<typeof vi.fn> };
}

afterEach(() => vi.useRealTimers());

describe('声を鳴らす', () => {
  it('読み込み済みなら、頼んだ時刻の delay 秒後に鳴らす', async () => {
    const { player, context, fetchFn } = make();
    player.preload('koi');
    await flush();
    player.play('koi', 0.6);
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith('/base/voice/koi.wav', expect.anything());
    const [source] = context.sources;
    expect(source!.connect).toHaveBeenCalledWith(context.destination);
    expect(source!.start).toHaveBeenCalledWith(10.6);
  });

  it('読み込みが delay より早く終われば、同じ時刻に鳴らす', async () => {
    const { fetchFn, answer } = slowFetch();
    const { player, context } = make(fetchFn);
    player.play('koi', 0.6);
    context.currentTime = 10.2;
    answer();
    await flush();
    expect(context.sources[0]!.start).toHaveBeenCalledWith(10.6);
  });

  it('読み込みが delay より遅ければ、読めた時点で鳴らす', async () => {
    const { fetchFn, answer } = slowFetch();
    const { player, context } = make(fetchFn);
    player.play('koi', 0.6);
    context.currentTime = 11;
    answer();
    await flush();
    expect(context.sources[0]!.start).toHaveBeenCalledWith(11);
  });

  it('続けて鳴らすと、前の声を止める', async () => {
    const { player, context } = make();
    player.play('koi');
    await flush();
    player.play('koi');
    await flush();
    expect(context.sources[0]!.stop).toHaveBeenCalled();
    expect(context.sources[1]!.start).toHaveBeenCalled();
    expect(context.sources[1]!.stop).not.toHaveBeenCalled();
  });

  it('前の声の読み込みが後から終わっても鳴らさない', async () => {
    const { fetchFn, answer } = slowFetch();
    const { player, context } = make(fetchFn);
    player.play('koi');
    player.play('funa');
    answer(1, response(true, 4));
    await flush();
    answer(0, response(true, 8));
    await flush();
    expect(context.sources).toHaveLength(1);
    expect(context.sources[0]!.buffer).toEqual({ bytes: 4 });
  });

  it('読み込み中に取り消すと鳴らさない', async () => {
    const { fetchFn, answer } = slowFetch();
    const { player, context } = make(fetchFn);
    player.play('koi', 0.6);
    player.cancelPending();
    answer();
    await flush();
    expect(context.sources).toHaveLength(0);
  });

  it('鳴らす予約の後、鳴り始める前に取り消すと止める', async () => {
    const { player, context } = make();
    player.play('koi', 0.6);
    await flush();
    context.currentTime = 10.3;
    player.cancelPending();
    expect(context.sources[0]!.stop).toHaveBeenCalled();
  });

  it('鳴り始めた声は、取り消しても止めない', async () => {
    const { player, context } = make();
    player.play('koi', 0.6);
    await flush();
    context.currentTime = 10.7;
    player.cancelPending();
    expect(context.sources[0]!.stop).not.toHaveBeenCalled();
  });

  it.each([
    ['404', () => Promise.resolve(response(false))],
    ['通信の失敗', () => Promise.reject(new Error('offline'))],
  ])('%s は例外を出さず、次に鳴らすときにやり直す', async (_name, fail) => {
    const fetchFn = vi.fn(async () => response()).mockImplementationOnce(fail);
    const { player, context } = make(fetchFn);
    player.play('koi');
    await flush();
    expect(context.sources).toHaveLength(0);
    player.play('koi');
    await flush();
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(context.sources[0]!.start).toHaveBeenCalled();
  });

  it('10 秒答えが無ければ打ち切る', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const fetchFn = vi.fn((_url: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise(() => {});
    });
    const { player } = make(fetchFn);
    player.preload('koi');
    await vi.advanceTimersByTimeAsync(9999);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signal?.aborted).toBe(true);
  });

  it('出口が無ければ何もしない', async () => {
    const { player, fetchFn } = make(undefined, null);
    player.preload('koi');
    player.play('koi');
    player.cancelPending();
    await flush();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('止まっている出口は、動かし直してから鳴らす', async () => {
    const { player, context } = make();
    context.state = 'interrupted';
    player.play('koi');
    await flush();
    expect(context.resume).toHaveBeenCalled();
    expect(context.sources[0]!.start).toHaveBeenCalled();
  });

  it('動かし直しを待つ間に取り消したら鳴らさない', async () => {
    const { player, context } = make();
    context.state = 'suspended';
    let done = () => {};
    context.resume.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          done = () => {
            context.state = 'running';
            resolve();
          };
        }),
    );
    player.play('koi', 0.6);
    await flush();
    player.cancelPending();
    done();
    await flush();
    expect(context.sources).toHaveLength(0);
  });
});
