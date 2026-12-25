import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import worldJson from '../data/world.json';
import { loadWorld } from '../world/map';
import { BELOW_FOOT, BOAT_COLS, BOAT_ROWS, HOUSE_COLS, HOUSE_ROWS, SHIP_COLS, SHIP_ROWS, STAND_MARGIN, bigTreeOrigin, mossAt, standAt, standPosition, standsIn } from './stand-art';
import { TILE } from './viewport';

const world = (terrain: string[], area = '1') => loadWorld({ terrain, areas: terrain.map((r) => area.repeat(r.length)) });

describe('木', () => {
  test('偶数のマスから 2×2 そろえば大きな木 1 本。根元のどのマスからも同じ木', () => {
    const m = world(['TT', 'TT']);
    const s = standAt(m, 0, 0)!;
    expect(s.art).toMatch(/^tree_big_[012]$/);
    expect(s).toMatchObject({ x: 0, y: 0, cols: 2, rows: 2, foot: 1 });
    for (const [x, y] of [[1, 0], [0, 1], [1, 1]] as const) expect(standAt(m, x, y)).toEqual(s);
    expect(standsIn(m, 0, 0, 2, 2)).toEqual([s]);
  });
  test('大きな木のずらしは、左右 3px・上 5px まで。下へはずらさない', () => {
    const m = world(Array.from({ length: 40 }, () => 'T'.repeat(40)));
    for (const s of standsIn(m, 0, 0, 40, 40)) {
      expect(Math.abs(s.dx)).toBeLessThanOrEqual(3);
      expect(s.dy).toBeLessThanOrEqual(0);
      expect(s.dy).toBeGreaterThanOrEqual(-5);
    }
  });
  test('奇数のマスから始まる 2×2 や、広葉樹と針葉樹が混ざった 2×2 はまとめない', () => {
    expect(bigTreeOrigin(world(['.TT.', '.TT.']), 1, 0)).toBeNull();
    expect(bigTreeOrigin(world(['TP', 'TT']), 0, 0)).toBeNull();
    expect(standsIn(world(['TP', 'TT']), 0, 0, 2, 2).map((s) => s.art.replace(/_\d$/, ''))).toEqual(['tree', 'pine', 'tree', 'tree']);
  });
  test('ヤシは palm_0〜2。根元は 1 マスで、2×2 にそろってもまとめない', () => {
    const m = world(Array.from({ length: 8 }, () => 'L'.repeat(8)));
    const all = standsIn(m, 0, 0, 8, 8);
    expect(all).toHaveLength(64);
    for (const s of all) expect(s).toMatchObject({ cols: 1, rows: 1 });
    expect([...new Set(all.map((s) => s.art))].sort()).toEqual(['palm_0', 'palm_1', 'palm_2']);
  });
  test('針葉樹の大きな木は pine_big', () => expect(standAt(world(['PP', 'PP']), 1, 1)!.art).toMatch(/^pine_big_/));
});

describe('家・岩・葦', () => {
  test('家は H の四角 1 つに 1 軒。根元のどのマスからも同じ家で、場所ごとの絵', () => {
    const m = world(['......', '.HHHH.', '.HHHH.'], '4');
    expect(standsIn(m, 0, 0, 6, 3)).toHaveLength(1);
    for (let y = 1; y <= 2; y++) for (let x = 1; x <= 4; x++) expect(standAt(m, x, y)).toMatchObject({ art: 'house_beach', x: 1, y: 1, foot: 2 });
  });
  test('みなと の家は、左上の列で 3 種類を描き分ける', () => {
    const m = world(['.'.repeat(20), '.HHHH.HHHH..HHHH....', '.HHHH.HHHH..HHHH....'], '7');
    expect(standsIn(m, 0, 0, 20, 3).map((s) => s.art)).toEqual(['house_port_0', 'house_port_1', 'house_port_2']);
  });
  test('みなと の水の中の岩は、消波ブロック', () => {
    expect(standAt(world(['www', 'wrw', 'www'], '7'), 1, 1)!.art).toMatch(/^tetrapod_[012]$/);
  });
  test('さんごのうみ の水の中の岩には、立つ物を置かない（サンゴは水の絵の上に敷く）', () => {
    expect(standAt(world(['www', 'wrw', 'www'], '9'), 1, 1)).toBeNull();
  });
  test('しんかい の水の中の岩には、立つ物を置かない（海の底の岩山は水の絵の上に敷く）', () => {
    expect(standAt(world(['www', 'wrw', 'www'], 'a'), 1, 1)).toBeNull();
  });
  test('水の中の岩は、まわりが海なら salt、川なら fresh', () => {
    expect(standAt(world(['www', 'wrw', 'www'], '6'), 1, 1)!.art).toMatch(/^water_rock_salt_/);
    expect(standAt(world(['ccc', 'crc', 'ccc'], '3'), 1, 1)!.art).toMatch(/^water_rock_fresh_/);
  });
  test('陸の岩は rock_grass、葦は reeds、地面と水には何も立たない', () => {
    const m = world(['RY.~']);
    expect(standAt(m, 0, 0)!.art).toMatch(/^rock_grass_/);
    expect(standAt(m, 1, 0)!.art).toMatch(/^reeds_/);
    expect(standAt(m, 2, 0)).toBeNull();
    expect(standAt(m, 3, 0)).toBeNull();
  });
});

