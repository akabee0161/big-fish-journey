import { expect, test } from 'vitest';
import { AREA_ORDER, AREAS } from '../data/areas';
import { DOCTOR_LINES, ENDING_LINES, REQUESTER_LINES, SHOW_LINES } from '../game/lines';
import { storyHtml, storyScenes } from './story-page';

const scenes = storyScenes('boy');
const told = scenes.flatMap((s) => s.steps.map((step) => step.lines.join('／')));

test('始まりと、10 か所が全部載る', () => {
  const titles = scenes.map((s) => s.title).join('\n');
  expect(titles).toContain('始まり');
  for (const a of AREA_ORDER) expect(titles).toContain(AREAS[a].name);
});

test('表のせりふが、どれもどこかの場面に出る', () => {
  const all = [
    ...AREA_ORDER.flatMap((a) => Object.values(REQUESTER_LINES[a])),
    ...Object.values(SHOW_LINES).flatMap((s) => Object.values(s)),
    ...Object.values(DOCTOR_LINES), ...Object.values(ENDING_LINES),
  ];
  for (const lines of all) expect(told.some((t) => t.startsWith(lines.join('／'))), lines.join('／')).toBe(true);
});

test('大物を見せた後の、大工が次の橋へ行くせりふも出る', () => {
  expect(told).toContain('つぎの はしを／なおしに いくよ！');
  expect(told).toContain('これで はしは／ぜんぶ なおったよ！');
});

test('HTML は 1 つで完結し、せりふが入る', () => {
  const html = storyHtml(scenes, () => 'data:image/png;base64,AA==');
  expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
  expect(html).toContain('わしは むかし<br>すごい さかなを');
  expect(html).not.toMatch(/(src|href)="http/);
});
