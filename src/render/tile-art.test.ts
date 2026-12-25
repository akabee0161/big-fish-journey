import { readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import worldJson from '../data/world.json';
import { loadWorld } from '../world/map';
import { REGIONS, regionMap } from '../world/regions';
import { cliffPart, groundAt, hash, isSalt, isShipDeck, waterKind } from './field';
import { cellLayers, edgeShape, type Layer } from './tile-art';

const land = (...cells: [number, number][]) => (dx: number, dy: number) => cells.some(([x, y]) => x === dx && y === dy);

describe('edgeShape', () => {
  test('まわりが全部内側なら open', () => expect(edgeShape('nw', land())).toBe('open'));
  test('nw: 北が外なら h、西が外なら v、両方なら outer', () => {
    expect(edgeShape('nw', land([0, -1]))).toBe('h');
    expect(edgeShape('nw', land([-1, 0]))).toBe('v');
    expect(edgeShape('nw', land([0, -1], [-1, 0]))).toBe('outer');
  });
  test('nw: 斜め（北西）だけが外なら inner', () => expect(edgeShape('nw', land([-1, -1]))).toBe('inner'));
  test('se は南と東と南東を見る', () => {
    expect(edgeShape('se', land([0, 1]))).toBe('h');
    expect(edgeShape('se', land([1, 0]))).toBe('v');
    expect(edgeShape('se', land([1, 1]))).toBe('inner');
    expect(edgeShape('se', land([0, -1]))).toBe('open');
  });
  test('ne は北と東と北東、sw は南と西と南西を見る', () => {
    expect(edgeShape('ne', land([0, -1]))).toBe('h');
    expect(edgeShape('ne', land([1, 0]))).toBe('v');
    expect(edgeShape('ne', land([1, -1]))).toBe('inner');
    expect(edgeShape('sw', land([0, 1], [-1, 0]))).toBe('outer');
    expect(edgeShape('sw', land([-1, 1]))).toBe('inner');
  });
});

/** 6×10 マスの大きな船。船首の両端は水 */
const SHIP = ['wwwwwwww', 'wwBBBBww', ...Array.from({ length: 8 }, () => 'wBddddBw'), 'wBBBBBBw', 'wwwwwwww'];

/** 描き違いの番号を # にした名前 */
const arts = (layers: Layer[]) => layers.map((l) => l.art.replace(/_\d$/, '_#') + (l.quarter ? `:${l.quarter}` : ''));
const world = (terrain: string[], area: string) => loadWorld({ terrain, areas: terrain.map((r) => area.repeat(r.length)) });

test('hash は決まった 0 以上の整数（絵の選び方が変わらないことの見張り）', () => {
  expect(hash(1, 2, 3)).toBe(hash(1, 2, 3));
  expect(hash(1, 2, 3)).not.toBe(hash(2, 1, 3));
  for (let i = 0; i < 200; i++) expect(Number.isInteger(hash(i, 7)) && hash(i, 7) >= 0).toBe(true);
});

describe('水', () => {
  test('まわりが同じ水なら、水の絵 1 枚だけ', () => {
    expect(arts(cellLayers(world(['www', 'www', 'www'], '1'), 1, 1, false))).toEqual(['water_deep_fresh_#']);
  });
  test('投げる位置の種類（岸・深い・草・流れ）と、淡水・海水で、違う絵になる', () => {
    const base = (g: string, area: string) => arts(cellLayers(world([g.repeat(3), g.repeat(3), g.repeat(3)], area), 1, 1, false))[0];
    expect(['~', 'w', 'v', 'c'].map((g) => base(g, '1'))).toEqual(['water_shore_fresh_#', 'water_deep_fresh_#', 'water_weed_fresh_#', 'water_current_#']);
    expect(['~', 'w', 'v'].map((g) => base(g, '5'))).toEqual(['water_shore_salt_#', 'water_deep_salt_#', 'water_weed_salt_#']);
  });
  test('川から続く流れは、海の場所でも淡水', () => {
    const m = world(['ccc', 'ccc', 'ccc'], '4');
    expect(isSalt(m, 1, 1)).toBe(false);
  });
  test('海の場所の流れは、陸の川とつながらなければ海水の色', () => {
    const m = world(['wcw', 'wcw', 'wcw'], '6');
    expect(isSalt(m, 1, 1)).toBe(true);
    expect(arts(cellLayers(m, 1, 1, false))).toEqual(['water_current_salt_#']);
    // すなはま・ひがた の流れは、海へ注ぐ川の水
    for (const area of ['4', '5']) expect(arts(cellLayers(world(['wcw', 'wcw', 'wcw'], area), 1, 1, false))[0]).toBe('water_current_#');
    // 深い所の側に、流れとのふちが出る
    expect(arts(cellLayers(m, 0, 1, false))).toContain('water_current_salt_#:ne');
  });
  test('北が浅いと、深い方のマスの北側に、浅い水と深い水のふちを重ねる', () => {
    const m = world(['~~~', 'www', 'www'], '1');
    expect(arts(cellLayers(m, 1, 1, false))).toEqual([
      'water_deep_fresh_#', 'water_shore_fresh_#:nw', 'edge_deep_fresh_h:nw', 'water_shore_fresh_#:ne', 'edge_deep_fresh_h:ne',
    ]);
    expect(arts(cellLayers(m, 1, 0, false)).some((a) => a.startsWith('edge_'))).toBe(false); // 浅い方には描かない
  });
  test('角で 2 種類の浅い水に接したら、深い方の種類を下に敷く', () => {
    const l = arts(cellLayers(world(['~~~', 'vww', 'www'], '1'), 1, 1, false));
    expect(l.slice(1, 3)).toEqual(['water_weed_fresh_#:nw', 'edge_deep_fresh_outer:nw']);
  });
  test('岩・橋・門のマスの水は、まわりの多い種類に合わせる。同じ数なら深い方', () => {
    expect(waterKind(world(['ccc', 'crc', 'c~c'], '3'), 1, 1)).toBe('current');
    expect(waterKind(world(['~w~', '~rw', '~~~'], '6'), 1, 1)).toBe('deep');
    expect(waterKind(world(['...', '.r.', '...'], '6'), 1, 1)).toBe('deep');
  });
  test('となりに水が無い桟橋・船は、つながった全体を囲む水のうち多い種類に合わせる', () => {
    const shallow = world(['~~~~~~~', '~ddBBBw', '~ddBBBw', '~ddBBBw', '~~~~~~~'], '9');
    expect(waterKind(shallow, 2, 2)).toBe('shore');
    expect(waterKind(shallow, 3, 2)).toBe('shore');
    expect(waterKind(shallow, 5, 2)).toBe('deep'); // 深い水のとなりは、そちらに合わせる
    const harbor = world(['~~~~~~~', 'wddBBBw', 'wddBBBw', 'wddBBBw', 'wwwwwww'], '7');
    expect(waterKind(harbor, 2, 2)).toBe('deep');
    // 陸ごしの水は見ない
    expect(waterKind(world(['~~~~~', 'sssss', 'ssdss', 'sssss', '~~~~~'], '9'), 2, 2)).toBe('deep');
  });
  test('さんごのうみ の桟橋は、どのマスも浅い水の上にある', () => {
    const real = loadWorld(worldJson);
    const r = REGIONS[2]!;
    const m = regionMap(real, r);
    let count = 0;
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      if (m.glyph(x, y) !== 'd') continue;
      count++;
      expect(waterKind(m, x, y), `${x},${y}`).toBe('shore');
    }
    expect(count).toBeGreaterThan(0);
  });
});

