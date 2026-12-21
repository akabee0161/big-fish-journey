// 釣る画面の始まりの動き。主人公の映る画面から、糸をたどって魚の所まで動く。
export const INTRO_TIME = 1; // 秒

/** 始まりから t 秒の画面の左端。0 から target へ、なめらかに始まって終わる。2 の倍数 */
export function introCamera(t: number, target: number): number {
  const k = Math.min(1, Math.max(0, t / INTRO_TIME));
  return Math.floor((target * k * k * (3 - 2 * k)) / 2) * 2;
}
