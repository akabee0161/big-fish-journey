import type { AreaId } from '../core/types';

/**
 * 左上の場所の札と右上の本を出すか。行き先の画面と船の間は出さない
 * （文字の層は、絵の層の暗い幕より手前に出るため）
 */
export function walkHud(menuOpen: boolean, sailing: boolean, area: AreaId | null | undefined): { book: boolean; badge: AreaId | null } {
  if (menuOpen || sailing) return { book: false, badge: null };
  return { book: true, badge: area ?? null };
}
