// 効果音は Web Audio で合成する（音のファイルは使わない）。
import { audioContext } from './context';

export type SfxName = 'cast' | 'bite' | 'reel' | 'caught' | 'snap';

/** [開始の周波数, 終わりの周波数, 長さ（秒）, 音量, 波形] を、前の音の終わりから順に鳴らす */
type Tone = [number, number, number, number, OscillatorType];

const SOUNDS: Record<SfxName, Tone[]> = {
  cast: [[600, 200, 0.18, 0.12, 'triangle']],
  bite: [[880, 880, 0.08, 0.16, 'square'], [1175, 1175, 0.12, 0.16, 'square']],
  reel: [[300, 340, 0.05, 0.06, 'square']],
  caught: [[523, 523, 0.1, 0.16, 'square'], [659, 659, 0.1, 0.16, 'square'], [784, 784, 0.1, 0.16, 'square'], [1047, 1047, 0.3, 0.16, 'square']],
  snap: [[500, 90, 0.25, 0.16, 'sawtooth']],
};

/** 効果音の長さ（秒） */
export function sfxSeconds(name: SfxName): number {
  return SOUNDS[name].reduce((sum, [, , len]) => sum + len, 0);
}

export function playSfx(name: SfxName): void {
  const audio = audioContext();
  if (!audio || audio.state !== 'running') return;
  try {
    let t = audio.currentTime;
    for (const [f0, f1, len, vol, wave] of SOUNDS[name]) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.linearRampToValueAtTime(f1, t + len);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.linearRampToValueAtTime(0, t + len);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + len);
      t += len;
    }
  } catch {
    // 鳴らせなくても遊びは続ける
  }
}
