import { describe, expect, test } from 'vitest';
import { AREA_ORDER, AREAS } from '../data/areas';
import { FISH } from '../data/fish';
import worldJson from '../data/world.json';
import { nearestWalkable, reachable } from './path';
import { reachableBySea } from './sail';
import { CAST_RANGE, findCastSpot } from './cast';
import { START_POS, isWalkable, loadWorld } from './map';
import type { AreaId, SpotKind, Vec2 } from '../core/types';
import { CARPENTER_SPOTS, prevArea } from '../game/journey';

describe('loadWorld（小さなマップ）', () => {
  const small = loadWorld({ terrain: ['.s=', 'T~w', 'vrc', 'HRg'], areas: ['001', '000', '222', '003'] });

  test('文字が正しい Tile になる', () => {
    expect(small.width).toBe(3);
    expect(small.height).toBe(4);
    expect(small.tile(0, 0)).toEqual({ kind: 'ground', area: null });
    expect(small.tile(1, 0)).toEqual({ kind: 'sand', area: null });
    expect(small.tile(2, 0)).toEqual({ kind: 'bridge', area: 'pond' });
    expect(small.tile(0, 1)).toEqual({ kind: 'block', area: null });
    expect(small.tile(1, 1)).toEqual({ kind: 'water', spot: 'shore', area: null });
    expect(small.tile(2, 1)).toEqual({ kind: 'water', spot: 'deep', area: null });
    expect(small.tile(0, 2)).toEqual({ kind: 'water', spot: 'weed', area: 'brook' });
    expect(small.tile(1, 2)).toEqual({ kind: 'water', spot: 'rock', area: 'brook' });
    expect(small.tile(2, 2)).toEqual({ kind: 'water', spot: 'current', area: 'brook' });
    expect(small.tile(0, 3)).toEqual({ kind: 'block', area: null });
    expect(small.tile(1, 3)).toEqual({ kind: 'block', area: null });
    expect(small.tile(2, 3)).toEqual({ kind: 'gate', area: 'stream' });
  });

  test('範囲の外は null', () => {
    expect(small.tile(-1, 0)).toBeNull();
    expect(small.tile(3, 0)).toBeNull();
    expect(small.tile(0, 4)).toBeNull();
  });

  test('行の長さが違うと、行と列を含む Error', () => {
    expect(() => loadWorld({ terrain: ['...', '..'], areas: ['000', '000'] })).toThrowError(/2 行/);
  });

  test('知らない文字は、行と列を含む Error', () => {
    expect(() => loadWorld({ terrain: ['...', '.?.'], areas: ['000', '000'] })).toThrowError(/2 行.*2 列/s);
    expect(() => loadWorld({ terrain: ['...'], areas: ['0x0'] })).toThrowError(/1 行.*2 列/s);
  });

  test('場所の文字は 1〜9 と a（しんかい）。知らない文字は Error', () => {
    expect(loadWorld({ terrain: ['~'], areas: ['9'] }).tile(0, 0)?.area).toBe('coral');
    expect(loadWorld({ terrain: ['w'], areas: ['a'] }).tile(0, 0)?.area).toBe('deep');
    expect(() => loadWorld({ terrain: ['~'], areas: ['b'] })).toThrowError(/1 行.*1 列/s);
  });

  test('場所の数字が無い門は Error', () => {
    expect(() => loadWorld({ terrain: ['.g.'], areas: ['000'] })).toThrowError(/1 行.*2 列/s);
  });

  test('terrain と areas の大きさが違うと Error', () => {
    expect(() => loadWorld({ terrain: ['...'], areas: ['00'] })).toThrowError();
  });
});

describe('loadWorld（足した地形の文字）', () => {
  const m = loadWorld({ terrain: ['PYCmk'], areas: ['00000'] });
  test('P Y C は歩けない block、m k は歩ける ground', () => {
    for (const [i, kind] of [[0, 'block'], [1, 'block'], [2, 'block'], [3, 'ground'], [4, 'ground']] as const) {
      expect(m.tile(i, 0)).toEqual({ kind, area: null });
    }
    expect(isWalkable(m, 3, 0, [])).toBe(true);
    expect(isWalkable(m, 4, 0, [])).toBe(true);
    for (const i of [0, 1, 2]) expect(isWalkable(m, i, 0, [])).toBe(false);
  });
  test('glyph で絵を描き分けられる', () => {
    expect(m.glyph(3, 0)).toBe('m');
    expect(m.glyph(4, 0)).toBe('k');
  });
});