test('船は B の四角 1 つに 1 そう。どのマスからも同じ船', () => {
  const m = world(['BBB', 'BBB', 'BBB', 'BBB']);
  const s = standAt(m, 0, 0)!;
  expect(s).toMatchObject({ art: 'boat', x: 0, y: 0, cols: 3, rows: 4 });
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) expect(standAt(m, x, y)).toEqual(s);
  expect(standsIn(m, 0, 0, 3, 4)).toEqual([s]);
});

describe('大きな船', () => {
  const SHIP = ['wwwwwwww', 'wwBBBBww', ...Array.from({ length: 8 }, () => 'wBddddBw'), 'wBBBBBBw', 'wwwwwwww'];
  const m = world(SHIP, '7');
  test('囲まれた船は 1 そう。どの B からも同じ船で、甲板の人より奥に描く', () => {
    const ship = standAt(m, 2, 1)!;
    expect(ship).toMatchObject({ art: 'ship', x: 1, y: 1, cols: SHIP_COLS, rows: SHIP_ROWS, foot: 1 });
    for (let y = 0; y < 12; y++) for (let x = 0; x < 8; x++) if (m.glyph(x, y) === 'B') expect(standAt(m, x, y)).toEqual(ship);
    expect(standsIn(m, 0, 0, 8, 12)).toEqual([ship]);
    expect(standAt(m, 3, 5)).toBeNull();
    expect(standAt(m, 1, 1)).toBeNull(); // 船首の角の水
  });
  test('桟橋に着いた小さな船は、今までどおり boat', () => {
    const pier = world(['wddBBBw', 'wddBBBw', 'wddBBBw', 'wddBBBw'], '7');
    expect(standsIn(pier, 0, 0, 7, 4)).toHaveLength(1);
    expect(standAt(pier, 5, 3)).toMatchObject({ art: 'boat', x: 3, y: 0, cols: 3, rows: 4, foot: 3 });
  });
});

describe('崖の上', () => {
  const m = world(Array.from({ length: 30 }, () => 'C'.repeat(30)).concat(['.'.repeat(30)]));
  test('茂みと岩は、手前の壁には置かない', () => {
    const all = standsIn(m, 0, 0, 30, 31);
    expect(all.length).toBeGreaterThan(10);
    for (const s of all) expect(s.y).toBeLessThan(28 - 1);
  });
  test('苔は、まわり 8 マスも崖の上の面のときだけ', () => {
    let n = 0;
    for (let y = 0; y < 31; y++) for (let x = 0; x < 30; x++) {
      if (!mossAt(m, x, y)) continue;
      n++;
      expect(x > 0 && x < 29 && y > 0 && y < 27, `${x},${y}`).toBe(true);
    }
    expect(n).toBeGreaterThan(10);
  });
});

test('絵の位置は、根元の横の真ん中にそろえ、下の端は根元より少し下', () => {
  const s = standAt(world(['....', 'HHHH', 'HHHH'].map((r) => r)), 0, 1)!;
  expect(standPosition(s, 80, 100)).toEqual({ x: (HOUSE_COLS * TILE - 80) / 2, y: 3 * TILE + BELOW_FOOT - 100 });
});

