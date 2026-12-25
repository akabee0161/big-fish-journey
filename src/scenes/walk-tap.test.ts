import { describe, expect, test } from 'vitest';
import type { Vec2 } from '../core/types';
import { AREA_ORDER, AREAS } from '../data/areas';
import worldJson from '../data/world.json';
import { CARPENTER_SPOTS } from '../game/journey';
import { TILE } from '../render/viewport';
import { isWalkable, loadWorld } from '../world/map';
import { SAIL_STOPS } from '../world/sail';
import { cellTarget, hitsPerson, missMark, tapTarget } from './walk-tap';

const map = loadWorld(worldJson);
const centre = (c: Vec2): Vec2 => ({ x: (c.x + 0.5) * TILE, y: (c.y + 0.5) * TILE });
/** 足もと（マスの下端の中央）から dx・dy の所 */
const fromFoot = (c: Vec2, dx: number, dy: number): Vec2 => ({ x: (c.x + 0.5) * TILE + dx, y: (c.y + 1) * TILE + dy });
const nobody = { carpenter: null, open: [], marked: null };
const everyone = { ...nobody, open: AREA_ORDER };
/** 絵の頭・胴・足 */
const BODY = [-26, -14, -3];
/** 左右と下、斜めのとなり（真上のマスは、人の頭が重なる） */
const BESIDE = [[-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1], [-1, -1], [1, -1]] as const;

describe('人の絵を押したか', () => {
  const cell = { x: 10, y: 10 };
  const hits = (dx: number, dy: number, marked = false) => hitsPerson(fromFoot(cell, dx, dy), cell, marked);

  test('絵の頭・胴・足を押せば当たる', () => {
    for (const dy of BODY) expect(hits(0, dy), `${dy}`).toBe(true);
  });
  test('左右 14・上 34・下 8 ドットまで', () => {
    expect([-15, -14, 14, 15].map((dx) => hits(dx, -10))).toEqual([false, true, true, false]);
    expect([-35, -34, 7, 8].map((dy) => hits(0, dy))).toEqual([false, true, true, false]);
  });
  test('となりのマスと、1 つ下のマスのまん中は当たらない', () => {
    for (const [dx, dy] of BESIDE) {
      expect(hitsPerson(centre({ x: cell.x + dx, y: cell.y + dy }), cell, true), `${dx},${dy}`).toBe(false);
    }
  });
  test('「!」のある間だけ、頭の上の「!」（マスの中心から上 42 ドットまで）も当たる', () => {
    const mark = { x: centre(cell).x, y: centre(cell).y - 42 };
    expect(hitsPerson(mark, cell, true)).toBe(true);
    expect(hitsPerson(mark, cell, false)).toBe(false);
    expect(hits(0, -51, true)).toBe(false);
  });
});

describe('押した所の意味', () => {
  test.each(AREA_ORDER)('%s の頼む人は、体を押すと話し、となりの歩けるマスのまん中を押すと歩く', (area) => {
    const { x, y } = AREAS[area].requester;
    for (const dy of BODY) expect(tapTarget(map, fromFoot({ x, y }, 0, dy), everyone), `${dy}`).toEqual({ kind: 'talk', area });
    let sides = 0;
    for (const [dx, dy] of BESIDE) {
      const cell = { x: x + dx, y: y + dy };
      if (!isWalkable(map, cell.x, cell.y, AREA_ORDER)) continue;
      expect(tapTarget(map, centre(cell), everyone), `${dx},${dy}`).toEqual({ kind: 'ground', cell });
      sides += 1;
    }
    expect(sides).toBeGreaterThan(0);
  });

  test('体が水に重なっていても、人が先', () => {
    const carpenter = { x: 21, y: 112 }; // 右どなりが川
    const tap = fromFoot(carpenter, 13, -10); // 川へはみ出した、絵の右の端
    expect(tapTarget(map, tap, nobody)?.kind).toBe('water');
    expect(tapTarget(map, tap, { ...nobody, carpenter })).toEqual({ kind: 'carpenter' });
  });

  test('大工は、いるときだけ押せる。「!」があれば頭の上も', () => {
    const carpenter = CARPENTER_SPOTS.brook!;
    const body = fromFoot(carpenter, 0, -10);
    const mark = fromFoot(carpenter, 0, -45);
    expect(tapTarget(map, body, { ...nobody, carpenter })).toEqual({ kind: 'carpenter' });
    expect(tapTarget(map, body, nobody)).toEqual({ kind: 'ground', cell: carpenter });
    expect(tapTarget(map, mark, { ...nobody, carpenter, marked: carpenter })).toEqual({ kind: 'carpenter' });
    expect(tapTarget(map, mark, { ...nobody, carpenter })?.kind).not.toBe('carpenter');
    expect(tapTarget(map, mark, { ...nobody, carpenter, marked: { x: 0, y: 0 } })?.kind).not.toBe('carpenter');
  });

  test('まだ開いていない場所の頼む人は押せない', () => {
    const { x, y } = AREAS.brook.requester;
    expect(tapTarget(map, fromFoot({ x, y }, 0, -3), { ...nobody, open: ['pond'] })).toEqual({ kind: 'ground', cell: { x, y } });
  });

  test('船は、いちばん先に見る', () => {
    const stop = SAIL_STOPS[1]!;
    const ship = { x: stop.dock.x, y: stop.dock.y - 2 }; // 船首
    expect(tapTarget(map, centre(ship), { ...everyone, carpenter: ship })).toEqual({ kind: 'board', stop, ship });
  });

  test('水・地面・通れないマス（歩ける所まで近づく）と、地図の外', () => {
    const { bigSpot } = AREAS.pond;
    expect(tapTarget(map, centre(bigSpot), everyone)).toEqual({ kind: 'water', cell: bigSpot });
    expect(tapTarget(map, centre({ x: 0, y: 98 }), everyone)).toEqual({ kind: 'ground', cell: { x: 0, y: 98 } });
    expect(tapTarget(map, { x: -1, y: 5 }, everyone)).toBeNull();
    expect(tapTarget(map, { x: 5, y: map.height * TILE }, everyone)).toBeNull();
  });

  test('cellTarget は、人と船を見ずに水か地面を返す', () => {
    const { x, y } = AREAS.pond.requester;
    expect(cellTarget(map, centre({ x, y }))).toEqual({ kind: 'ground', cell: { x, y } });
    expect(cellTarget(map, centre(AREAS.pond.bigSpot))).toEqual({ kind: 'water', cell: AREAS.pond.bigSpot });
    expect(cellTarget(map, { x: -1, y: 5 })).toBeNull();
  });
});

test('「×」は、投げられない水を押したときだけ出す', () => {
  const cell = { x: 1, y: 1 };
  expect(missMark({ kind: 'cast', stand: cell, target: cell })).toBe(false);
  expect(missMark({ kind: 'walk', to: cell })).toBe(true);
  expect(missMark(null)).toBe(true);
});
