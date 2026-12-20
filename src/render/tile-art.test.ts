import { readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import worldJson from '../data/world.json';
import { loadWorld } from '../world/map';
import { cellLayers, shoreShape, type Layer } from './tile-art';

const land = (...cells: [number, number][]) => (dx: number, dy: number) => cells.some(([x, y]) => x === dx && y === dy);

describe('shoreShape', () => {
  test('まわりが全部水なら open', () => expect(shoreShape('nw', land())).toBe('open'));
  test('nw: 北が陸なら h、西が陸なら v、両方なら outer', () => {
    expect(shoreShape('nw', land([0, -1]))).toBe('h');
    expect(shoreShape('nw', land([-1, 0]))).toBe('v');
    expect(shoreShape('nw', land([0, -1], [-1, 0]))).toBe('outer');
  });
  test('nw: 斜め（北西）だけが陸なら inner', () => expect(shoreShape('nw', land([-1, -1]))).toBe('inner'));
  test('se は南と東と南東を見る', () => {
    expect(shoreShape('se', land([0, 1]))).toBe('h');
    expect(shoreShape('se', land([1, 0]))).toBe('v');
    expect(shoreShape('se', land([1, 1]))).toBe('inner');
    expect(shoreShape('se', land([0, -1]))).toBe('open');
  });
  test('ne は北と東と北東、sw は南と西と南西を見る', () => {
    expect(shoreShape('ne', land([0, -1]))).toBe('h');
    expect(shoreShape('ne', land([1, 0]))).toBe('v');
    expect(shoreShape('ne', land([1, -1]))).toBe('inner');
    expect(shoreShape('sw', land([0, 1], [-1, 0]))).toBe('outer');
    expect(shoreShape('sw', land([-1, 1]))).toBe('inner');
  });
  test('4 つの角のどの組み合わせでも、必ず 5 つのどれかに決まる', () => {
    const shapes = new Set(['open', 'h', 'v', 'outer', 'inner']);
    for (const q of ['nw', 'ne', 'sw', 'se'] as const) {
      for (let bits = 0; bits < 8; bits++) {
        const cells: [number, number][] = [];
        const sx = q.endsWith('w') ? -1 : 1;
        const sy = q.startsWith('n') ? -1 : 1;
        if (bits & 1) cells.push([0, sy]);
        if (bits & 2) cells.push([sx, 0]);
        if (bits & 4) cells.push([sx, sy]);
        expect(shapes.has(shoreShape(q, land(...cells))), `${q} ${bits}`).toBe(true);
      }
    }
  });
});

const arts = (layers: Layer[]) => layers.map((l) => (l.quarter ? `${l.art}:${l.quarter}` : l.art));

describe('cellLayers', () => {
  const world = (terrain: string[], area: string) => loadWorld({ terrain, areas: terrain.map((r) => area.repeat(r.length)) });

  test('まわりが水の深い水は、水の絵 1 枚だけ', () => {
    const m = world(['www', 'www', 'www'], '1');
    expect(cellLayers(m, 1, 1, false)).toEqual([{ art: 'water_deep_fresh' }]);
  });
  test('北が草の岸の水は、水の上に nw・ne が h の岸の絵（open の 8×8 は描かない）', () => {
    const m = world(['...', '~~~', '~~~'], '1');
    expect(arts(cellLayers(m, 1, 1, false))).toEqual(['water_shore_fresh', 'shore_grass_h:nw', 'shore_grass_h:ne']);
  });
  test('斜め（北西）だけが陸なら、nw だけ inner', () => {
    const m = world(['.~~', '~~~', '~~~'], '1');
    expect(arts(cellLayers(m, 1, 1, false))).toEqual(['water_shore_fresh', 'shore_grass_inner:nw']);
  });
  test('地図の端は陸として扱う（左上の角の水は nw が outer。範囲の外を読んでも例外にならない）', () => {
    const m = world(['~~', '~~'], '1');
    expect(arts(cellLayers(m, 0, 0, false))).toEqual([
      'water_shore_fresh', 'shore_grass_outer:nw', 'shore_grass_h:ne', 'shore_grass_v:sw',
    ]);
    expect(arts(cellLayers(m, 1, 1, false))).toEqual([
      'water_shore_fresh', 'shore_grass_v:ne', 'shore_grass_h:sw', 'shore_grass_outer:se',
    ]);
  });
  test('1 マスだけの水は 4 つとも outer', () => {
    const m = world(['...', '.~.', '...'], '1');
    expect(arts(cellLayers(m, 1, 1, false))).toEqual([
      'water_shore_fresh', 'shore_grass_outer:nw', 'shore_grass_outer:ne', 'shore_grass_outer:sw', 'shore_grass_outer:se',
    ]);
  });
  test('ひがたの水の岸は mud、いその水の岸は rock、すなはまは sand', () => {
    expect(arts(cellLayers(world(['...', '.v.', '...'], '5'), 1, 1, false))[1]).toBe('shore_mud_outer:nw');
    expect(arts(cellLayers(world(['...', '.w.', '...'], '6'), 1, 1, false))[1]).toBe('shore_rock_outer:nw');
    expect(arts(cellLayers(world(['...', '.~.', '...'], '4'), 1, 1, false))[1]).toBe('shore_sand_outer:nw');
  });
  test('海水の場所の水は salt、ただし流れ（川の水）は海の場所でも fresh', () => {
    expect(cellLayers(world(['www', 'www', 'www'], '4'), 1, 1, false)[0]).toEqual({ art: 'water_deep_salt' });
    expect(cellLayers(world(['rrr', 'rrr', 'rrr'], '6'), 1, 1, false)[0]).toEqual({ art: 'water_rock_salt' });
    expect(cellLayers(world(['ccc', 'ccc', 'ccc'], '4'), 1, 1, false)[0]).toEqual({ art: 'water_current_fresh' });
    expect(cellLayers(world(['ccc', 'ccc', 'ccc'], '2'), 1, 1, false)[0]).toEqual({ art: 'water_current_fresh' });
  });
  test('水の場所が決まっていない（0）水は fresh・grass', () => {
    const m = loadWorld({ terrain: ['...', '.~.', '...'], areas: ['000', '000', '000'] });
    expect(arts(cellLayers(m, 1, 1, false))[0]).toBe('water_shore_fresh');
    expect(arts(cellLayers(m, 1, 1, false))[1]).toBe('shore_grass_outer:nw');
  });

  describe('橋と門', () => {
    // 北と南が川、西と東が陸。まん中の列が橋（=）か門（g）
    const bridge = loadWorld({ terrain: ['.c.', '.=.', '.c.'], areas: ['020', '020', '020'] });
    const gate = loadWorld({ terrain: ['.c.', '.g.', '.c.'], areas: ['020', '020', '020'] });
    test('橋は、水の絵と岸の絵の上に bridge', () => {
      const l = arts(cellLayers(bridge, 1, 1, false));
      expect(l[0]).toBe('water_shore_fresh');
      expect(l.at(-1)).toBe('bridge');
    });
    test('閉じた門は bridge_broken、開いた門は bridge', () => {
      expect(arts(cellLayers(gate, 1, 1, false)).at(-1)).toBe('bridge_broken');
      expect(arts(cellLayers(gate, 1, 1, true)).at(-1)).toBe('bridge');
    });
    test('橋のマスの西と東の陸には、v の岸が付く（北と南の水は陸扱いにならない）', () => {
      const l = arts(cellLayers(bridge, 1, 1, false));
      expect(l).toContain('shore_grass_v:nw');
      expect(l).toContain('shore_grass_v:se');
      expect(l.some((a) => a.includes(':') && a.includes('_h:'))).toBe(false);
    });
    test('川の岸は、橋・門のマスを水として扱う（川の途中で切れない）', () => {
      // 橋の北の水 (1,0) の南は橋。陸とみなさないので、南側（sw・se）に h・outer の岸が付かない（西の陸の v だけ）
      const l = arts(cellLayers(bridge, 1, 0, false));
      expect(l).toContain('shore_grass_v:sw');
      expect(l).not.toContain('shore_grass_h:sw');
      expect(l).not.toContain('shore_grass_outer:sw');
      expect(l).not.toContain('shore_grass_h:se');
    });
    test('海水の場所の橋・門は、まわりの水が海水なら salt', () => {
      const m = loadWorld({ terrain: ['.~.', '.g.', '.~.'], areas: ['050', '050', '050'] });
      expect(arts(cellLayers(m, 1, 1, false))[0]).toBe('water_shore_salt');
    });
  });

  describe('陸', () => {
    const m = loadWorld({ terrain: ['.smkTPY', 'RHCX...'], areas: ['0000000', '0000000'] });
    const one = (x: number, y: number) => cellLayers(m, x, y, false);
    test('陸の文字はそれぞれの絵 1 枚', () => {
      expect([0, 1, 2, 3, 4, 5, 6].map((x) => one(x, 0))).toEqual([
        [{ art: 'plain' }], [{ art: 'sand' }], [{ art: 'mud' }], [{ art: 'rock_shore' }],
        [{ art: 'tree' }], [{ art: 'pine' }], [{ art: 'reeds' }],
      ]);
      expect([0, 1, 2, 3].map((x) => one(x, 1))).toEqual([
        [{ art: 'rock' }], [{ art: 'village' }], [{ art: 'cliff' }], [{ art: 'exit' }],
      ]);
    });
    test('範囲の外は空', () => {
      expect(cellLayers(m, -1, 0, false)).toEqual([]);
      expect(cellLayers(m, 0, 9, false)).toEqual([]);
    });
  });
});

describe('本物の world.json の絵', () => {
  const world = loadWorld(worldJson);
  const used = new Set<string>();
  for (const gate of [false, true]) {
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) for (const l of cellLayers(world, x, y, gate)) used.add(l.art);
    }
  }
  const exported = new Set(readdirSync('assets/tile').filter((f) => f.endsWith('.png')).map((f) => f.replace(/\.png$/, '')));

  test('地図が使う絵は全部 assets/tile に書き出してある（無いと、そのマスは仮の絵になる）', () => {
    for (const art of used) expect(exported.has(art), art).toBe(true);
  });
});