describe('さんごのうみ のサンゴ', () => {
  const reef = (area: string) => world(['wwwww', 'wrrrw', 'wrrrw', 'wrrrw', 'wwwww'], area);
  test('サンゴのマスは、広がりの内側でも浅い水で、いちばん上にサンゴを 1 枚置く', () => {
    const m = reef('9');
    for (let y = 1; y <= 3; y++) for (let x = 1; x <= 3; x++) {
      expect(waterKind(m, x, y), `${x},${y}`).toBe('shore');
      const l = arts(cellLayers(m, x, y, false));
      expect(l[0], `${x},${y}`).toBe('water_shore_salt_#');
      expect(l.at(-1), `${x},${y}`).toBe('coral_#');
      expect(l.filter((a) => a.startsWith('coral_'))).toHaveLength(1);
    }
  });
  test('サンゴは 5 種類をどれも使う', () => {
    const m = world(Array.from({ length: 12 }, () => 'r'.repeat(12)), '9');
    const used = new Set<string>();
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) used.add(cellLayers(m, x, y, false).at(-1)!.art);
    expect([...used].sort()).toEqual(['coral_0', 'coral_1', 'coral_2', 'coral_3', 'coral_4']);
  });
  test('ほかの場所の岩には、サンゴを置かない', () => {
    for (const area of ['1', '2', '3', '4', '5', '6', '7', '8']) {
      const m = reef(area);
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
        expect(cellLayers(m, x, y, false).some((l) => l.art.startsWith('coral_')), `${area} ${x},${y}`).toBe(false);
      }
    }
  });
});

