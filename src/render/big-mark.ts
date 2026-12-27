// 大物の場所の印の形と、輪の中を泳ぐ影の動き（純粋な関数）。描くのは placeholder.ts の drawBigRing・drawBigShadow。

/** お礼で教わる輪の半径（論理 px）。直径 5 マスで、大物が食いつく範囲（game/pick.ts の BIG_RANGE）と同じ広さ */
export const RING_RADIUS = 40;
/** 輪の半径と、点の数 */
export type Ring = { radius: number; dots: number };
export const BIG_RING: Ring = { radius: RING_RADIUS, dots: 28 };
/** ジンベエザメの輪。直径 7 マスで、食いつく範囲（game/legend.ts の LEGEND_RANGE）と同じ広さ */
export const LEGEND_RING: Ring = { radius: 56, dots: 40 };

/** 止まってから、つぎに止まるまで（秒） */
const REST_EVERY = 11;

/**
 * 時刻 t（秒）の影の、輪の中心からのずれと向き（flip は右向き）。seed は場所ごとに変える。
 * 周期の違う波を重ねて同じ所を回り続けないようにし、波を進める時計を REST_EVERY 秒ごとにゆっくり止めて休ませる
 */
export function shadowPose(t: number, seed: number): { x: number; y: number; flip: boolean } {
  const w = (Math.PI * 2) / REST_EVERY;
  const phase = seed * 1.7;
  // 時計の進み方は 1 − cos で、0（止まる）〜2 倍の間を行き来する
  const clock = t - Math.sin(w * t + phase) / w;
  const x = 12 * Math.sin(0.62 * clock + phase) + 5 * Math.sin(0.27 * clock + phase * 2);
  const y = 5 * Math.sin(0.83 * clock + phase * 3) + 4 * Math.sin(0.38 * clock + phase);
  // 向きは x の動く向き。時計が止まっている間は変わらない
  const dx = 12 * 0.62 * Math.cos(0.62 * clock + phase) + 5 * 0.27 * Math.cos(0.27 * clock + phase * 2);
  return { x, y, flip: dx > 0 };
}
