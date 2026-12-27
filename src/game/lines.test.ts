import { describe, expect, test } from 'vitest';
import { AREA_ORDER, AREAS } from '../data/areas';
import { fishById } from '../data/fish';
import { CARPENTER_LINES, DOCTOR_LINES, ENDING_LINES, PLAYER_LINES, REQUESTER_LINES, SHOW_LINES } from './lines';

const requesters = AREA_ORDER.map((a) => REQUESTER_LINES[a]);
const steps: string[][] = [
  ...requesters.flatMap((r) => [r.ask, r.thanks, r.hint, r.after]),
  ...Object.values(SHOW_LINES).flatMap((s) => [s.praise, s.clue, s.close]),
  CARPENTER_LINES.hello, ...AREA_ORDER.map((a) => CARPENTER_LINES.ask(AREAS[a].name)),
  ...Object.values(PLAYER_LINES), ...Object.values(DOCTOR_LINES), ...Object.values(ENDING_LINES),
];

test('1 行 13 字まで、1 段 3 行まで。ひらがなとカタカナだけ', () => {
  expect(steps.length).toBeGreaterThan(70);
  for (const step of steps) {
    expect(step.length, step.join('／')).toBeLessThanOrEqual(3);
    for (const line of step) {
      expect(line.length, line).toBeLessThanOrEqual(13);
      expect(line).toMatch(/^[ぁ-ゖァ-ヺー！？。、… 0-9]+$/);
    }
  }
});

describe('頼む人 10 人', () => {
  test.each(['ask', 'thanks', 'hint', 'after'] as const)('%s は、10 人とも違う', (key) => {
    expect(new Set(requesters.map((r) => r[key].join('／'))).size).toBe(10);
  });

  test('頼むときは 2 行までで、頼む魚の名前を言う', () => {
    for (const area of AREA_ORDER) {
      const { ask } = REQUESTER_LINES[area];
      expect(ask.length, area).toBeLessThanOrEqual(2);
      expect(ask.join(' '), area).toContain(fishById(AREAS[area].requester.wantFishId)!.name);
    }
  });
});

test('手がかりは 9 か所とも違い、影の絵が入る 2 行まで', () => {
  const clues = Object.values(SHOW_LINES).map((s) => s.clue);
  expect(new Set(clues.map((c) => c.join('／'))).size).toBe(9);
  for (const c of clues) expect(c.length, c.join('／')).toBeLessThanOrEqual(2);
});
