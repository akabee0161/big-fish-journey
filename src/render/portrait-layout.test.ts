import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { AREA_ORDER } from '../data/areas';
import { BUBBLE_TOP, playerPortrait, portraitHeight, portraitRect, type PortraitName } from './portrait-layout';
import { LOGICAL_W } from './viewport';

const HEIGHTS = {
  pond: 280, brook: 225, stream: 280, beach: 270, tideflat: 240, rocky: 285, port: 275, offshore: 285, coral: 285, deep: 280, carpenter: 285, player_boy: 230, player_girl: 230,
} as const;
/** 書き出した立ち絵の実際の大きさ（IHDR の幅と高さ）。書き出し直して広くなっても、重なりを見逃さない */
function imageSize(name: PortraitName): [number, number] {
  const b = readFileSync(join(__dirname, '..', '..', 'assets', 'illust', `${name}.png`));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

describe('立ち絵の位置', () => {
  test('高さは設計書のとおり', () => {
    for (const [name, h] of Object.entries(HEIGHTS)) expect(portraitHeight(name as PortraitName), name).toBe(h);
  });

  test('未選択なら男の子', () => {
    expect(playerPortrait(null)).toBe('player_boy');
    expect(playerPortrait('boy')).toBe('player_boy');
    expect(playerPortrait('girl')).toBe('player_girl');
  });

  test('足元は吹き出しの上端より 15 下、縦横の比は変わらない', () => {
    const r = portraitRect('rocky', 'left', 384, 900);
    expect(r.h).toBe(285);
    expect(r.y + r.h).toBe(BUBBLE_TOP + 15);
    expect(r.w / r.h).toBeCloseTo(384 / 900, 5);
    expect(r.x).toBe(8);
  });

  test('右の立ち絵は右端から 8 空ける', () => {
    const r = portraitRect('player_girl', 'right', 377, 900);
    expect(r.x + r.w).toBeCloseTo(LOGICAL_W - 8, 5);
  });

  test('どの組でも 2 人が重ならず、画面の上にはみ出さない', () => {
    for (const who of [...AREA_ORDER, 'carpenter'] as const) {
      for (const player of ['player_boy', 'player_girl'] as const) {
        const l = portraitRect(who, 'left', ...imageSize(who));
        const r = portraitRect(player, 'right', ...imageSize(player));
        expect(l.x + l.w, `${who} と ${player}`).toBeLessThanOrEqual(r.x);
        expect(l.y, who).toBeGreaterThanOrEqual(0);
        expect(r.y, player).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