test('ヤシの木 L は歩けない', () => {
  const m = loadWorld({ terrain: ['sLs'], areas: ['000'] });
  expect(m.tile(1, 0)).toEqual({ kind: 'block', area: null });
  expect(isWalkable(m, 1, 0, [])).toBe(false);
});

test('q と d は歩ける。B は歩けない', () => {
  const m = loadWorld({ terrain: ['qdB'], areas: ['000'] });
  expect([0, 1, 2].map((x) => isWalkable(m, x, 0, []))).toEqual([true, true, false]);
});

describe('isWalkable', () => {
  const m = loadWorld({ terrain: ['.s=g~T'], areas: ['000200'] });
  test('地面・砂・橋は歩ける。水・壁は歩けない', () => {
    expect(isWalkable(m, 0, 0, [])).toBe(true);
    expect(isWalkable(m, 1, 0, [])).toBe(true);
    expect(isWalkable(m, 2, 0, [])).toBe(true);
    expect(isWalkable(m, 4, 0, [])).toBe(false);
    expect(isWalkable(m, 5, 0, [])).toBe(false);
    expect(isWalkable(m, 9, 9, [])).toBe(false);
  });
  test('門は、その場所が開くまで通れない', () => {
    expect(isWalkable(m, 3, 0, [])).toBe(false);
    expect(isWalkable(m, 3, 0, ['pond'])).toBe(true);
  });
});