describe('本物の world.json', () => {
  const real = loadWorld(worldJson);
  const all = standsIn(real, 0, 0, real.width, real.height);
  const mosses = Array.from({ length: real.width * real.height }, (_, i) => mossAt(real, i % real.width, Math.floor(i / real.width))).filter((s) => s !== null);
  /** PNG の幅と高さ（IHDR） */
  const sizeOf = (art: string) => {
    const b = readFileSync(`assets/stand/${art}.png`);
    return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  };

  test('使う絵は全部 assets/stand に書き出してある', () => {
    const files = new Set(readdirSync('assets/stand'));
    for (const s of [...all, ...mosses]) expect(files.has(`${s.art}.png`), s.art).toBe(true);
  });
  test('家は 4×2 マスの四角で、ぬま〜ひがた に 1 軒ずつ、みなと に 3 種類が 1 軒ずつ', () => {
    const houses = all.filter((s) => s.art.startsWith('house_'));
    expect(houses.map((s) => s.art).sort()).toEqual([
      'house_beach', 'house_brook', 'house_pond', 'house_port_0', 'house_port_1', 'house_port_2', 'house_stream', 'house_tideflat',
    ]);
    let cells = 0;
    for (let y = 0; y < real.height; y++) for (let x = 0; x < real.width; x++) if (real.glyph(x, y) === 'H') cells++;
    expect(cells).toBe(houses.length * HOUSE_COLS * HOUSE_ROWS);
    for (const s of houses) {
      for (let dy = 0; dy < HOUSE_ROWS; dy++) for (let dx = 0; dx < HOUSE_COLS; dx++) expect(real.glyph(s.x + dx, s.y + dy)).toBe('H');
    }
  });
  test('船は、みなと と さんごのうみ に小さな船（3×4 マス）、おき と しんかい に大きな船（6×10 マスの船べり）が 1 そうずつ', () => {
    const ships = all.filter((s) => s.art === 'boat' || s.art === 'ship');
    expect(ships.map((s) => [s.art, real.tile(s.x + 1, s.y)?.area])).toEqual([['boat', 'port'], ['ship', 'offshore'], ['ship', 'deep'], ['boat', 'coral']]);
    let cells = 0;
    for (let y = 0; y < real.height; y++) for (let x = 0; x < real.width; x++) {
      if (real.glyph(x, y) !== 'B') continue;
      cells++;
      expect(ships, `${x},${y}`).toContainEqual(standAt(real, x, y));
    }
    // 大きな船の船べりは、6×10 のまわり 1 周から船首の両端を除いた数
    expect(cells).toBe(2 * BOAT_COLS * BOAT_ROWS + 2 * (2 * (SHIP_COLS + SHIP_ROWS) - 4 - 2));
  });
  test('みなと の水の中の岩は、どれも消波ブロック', () => {
    const rocks = all.filter((s) => real.glyph(s.x, s.y) === 'r' && real.tile(s.x, s.y)?.area === 'port');
    expect(rocks.length).toBeGreaterThan(0);
    for (const s of rocks) expect(s.art, `${s.x},${s.y}`).toMatch(/^tetrapod_[012]$/);
  });
  test('描く範囲を広げるマスの数は、どの絵のはみ出しにも足りる', () => {
    for (const s of [...all, ...mosses]) {
      const { w, h } = sizeOf(s.art);
      const at = standPosition(s, w, h);
      expect(s.y * TILE - at.y, `${s.art} の上`).toBeLessThanOrEqual(STAND_MARGIN.bottom * TILE);
      expect(at.y + h - s.y * TILE, `${s.art} の下`).toBeLessThanOrEqual((STAND_MARGIN.top + 1) * TILE);
      expect(at.x + w - s.x * TILE, `${s.art} の右`).toBeLessThanOrEqual((STAND_MARGIN.side + 1) * TILE);
      expect(s.x * TILE - at.x, `${s.art} の左`).toBeLessThanOrEqual(STAND_MARGIN.side * TILE);
      expect(Number.isInteger(at.x), `${s.art} の横の位置`).toBe(true);
    }
  });
});