describe('しんかい の暗い水と岩山', () => {
  const ridge = (area: string) => world(['wwwww', 'wrrrw', 'wrrrw', 'wrrrw', 'wwwww'], area);
  test('どのマスも 1 枚目は暗い水。岩山のマスは、広がりの内側でも、いちばん上に岩山を 1 枚置く', () => {
    const m = ridge('a');
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      const l = arts(cellLayers(m, x, y, false));
      expect(l[0], `${x},${y}`).toBe('water_deep_abyss_#');
      const rock = x >= 1 && x <= 3 && y >= 1 && y <= 3;
      expect(l.filter((a) => a.startsWith('seamount_')), `${x},${y}`).toEqual(rock ? ['seamount_#'] : []);
      if (rock) expect(l.at(-1), `${x},${y}`).toBe('seamount_#');
    }
  });
  test('岩山の下に、暗いすそを 8×8 ずつ敷く。内側はすき間なく、外側はまわりに合わせて丸める', () => {
    const m = ridge('a');
    const foot = (x: number, y: number) => cellLayers(m, x, y, false).filter((l) => l.art.startsWith('seabed_')).map((l) => `${l.quarter}:${l.art}`);
    expect(foot(2, 2)).toEqual(['nw:seabed_open', 'ne:seabed_open', 'sw:seabed_open', 'se:seabed_open']);
    expect(foot(1, 1)).toEqual(['nw:seabed_outer', 'ne:seabed_h', 'sw:seabed_v', 'se:seabed_open']);
    expect(foot(0, 0)).toEqual([]);
  });
  test('岩山は 5 種類をどれも使う', () => {
    const m = world(Array.from({ length: 12 }, () => 'r'.repeat(12)), 'a');
    const used = new Set<string>();
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) used.add(cellLayers(m, x, y, false).at(-1)!.art);
    expect([...used].sort()).toEqual(['seamount_0', 'seamount_1', 'seamount_2', 'seamount_3', 'seamount_4']);
  });
  test('船の下も暗い水', () => {
    const m = world(['wwwwwwww', 'wwBBBBww', ...Array.from({ length: 8 }, () => 'wBddddBw'), 'wBBBBBBw', 'wwwwwwww'], 'a');
    for (const [x, y] of [[2, 1], [1, 5], [3, 5]] as const) expect(arts(cellLayers(m, x, y, false)), `${x},${y}`).toEqual(['water_deep_abyss_#']);
  });
  test('おき の深い水は今までどおりで、ほかの場所の岩に岩山を置かない', () => {
    expect(arts(cellLayers(world(['www', 'www', 'www'], '8'), 1, 1, false))).toEqual(['water_deep_salt_#']);
    for (const area of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) {
      const m = ridge(area);
      for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
        const l = cellLayers(m, x, y, false).map((v) => v.art);
        expect(l.some((a) => a.startsWith('seamount_') || a.includes('abyss')), `${area} ${x},${y}`).toBe(false);
      }
    }
  });
});