describe('本物の world.json', () => {
  const world = loadWorld(worldJson);
  const allCells = () => {
    const out: { x: number; y: number }[] = [];
    for (let y = 0; y < world.height; y++) for (let x = 0; x < world.width; x++) out.push({ x, y });
    return out;
  };
  const waterOf = (area: string) =>
    allCells().filter((c) => {
      const t = world.tile(c.x, c.y)!;
      return t.kind === 'water' && t.area === area;
    });

  const keyOf = (c: { x: number; y: number }) => c.y * world.width + c.x;
  /** 立てるマスのどれかから投げられるマス（全部の水のマスと比べるより速い） */
  const castableFrom = (stands: Iterable<number>): Set<number> => {
    const out = new Set<number>();
    for (const k of stands) {
      const x = k % world.width;
      const y = Math.floor(k / world.width);
      for (let dy = -CAST_RANGE; dy <= CAST_RANGE; dy++) {
        for (let dx = -CAST_RANGE; dx <= CAST_RANGE; dx++) {
          if (Math.hypot(dx, dy) <= CAST_RANGE && world.tile(x + dx, y + dy)) out.add(keyOf({ x: x + dx, y: y + dy }));
        }
      }
    }
    return out;
  };
  /** はじめの n か所の大物を見せた記録 */
  const bigsOf = (n: number) => AREA_ORDER.slice(0, n);

  test('全部の水のマスに場所がある', () => {
    for (const c of allCells()) {
      const t = world.tile(c.x, c.y)!;
      if (t.kind === 'water') expect(t.area, `${c.x},${c.y}`).not.toBeNull();
    }
  });

  test('場所ごとの魚が使う位置の種類は、その場所の水にそろっている', () => {
    for (const area of AREA_ORDER) {
      const wanted = new Set<SpotKind>();
      for (const f of FISH.filter((x) => x.area === area)) {
        for (const [k, w] of Object.entries(f.weights)) if ((w ?? 0) > 0) wanted.add(k as SpotKind);
      }
      const present = new Set(waterOf(area).map((c) => (world.tile(c.x, c.y) as { spot: SpotKind }).spot));
      expect(wanted.size, area).toBeGreaterThanOrEqual(2);
      for (const k of wanted) expect(present.has(k), `${area} に ${k} の水が無い`).toBe(true);
    }
  });

  test('bigSpot はその場所の水のマス、requester は歩けるマス', () => {
    for (const area of AREA_ORDER) {
      const a = AREAS[area];
      const t = world.tile(a.bigSpot.x, a.bigSpot.y);
      expect(t?.kind, `${area} bigSpot`).toBe('water');
      expect(t?.area, `${area} bigSpot`).toBe(area);
      expect(isWalkable(world, a.requester.x, a.requester.y, AREA_ORDER), `${area} requester`).toBe(true);
    }
  });

  test('淡水の水は、上から けいりゅう・かわ・ぬま の順に並ぶ（川の流れの順）', () => {
    const top = (area: string) => Math.min(...waterOf(area).map((c) => c.y));
    const bottom = (area: string) => Math.max(...waterOf(area).map((c) => c.y));
    expect(bottom('stream')).toBeLessThan(top('brook'));
    expect(bottom('brook')).toBeLessThan(top('pond'));
  });

  test('開始位置は、いちばん最初に開く場所（ぬま）の側にある', () => {
    const pondYs = waterOf('pond').map((c) => c.y);
    expect(START_POS.y).toBeGreaterThanOrEqual(Math.min(...pondYs) - 8);
    expect(START_POS.y).toBeLessThanOrEqual(Math.max(...pondYs) + 8);
  });

  test('START_POS は歩けるマス', () => {
    expect(isWalkable(world, START_POS.x, START_POS.y, [])).toBe(true);
  });

  test('開く順に場所を開くと、開いた場所だけ投げられ・頼む人に行け、開いた時点で bigSpot にも投げられる（M9）', () => {
    for (let k = 1; k <= AREA_ORDER.length; k++) {
      const cells = reachableBySea(world, bigsOf(k - 1));
      const castable = castableFrom(cells);
      for (let i = 0; i < AREA_ORDER.length; i++) {
        const area = AREA_ORDER[i]!;
        const water = waterOf(area).filter((c) => castable.has(keyOf(c))).length;
        const reach = cells.has(keyOf(AREAS[area].requester));
        if (i < k) {
          expect(water, `${area} が開いているのに投げられない（開いた数 ${k}）`).toBeGreaterThan(0);
          expect(reach, `${area} の頼む人に行けない（開いた数 ${k}）`).toBe(true);
          expect(castable.has(keyOf(AREAS[area].bigSpot)), `${area} の bigSpot に投げられない（開いた数 ${k}）`).toBe(true);
        } else {
          expect(water, `${area} がまだ閉じているのに投げられる（開いた数 ${k}）`).toBe(0);
          expect(reach, `${area} の頼む人に行ける（開いた数 ${k}）`).toBe(false);
        }
      }
    }
  });

  test('陸と、船で行く 3 か所は、どれも歩いてつながらず、ほかの所の水には 1 つも届かない', () => {
    const shown = bigsOf(AREA_ORDER.length);
    const bySea = ['offshore', 'coral', 'deep'] as const;
    const from = {
      land: reachable(world, START_POS, shown),
      offshore: reachable(world, AREAS.offshore.requester, shown),
      coral: reachable(world, AREAS.coral.requester, shown),
      deep: reachable(world, AREAS.deep.requester, shown),
    };
    for (const [here, cells] of Object.entries(from)) {
      const castable = castableFrom(cells.keys());
      for (const area of bySea) {
        if (area === here) continue;
        expect(cells.has(keyOf(AREAS[area].requester)), `${here} から ${area}`).toBe(false);
        expect(waterOf(area).filter((c) => castable.has(keyOf(c))), `${here} から ${area} の水`).toEqual([]);
      }
      if (here !== 'land') expect(cells.has(keyOf(START_POS)), here).toBe(false);
    }
  });

  test('さんごのうみ は、投げて届く水が、岸・岩・深い のどれも 20 マス以上ある', () => {
    const castable = castableFrom(reachable(world, AREAS.coral.requester, bigsOf(AREA_ORDER.length)).keys());
    const count = { shore: 0, rock: 0, deep: 0 } as Record<SpotKind, number>;
    for (const c of waterOf('coral')) if (castable.has(keyOf(c))) count[(world.tile(c.x, c.y) as { spot: SpotKind }).spot]++;
    for (const spot of ['shore', 'rock', 'deep'] as const) expect(count[spot], spot).toBeGreaterThanOrEqual(20);
  });

  test('しんかい は、投げて届く水が、深い・岩 のどちらも 40 マス以上ある', () => {
    const castable = castableFrom(reachable(world, AREAS.deep.requester, bigsOf(AREA_ORDER.length)).keys());
    const count = { rock: 0, deep: 0 } as Record<SpotKind, number>;
    for (const c of waterOf('deep')) if (castable.has(keyOf(c))) count[(world.tile(c.x, c.y) as { spot: SpotKind }).spot]++;
    for (const spot of ['rock', 'deep'] as const) expect(count[spot], spot).toBeGreaterThanOrEqual(40);
  });

  test('場所の水には、その場所の魚が使わない種類の水が無い', () => {
    for (const area of AREA_ORDER) {
      const wanted = new Set<SpotKind>();
      for (const f of FISH.filter((x) => x.area === area)) {
        for (const [k, w] of Object.entries(f.weights)) if ((w ?? 0) > 0) wanted.add(k as SpotKind);
      }
      for (const c of waterOf(area)) {
        const spot = (world.tile(c.x, c.y) as { spot: SpotKind }).spot;
        expect(wanted.has(spot), `${area} の ${c.x},${c.y} に使われない ${spot}`).toBe(true);
      }
    }
  });

  test('橋と門は、北と南か西と東の両側が水', () => {
    const water = (x: number, y: number) => world.tile(x, y)?.kind === 'water';
    for (const c of allCells().filter((c) => ['=', 'g'].includes(world.glyph(c.x, c.y)))) {
      const ns = water(c.x, c.y - 1) && water(c.x, c.y + 1);
      const we = water(c.x - 1, c.y) && water(c.x + 1, c.y);
      expect(ns || we, `${c.x},${c.y}`).toBe(true);
    }
  });

  test('地図の大きさは 84×177（下の 44 行は船で行く場所）', () => {
    expect([world.width, world.height]).toEqual([84, 177]);
  });

  test('船には歩いて行けず、投げることもできない', () => {
    const all = AREA_ORDER;
    expect(world.glyph(71, 120)).toBe('B');
    expect(isWalkable(world, 71, 120, all)).toBe(false);
    expect(findCastSpot(world, START_POS, { x: 71, y: 120 }, all)).toBeNull();
    // みなと の船のどのマスを押しても、そばの桟橋か岸壁まで歩く
    for (const c of allCells().filter((c) => world.glyph(c.x, c.y) === 'B' && world.tile(c.x, c.y)?.area === 'port')) {
      const near = nearestWalkable(world, START_POS, c, all);
      expect(near && world.glyph(near.x, near.y), `${c.x},${c.y}`).toMatch(/^[dq]$/);
    }
  });

  test('みなと の大物には、桟橋の上から投げる', () => {
    const all = AREA_ORDER;
    const plan = findCastSpot(world, START_POS, AREAS.port.bigSpot, all);
    if (plan?.kind !== 'cast') throw new Error('みなと の bigSpot に投げられない');
    expect(world.glyph(plan.stand.x, plan.stand.y)).toBe('d');
  });

  test.each(Object.entries(CARPENTER_SPOTS) as [AreaId, Vec2][])('%s の橋の大工は、そばまで行けて、道をふさがない', (area, at) => {
    const shown = bigsOf(AREA_ORDER.indexOf(area) - 1); // 1 つ前の場所まで開いている
    expect(isWalkable(world, at.x, at.y, shown)).toBe(true);
    const cells = reachable(world, START_POS, shown);
    const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => cells.has(keyOf({ x: at.x + dx!, y: at.y + dy! })));
    expect(beside.length).toBeGreaterThan(0);

    const blocked: typeof world = { ...world, tile: (x, y) => (x === at.x && y === at.y ? { kind: 'block', area: null } : world.tile(x, y)) };
    const far = reachable(blocked, START_POS, [...shown, prevArea(area)!]);
    expect(far.has(keyOf(AREAS[area].requester))).toBe(true);

    const gates = allCells().filter((c) => world.tile(c.x, c.y)!.kind === 'gate' && world.tile(c.x, c.y)!.area === area);
    expect(gates.length).toBeGreaterThan(0);
    for (const g of gates) expect(Math.max(Math.abs(g.x - at.x), Math.abs(g.y - at.y)), `${g.x},${g.y}`).toBeGreaterThanOrEqual(2);
  });

  test('CAST_RANGE は 5', () => {
    expect(CAST_RANGE).toBe(5);
  });
});
