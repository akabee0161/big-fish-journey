import { describe, expect, test } from 'vitest';
import type { AreaId, Vec2 } from '../core/types';
import { AREA_ORDER } from '../data/areas';
import worldJson from '../data/world.json';
import { isWalkable, loadWorld } from '../world/map';
import { CARPENTER_SPOTS } from './journey';
import { menderBridge, sendMender, startMender, stepMender, type Mender } from './mender';

const map = loadWorld(worldJson);
const before = (area: AreaId) => AREA_ORDER.slice(0, AREA_ORDER.indexOf(area));
const always = () => true;
const never = () => false;
/** area の橋を直した直後に、次の橋へ送り出した大工 */
const sent = (area: AreaId): Mender => sendMender({ ...startMender([]), bridge: area, pos: CARPENTER_SPOTS[area]! }, map, before(area));
const last = (m: Mender) => m.path[m.path.length - 1];

/** 道に沿って d マス進んだ位置 */
function along(from: Vec2, path: readonly Vec2[], d: number): Vec2 {
  const cells = [from, ...path];
  const i = Math.min(Math.floor(d), path.length);
  const a = cells[i]!;
  const b = cells[i + 1] ?? a;
  return { x: a.x + (b.x - a.x) * (d - i), y: a.y + (b.y - a.y) * (d - i) };
}

describe('大工のいる橋', () => {
  test('まだ開いていない最初の橋。橋が全部開いたら、ずっと みなと の橋', () => {
    expect(menderBridge([])).toBe('brook');
    expect(menderBridge(before('port'))).toBe('port');
    expect(menderBridge(AREA_ORDER)).toBe('port');
  });

  test('始まりは、橋のマスに正面を向いて立つ', () => {
    expect(startMender([])).toEqual({ bridge: 'brook', pos: CARPENTER_SPOTS.brook, path: [], dir: 'down' });
  });
});

describe('次の橋へ送り出す', () => {
  test.each([
    ['brook', 'stream', 50], ['stream', 'beach', 102], ['beach', 'tideflat', 14], ['tideflat', 'rocky', 15], ['rocky', 'port', 31],
  ] as const)('%s を直したら %s の橋まで %i マス歩く', (from, to, length) => {
    const m = sent(from);
    expect(m.bridge).toBe(to);
    expect(m.pos).toEqual(CARPENTER_SPOTS[from]);
    expect(last(m)).toEqual(CARPENTER_SPOTS[to]);
    expect(m.path).toHaveLength(length);
  });

  test('みなと の橋を直した後は変わらない', () => {
    const m = startMender(before('rocky'));
    expect(m.bridge).toBe('port');
    expect(sendMender(m, map, before('port'))).toBe(m);
  });

  test('歩いている途中で呼び直しても、同じ橋なら同じ状態', () => {
    const m = stepMender(sent('brook'), 3.4, always);
    expect(sendMender(m, map, before('brook'))).toBe(m);
  });

  test.each([3, 3.4, 3.6])('%f マス歩いた所で向かう橋が変わったら、通れるマスだけを通る道に付け直す', (d) => {
    const shown = before('beach');
    const m = stepMender(sent('brook'), d, always);
    const next = sendMender(m, map, shown);
    expect(next.bridge).toBe('tideflat');
    expect(next.pos).toEqual(m.pos);
    expect(last(next)).toEqual(CARPENTER_SPOTS.tideflat);
    let at = next.pos;
    next.path.forEach((c, i) => {
      expect(isWalkable(map, c.x, c.y, shown), `${c.x},${c.y}`).toBe(true);
      const gap = Math.abs(c.x - at.x) + Math.abs(c.y - at.y);
      expect(gap).toBeGreaterThan(0);
      expect(gap).toBeLessThanOrEqual(1);
      if (i > 0) expect(gap).toBe(1);
      at = c;
    });
  });

  test('道が無ければ、着いたことにする', () => {
    const adrift: Mender = { bridge: 'port', pos: { x: 0, y: 0 }, path: [], dir: 'left' };
    expect(isWalkable(map, 0, 0, [])).toBe(false);
    expect(sendMender(adrift, map, [])).toEqual(startMender([]));
  });
});

describe('歩く', () => {
  test.each([0.07, 1, 2.7])('1 回に %f マス進んでも、道を外れず、歩き切るまで着かない', (dist) => {
    const start = sent('stream');
    let m = start;
    for (let d = dist; d < start.path.length - 1e-6; d += dist) {
      m = stepMender(m, dist, always);
      const want = along(start.pos, start.path, d);
      expect(m.pos.x).toBeCloseTo(want.x);
      expect(m.pos.y).toBeCloseTo(want.y);
      expect(m.path.length).toBeGreaterThan(0);
    }
    expect(stepMender(m, dist + 0.01, always)).toEqual({ bridge: 'beach', pos: CARPENTER_SPOTS.beach, path: [], dir: 'down' });
  });

  test('大工と次の橋の両方が画面の外なら着く。どちらかが画面の中なら歩き続ける', () => {
    const start = sent('brook');
    const goal = CARPENTER_SPOTS.stream!;
    const isGoal = (c: Vec2) => c.x === goal.x && c.y === goal.y;
    expect(stepMender(start, 0.1, isGoal).path.length).toBeGreaterThan(0);
    expect(stepMender(start, 0.1, (c) => !isGoal(c)).path.length).toBeGreaterThan(0);
    expect(stepMender(start, 0.1, never)).toEqual({ bridge: 'stream', pos: goal, path: [], dir: 'down' });
  });

  test('進む向きを向き、着いたら正面を向く', () => {
    const seen = new Set<string>();
    for (const area of ['brook', 'stream', 'beach', 'tideflat', 'rocky'] as const) {
      let m = sent(area);
      while (m.path.length > 0) {
        const next = stepMender(m, 0.5, always);
        const dx = next.pos.x - m.pos.x;
        const dy = next.pos.y - m.pos.y;
        if (next.path.length > 0) {
          expect(next.dir).toBe(dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up');
          seen.add(next.dir);
        } else {
          expect(next.dir).toBe('down');
        }
        m = next;
      }
    }
    expect(seen).toContain('up');
    expect(seen).toContain('right');
  });

  test('着いているときは何も変わらず、元の値は書き換えない', () => {
    const still = startMender([]);
    expect(stepMender(still, 1, never)).toBe(still);
    const m = sent('brook');
    const copy = structuredClone(m);
    stepMender(m, 2.7, always);
    sendMender(m, map, before('beach'));
    expect(m).toEqual(copy);
  });
});
