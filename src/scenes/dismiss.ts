/** 釣れたとき・クリアの場面が出てから、押しても進まない時間（秒）。連打で一瞬で消えないように */
export const MIN_SHOW_TIME = 0.8;

export function canDismiss(shownFor: number): boolean {
  return shownFor >= MIN_SHOW_TIME;
}
