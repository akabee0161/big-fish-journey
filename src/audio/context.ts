// 効果音と声で共有する音の出口（Web Audio）。
let audio: AudioContext | null = null;

/** 触れたときに呼ぶ。無ければ作り、running でなければ（suspended・iOS の interrupted）動かし直す。例外は出さない */
export function unlockAudio(): void {
  try {
    if (!audio) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      audio = new Ctor();
    }
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch {
    audio = null;
  }
}

/** 作ってあれば返す（動いているとは限らない） */
export function audioContext(): AudioContext | null {
  return audio;
}
