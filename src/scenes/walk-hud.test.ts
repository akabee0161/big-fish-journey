import { describe, expect, test } from 'vitest';
import { walkHud } from './walk-hud';

describe('歩く画面の左上の札と右上の本', () => {
  test('ふだんは本を出し、札は主人公のいる場所', () => {
    expect(walkHud(false, false, 'pond')).toEqual({ book: true, badge: 'pond' });
  });

  test('場所の無いマスでは、札だけ出さない', () => {
    expect(walkHud(false, false, undefined)).toEqual({ book: true, badge: null });
  });

  test('船の行き先の画面と暗転の間は、どちらも出さない', () => {
    expect(walkHud(true, false, 'port')).toEqual({ book: false, badge: null });
    expect(walkHud(false, true, 'port')).toEqual({ book: false, badge: null });
  });
});