describe('岸', () => {
  test('北が草の岸は、nw・ne に h', () => {
    expect(arts(cellLayers(world(['...', '~~~', '~~~'], '1'), 1, 1, false))).toEqual(['water_shore_fresh_#', 'shore_grass_h:nw', 'shore_grass_h:ne']);
  });
  test('岸の絵は、隣の陸の種類と、水の淡水・海水で決まる', () => {
    const shore = (g: string, area: string) => arts(cellLayers(world([g.repeat(3), `${g}~${g}`, g.repeat(3)], area), 1, 1, false))[1];
    expect(shore('.', '1')).toBe('shore_grass_outer:nw');
    expect(shore('s', '4')).toBe('shore_sand_salt_outer:nw');
    expect(shore('m', '5')).toBe('shore_mud_salt_outer:nw');
    expect(shore('k', '6')).toBe('shore_rock_salt_outer:nw');
    expect(shore('C', '1')).toBe('shore_cliff_fresh_outer:nw');
  });
  test('西が砂・東が泥の川は、それぞれの岸になる', () => {
    const l = arts(cellLayers(world(['scm', 'scm', 'scm'], '4'), 1, 1, false));
    expect(l).toContain('shore_sand_fresh_v:nw');
    expect(l).toContain('shore_mud_fresh_v:ne');
  });
  test('水のマスは、地図の外（区画の外）に向けて岸を描かない', () => {
    expect(arts(cellLayers(world(['~~', '~~'], '1'), 0, 0, false))).toEqual(['water_shore_fresh_#']);
  });
  test('本物の地図のどの区画でも、端の水に崖の岸が付かない', () => {
    const real = loadWorld(worldJson);
    const bad: string[] = [];
    for (const r of REGIONS) {
      const view = regionMap(real, r);
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        const edge = x === r.x || y === r.y || x === r.x + r.w - 1 || y === r.y + r.h - 1;
        if (!edge || view.tile(x, y)?.kind !== 'water') continue;
        if (cellLayers(view, x, y, false).some((l) => l.art.startsWith('shore_cliff_'))) bad.push(`${x},${y}`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('橋と門', () => {
  const bridge = loadWorld({ terrain: ['.c.', '.=.', '.c.'], areas: ['020', '020', '020'] });
  const gate = loadWorld({ terrain: ['.c.', '.g.', '.c.'], areas: ['020', '020', '020'] });
  test('水と岸の上に、影と橋', () => {
    const l = arts(cellLayers(bridge, 1, 1, false));
    expect(l[0]).toBe('water_current_#');
    expect(l.slice(-2)).toEqual(['bridge_shade_current', 'bridge']);
  });
  test('閉じた門は bridge_broken、開いた門は bridge', () => {
    expect(arts(cellLayers(gate, 1, 1, false)).at(-1)).toBe('bridge_broken');
    expect(arts(cellLayers(gate, 1, 1, true)).at(-1)).toBe('bridge');
  });
  test('川の岸は、橋・門のマスを水として扱う（川の途中で切れない）', () => {
    const l = arts(cellLayers(bridge, 1, 0, false));
    expect(l).toContain('shore_grass_v:sw');
    expect(l.some((a) => /_(h|outer):s[we]$/.test(a))).toBe(false);
  });
  test('門の場所が海でも、まわりの水が淡水なら淡水の色（ぬまからすなはまへ下る川の橋）', () => {
    const m = loadWorld({ terrain: ['.~.', '.g.', '.~.'], areas: ['010', '040', '010'] });
    for (const open of [false, true]) {
      const l = arts(cellLayers(m, 1, 1, open));
      expect(l[0]).toBe('water_shore_fresh_#');
      expect(l).toContain('bridge_shade_shore_fresh');
    }
  });
  test('本物の地図の橋と門は、すぐ隣の水と淡水・海水がそろう', () => {
    const real = loadWorld(worldJson);
    let n = 0;
    for (let y = 0; y < real.height; y++) for (let x = 0; x < real.width; x++) {
      const kind = real.tile(x, y)?.kind;
      if (kind !== 'bridge' && kind !== 'gate') continue;
      for (const dy of [-1, 1]) {
        if (real.tile(x, y + dy)?.kind !== 'water') continue;
        expect(isSalt(real, x, y), `${x},${y}`).toBe(isSalt(real, x, y + dy));
        n++;
      }
    }
    expect(n).toBeGreaterThan(0);
  });
  test('海の橋の影は海水の色', () => {
    const m = loadWorld({ terrain: ['.~.', '.g.', '.~.'], areas: ['050', '050', '050'] });
    expect(arts(cellLayers(m, 1, 1, false))).toContain('bridge_shade_shore_salt');
  });
});

describe('みなと', () => {
  const names = (m: ReturnType<typeof world>, x: number, y: number) => cellLayers(m, x, y, false).map((l) => l.art);
  test('岸壁は quay、岸壁に接した海の岸は shore_quay_salt', () => {
    const m = world(['qqq', 'qqq', 'www'], '6');
    expect(names(m, 1, 0)[0]).toMatch(/^quay_\d$/);
    expect(names(m, 1, 2)).toContain('shore_quay_salt_h');
  });
  test('岸壁の板は 2×3 マスで 1 枚。番号はマスの位置で決まる（継ぎ目がつながる）', () => {
    const m = world(Array.from({ length: 6 }, () => 'q'.repeat(4)), '6');
    for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) expect(names(m, x, y)[0]).toBe(`quay_${(x & 1) + (y % 3) * 2}`);
  });
  test('岸壁の飾り: 綱をつなぐ杭（deco_quay_0）は水ぎわに等間隔。桟橋の入口には置かない。ほかの 3 種類は水ぎわに置かない', () => {
    const m = world([...Array.from({ length: 20 }, () => 'q'.repeat(60)), 'w'.repeat(10) + 'dd' + 'w'.repeat(48)], '6');
    const inland = new Set<string>();
    const edge: number[] = [];
    for (let y = 0; y < 20; y++) for (let x = 0; x < 60; x++) {
      const found = names(m, x, y).filter((a) => a.startsWith('deco_'));
      if (y < 19) for (const a of found) inland.add(a);
      else if (found.length > 0) {
        expect(found).toEqual(['deco_quay_0']);
        edge.push(x);
      }
    }
    expect([...inland].sort()).toEqual(['deco_quay_1', 'deco_quay_2', 'deco_quay_3']);
    expect(edge).toEqual([2, 6, 14, 18, 22, 26, 30, 34, 38, 42, 46, 50, 54, 58]);
  });
  test('桟橋は水の上に、西側と東側の板を 1 枚ずつ置く。橋の影は使わない', () => {
    const m = world(['wwww', 'wddw', 'wwww'], '6');
    expect(names(m, 1, 1).at(-1)).toMatch(/^pier_w_[01]$/);
    expect(names(m, 2, 1).at(-1)).toMatch(/^pier_e_[01]$/);
    expect(names(m, 1, 1)[0]).toMatch(/^water_deep_salt_/);
    expect(names(m, 1, 1).some((a) => a.startsWith('bridge'))).toBe(false);
  });
  test('東どなりが陸の桟橋は、その地面の上に、水へ落ちる影の無い板を置く', () => {
    const m = world(['sdds', 'sdds', 'wddw'], '9');
    expect(names(m, 2, 1)[0]).toMatch(/^sand_\d$/);
    expect(names(m, 2, 1).at(-1)).toMatch(/^pier_e_land_[01]$/);
    expect(names(m, 2, 1).some((a) => a.startsWith('water_'))).toBe(false);
    expect(names(m, 2, 2).at(-1)).toMatch(/^pier_e_[01]$/);
  });
  test('大きな船の甲板は水だけを敷き、桟橋の板を置かない', () => {
    const m = world(SHIP, '7');
    for (const [x, y] of [[2, 2], [5, 9], [3, 5]] as const) {
      expect(isShipDeck(m, x, y), `${x},${y}`).toBe(true);
      expect(names(m, x, y).every((a) => a.startsWith('water_')), `${x},${y}`).toBe(true);
      expect(names(m, x, y)).toHaveLength(1);
    }
    // 船べり・外の水は甲板ではない
    for (const [x, y] of [[1, 5], [2, 1], [0, 5]] as const) expect(isShipDeck(m, x, y), `${x},${y}`).toBe(false);
    // 小さな船のとなりの桟橋は、今までどおり板
    const pier = world(['wddBBBw', 'wddBBBw', 'wddBBBw', 'wddBBBw'], '7');
    expect(isShipDeck(pier, 2, 1)).toBe(false);
    expect(names(pier, 2, 1).at(-1)).toMatch(/^pier_e_/);
  });
  test('船の下は水で、となりの水に岸を描かない', () => {
    const m = world(['wwwwwww', 'wwBBBww', 'wwBBBww', 'wwBBBww', 'wwBBBww', 'wwwwwww'], '6');
    expect(names(m, 3, 2)[0]).toMatch(/^water_deep_salt_/);
    expect(names(m, 1, 2).some((a) => a.startsWith('shore_'))).toBe(false);
  });
});

describe('崖', () => {
  const m = world(['.....', '.CCC.', '.CCC.', '.CCC.', '.CCC.', '.....'], '1');
  test('手前（南）の 2 マスは壁の上の段と下の段、ほかは上の面', () => {
    expect([1, 2, 3, 4].map((y) => cliffPart(m, 2, y))).toEqual(['top', 'top', 'up', 'low']);
    expect(arts(cellLayers(m, 2, 3, false))[0]).toBe('cliff_face_up_#');
    expect(arts(cellLayers(m, 2, 4, false))[0]).toBe('cliff_face_low_#');
  });
  test('1 マスだけの崖は、壁の上の段だけ', () => expect(cliffPart(world(['...', '.C.', '...'], '1'), 1, 1)).toBe('up'));
  test('壁の左右の端と、上の面のふち', () => {
    expect(arts(cellLayers(m, 1, 4, false))).toEqual(['cliff_face_low_#', 'cliff_side:nw', 'cliff_side:sw']);
    expect(arts(cellLayers(m, 2, 1, false))).toEqual(['cliff_top_#', 'cliff_rim_h:nw', 'cliff_rim_h:ne']);
  });
  test('崖の南と東の地面に影が落ちる', () => {
    expect(arts(cellLayers(m, 2, 5, false))).toContain('shade_grass_n');
    expect(arts(cellLayers(m, 4, 2, false))).toContain('shade_grass_w');
  });
});

describe('地面', () => {
  test('木・葦・岩の下は草、家の下は西どなりと同じ地面', () => {
    const m = world(['TPYR.', 'sHHHH', 'mHHkk'], '1');
    expect([0, 1, 2, 3, 4].map((x) => groundAt(m, x, 0))).toEqual(['grass', 'grass', 'grass', 'grass', 'grass']);
    expect(groundAt(m, 4, 1)).toBe('sand');
    expect(groundAt(m, 2, 2)).toBe('mud');
    expect(groundAt(m, 4, 2)).toBe('reef');
  });
  test('ヤシの下の地面は、西どなりの地面と同じ', () => {
    const m = world(['sLs', '.L.', 'LL.'], '4');
    expect(groundAt(m, 1, 0)).toBe('sand');
    expect(groundAt(m, 1, 1)).toBe('grass');
    expect(groundAt(m, 1, 2)).toBe('grass'); // 西が地図の外なら草
  });
  test('砂の隣が草なら、砂の側に草のふちを重ねる。草の側には何も重ねない', () => {
    const m = world(['.s', '.s'], '4');
    expect(arts(cellLayers(m, 1, 0, false))).toContain('fringe_grass_v:nw');
    expect(arts(cellLayers(m, 0, 0, false)).some((a) => a.startsWith('fringe_'))).toBe(false);
  });
  test('物の下と、水の北どなりには飾りを置かない', () => {
    const row = (g: string) => g.repeat(40);
    const m = world([row('T'), row('.'), row('~')], '1');
    for (let x = 0; x < 40; x++) for (const y of [0, 1]) {
      expect(cellLayers(m, x, y, false).some((l) => l.art.startsWith('deco_')), `${x},${y}`).toBe(false);
    }
  });
  test('範囲の外は空', () => expect(cellLayers(world(['.'], '1'), -1, 0, false)).toEqual([]));
});

describe('本物の world.json の絵', () => {
  const real = loadWorld(worldJson);
  const used = new Set<string>();
  for (const gate of [false, true]) {
    for (let y = 0; y < real.height; y++) {
      for (let x = 0; x < real.width; x++) for (const l of cellLayers(real, x, y, gate)) used.add(l.art);
    }
  }
  const exported = new Set(readdirSync('assets/tile').filter((f) => f.endsWith('.png')).map((f) => f.replace(/\.png$/, '')));

  test('地図が使う絵は全部 assets/tile に書き出してある（無いと、そのマスは仮の絵になる）', () => {
    for (const art of used) expect(exported.has(art), art).toBe(true);
  });
});

test('陸の絵は、下に置いた おき の海に影響されない', () => {
  const land = REGIONS[0]!;
  const alone = loadWorld({ terrain: worldJson.terrain.slice(0, land.h), areas: worldJson.areas.slice(0, land.h) });
  const view = regionMap(loadWorld(worldJson), land);
  for (let y = 0; y < land.h; y++) for (let x = 0; x < land.w; x++) {
    expect(cellLayers(view, x, y, false), `${x},${y}`).toEqual(cellLayers(alone, x, y, false));
  }
});
