// 指の押す・動く・離すの列から「左・上・下へはじいた」を読み取る。描画を持たない。
import type { PointerInput } from '../scenes/scene';

export type FlickDir = 'left' | 'up' | 'down';
/** 見ている 1 本の指。used は、もう数えた（離すまで数えない） */
export type Finger = { id: number; x: number; y: number; used: boolean };
/** はじきと数える長さ（論理座標のドット） */
export const FLICK_LENGTH = 26;

/** 引数は書き換えず、次に見る指と、今はじいた向き（無ければ null）を返す */
export function readFlick(finger: Finger | null, e: PointerInput): { finger: Finger | null; dir: FlickDir | null } {
  if (e.kind === 'down') {
    return { finger: finger ?? { id: e.id, x: e.x, y: e.y, used: false }, dir: null };
  }
  if (!finger || finger.id !== e.id) return { finger, dir: null };
  if (e.kind === 'up' || e.kind === 'cancel') return { finger: null, dir: null };

  const dx = e.x - finger.x;
  const dy = e.y - finger.y;
  if (finger.used || Math.max(Math.abs(dx), Math.abs(dy)) < FLICK_LENGTH) return { finger, dir: null };
  // 右へはじいたときは向きを出さないが、数えたことにする
  const dir: FlickDir | null = Math.abs(dy) > Math.abs(dx) ? (dy < 0 ? 'up' : 'down') : dx < 0 ? 'left' : null;
  return { finger: { ...finger, used: true }, dir };
}
