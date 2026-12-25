// 決まった乱数で 3 つの腕前を試算し、釣れる割合が設計書の目安から外れないことを見る。子どもが遊んだ結果ではない。
import { describe, expect, test } from 'vitest';
import type { Fish } from '../core/types';
import { fishById } from '../data/fish';
import { flickReel, foeOf, rollLuck, startReel, stepReel } from './reel';
import type { FlickDir } from './flick';

const DT = 0.02;
const TRIES = 1500;

/** 反応の遅れ（秒）と、向きを間違える割合 */
const SKILLS = { 上手: [0.3, 0.02], ふつう: [0.55, 0.15], 苦手: [0.85, 0.35] } as const;
type Skill = keyof typeof SKILLS;
type Kind = 'normal' | 'rare' | 'big';

function play(seed: number, kind: Kind, strength: number, skill: Skill) {
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const funa = fishById('funa')!;
  const fish: Fish = { ...funa, rare: kind === 'rare', big: kind === 'big', fight: { ...funa.fight, strength } };
  const [react, miss] = SKILLS[skill];

  const one = (escapes: number) => {
    const foe = foeOf(fish, rollLuck(rng), escapes);
    let s = startReel(rng);
    let since = 0;
    let wait = 0;
    let was = '';
    for (let t = 0; s.result === 'playing' && t < 90; t += DT) {
      const now = s.run ? 'run' : 'calm';
      if (now !== was) {
        was = now;
        since = 0;
        wait = react * (0.7 + rng() * 0.6);
      }
      let dir: FlickDir | null = null;
      if (s.run && since > wait) dir = rng() < miss ? (s.run.need === 'up' ? 'down' : 'up') : s.run.need;
      else if (!s.run && since > 0.45 && s.tension < 0.6) dir = 'left';
      if (dir) {
        s = flickReel(s, dir, foe, rng).state;
        since = 0;
      }
      s = stepReel(s, DT, foe, rng);
      since += DT;
    }
    return s.result;
  };

  let escapes = 0;
  let caught = 0;
  let longest = 0;
  for (let i = 0; i < TRIES; i++) {
    if (one(escapes) === 'caught') {
      caught++;
      escapes = 0;
    } else {
      escapes++;
      longest = Math.max(longest, escapes);
    }
  }
  return { rate: caught / TRIES, longest };
}

const CASES: [Kind, number[], Record<Skill, [number, number]>][] = [
  ['normal', [0.2, 0.35, 0.7], { 上手: [0.92, 0.98], ふつう: [0.87, 0.98], 苦手: [0.56, 0.9] }],
  ['rare', [0.2, 0.7], { 上手: [0.81, 0.93], ふつう: [0.64, 0.89], 苦手: [0.3, 0.56] }],
  ['big', [0.85], { 上手: [0.77, 0.86], ふつう: [0.57, 0.68], 苦手: [0.23, 0.34] }],
];

describe('釣れる割合', () => {
  for (const [kind, strengths, ranges] of CASES) {
    for (const strength of strengths) {
      for (const skill of Object.keys(SKILLS) as Skill[]) {
        test(`${kind} 強さ ${strength}・${skill}`, () => {
          const [min, max] = ranges[skill];
          const { rate } = play(11, kind, strength, skill);
          expect(rate).toBeGreaterThanOrEqual(min);
          expect(rate).toBeLessThanOrEqual(max);
        });
      }
    }
  }

  test('苦手な人の大物でも、続けて逃げられるのは 12 回まで', () => {
    expect(play(11, 'big', 0.85, '苦手').longest).toBeLessThanOrEqual(12);
  });
});
