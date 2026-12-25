import { describe, expect, test } from 'vitest';
import type { PointerInput } from '../scenes/scene';
import { readFlick } from './flick';
import type { Finger, FlickDir } from './flick';

/** (x, y) は押した所 (100, 300) からの動き */
const ev = (kind: PointerInput['kind'], dx = 0, dy = 0, id = 1): PointerInput => ({ kind, x: 100 + dx, y: 300 + dy, id });

function feed(events: PointerInput[]) {
  let finger: Finger | null = null;
  const dirs: (FlickDir | null)[] = [];
  for (const e of events) {
    const r = readFlick(finger, e);
    finger = r.finger;
    dirs.push(r.dir);
  }
  return { finger, dirs };
}

describe('readFlick（指をはじいた向き）', () => {
  test('26 ドット動いた時点で 1 回と数える', () => {
    expect(feed([ev('down'), ev('move', -25), ev('move', -26)]).dirs).toEqual([null, null, 'left']);
  });

  test('縦と横の大きい方を向きにする', () => {
    expect(feed([ev('down'), ev('move', -20, -30)]).dirs[1]).toBe('up');
    expect(feed([ev('down'), ev('move', -30, 20)]).dirs[1]).toBe('left');
    expect(feed([ev('down'), ev('move', 0, 26)]).dirs[1]).toBe('down');
  });

  test('右へはじいても向きは出ず、その指はもう数えない', () => {
    expect(feed([ev('down'), ev('move', 30), ev('move', -40)]).dirs).toEqual([null, null, null]);
  });

  test('離すまで 1 回だけ', () => {
    const events = [ev('down'), ev('move', -30), ev('move'), ev('move', -30)];
    expect(feed(events).dirs).toEqual([null, 'left', null, null]);
    expect(feed([...events, ev('up'), ev('down'), ev('move', -30)]).dirs.at(-1)).toBe('left');
  });

  test('先に触れた 1 本だけを見る', () => {
    const first = feed([ev('down')]).finger;
    for (const e of [ev('down', 0, 0, 2), ev('move', -40, 0, 2), ev('up', 0, 0, 2)]) {
      const r = readFlick(first, e);
      expect(r).toEqual({ finger: first, dir: null });
    }
  });

  test('cancel でも離したことになる', () => {
    expect(feed([ev('down'), ev('cancel')]).finger).toBeNull();
  });

  test('押していない指の move は無視', () => {
    expect(readFlick(null, ev('move', -40))).toEqual({ finger: null, dir: null });
  });
});
