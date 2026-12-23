// 魚の名前の声（public/voice/<id>.wav）を Web Audio で鳴らす。声が無い・読めない・鳴らせないときは何もしない。
import { audioContext } from './context';

/** 読み込みを打ち切るまで（ミリ秒） */
const LOAD_TIMEOUT_MS = 10_000;

export type VoicePlayer = {
  preload(fishId: string): void;
  /** delay 秒後に鳴らす。前の声は止める */
  play(fishId: string, delay?: number): void;
  /** まだ鳴り始めていない声だけを取り消す */
  cancelPending(): void;
};

/** 古い Safari（iOS 14.4 まで）はコールバックでしか返さないので、コールバックで受ける */
function decode(context: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    // 今のブラウザは約束も返すので、そちらの失敗も受けておく
    context.decodeAudioData(data, resolve, reject)?.catch(reject);
  });
}

/** 頼まれた 1 回分の声。source は鳴らす予約をした後だけある */
type Playing = { source: AudioBufferSourceNode | null; startAt: number };

export function createVoicePlayer(deps: {
  context: () => AudioContext | null;
  fetchFn: typeof fetch;
  baseUrl: string;
}): VoicePlayer {
  const cache = new Map<string, Promise<AudioBuffer | null>>();
  let current: Playing | null = null;

  async function fetchVoice(context: AudioContext, fishId: string): Promise<AudioBuffer> {
    // AbortSignal.timeout の無いブラウザがある
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), LOAD_TIMEOUT_MS);
    try {
      const res = await deps.fetchFn(`${deps.baseUrl}voice/${fishId}.wav`, { signal: abort.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await decode(context, await res.arrayBuffer());
    } finally {
      clearTimeout(timer);
    }
  }

  function load(context: AudioContext, fishId: string): Promise<AudioBuffer | null> {
    let buffer = cache.get(fishId);
    if (!buffer) {
      buffer = fetchVoice(context, fishId).catch(() => {
        cache.delete(fishId); // 次に鳴らすときにやり直す
        return null;
      });
      cache.set(fishId, buffer);
    }
    return buffer;
  }

  function stop(playing: Playing): void {
    try {
      playing.source?.stop();
    } catch {
      // 鳴り終わっていても困らない
    }
  }

  async function start(context: AudioContext, fishId: string, mine: Playing): Promise<void> {
    if (context.state !== 'running') await context.resume();
    if (current !== mine) return;
    const buffer = await load(context, fishId);
    if (!buffer || current !== mine || context.state !== 'running') return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    mine.startAt = Math.max(mine.startAt, context.currentTime);
    source.start(mine.startAt);
    mine.source = source;
  }

  return {
    preload(fishId) {
      const context = deps.context();
      if (context) void load(context, fishId);
    },

    play(fishId, delay = 0) {
      const context = deps.context();
      if (!context) return;
      if (current) stop(current);
      const mine: Playing = { source: null, startAt: context.currentTime + delay };
      current = mine;
      start(context, fishId, mine).catch(() => {
        // 鳴らせなくても遊びは続ける
      });
    },

    cancelPending() {
      const context = deps.context();
      if (!context || !current) return;
      if (current.source && current.startAt <= context.currentTime) return;
      stop(current);
      current = null;
    },
  };
}

const player = createVoicePlayer({
  context: audioContext,
  fetchFn: (...args) => fetch(...args),
  baseUrl: import.meta.env.BASE_URL,
});

export const preloadVoice: VoicePlayer['preload'] = player.preload;
export const playVoice: VoicePlayer['play'] = player.play;
export const cancelPendingVoice: VoicePlayer['cancelPending'] = player.cancelPending;
