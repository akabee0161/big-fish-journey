/** 魚の名前の声。声のファイル（public/voice/<id>.wav）が無い・鳴らせないときは何もしない */
let current: HTMLAudioElement | null = null;

export function playVoice(fishId: string): void {
  try {
    current?.pause();
    const a = new Audio(`${import.meta.env.BASE_URL}voice/${fishId}.wav`);
    current = a;
    a.play().catch(() => {});
  } catch {
    // 声が無くても遊びは続ける
  }
}
