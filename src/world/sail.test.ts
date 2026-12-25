import { describe, expect, test } from 'vitest';
import type { AreaId } from '../core/types';
import { bigFishOf } from '../game/progress';
import { AREA_ORDER, AREAS } from '../data/areas';
import worldJson from '../data/world.json';
import { START_POS, isWalkable, loadWorld } from './map';
import { SAIL_STOPS, destinations, reachableBySea, sailStopAt, type SailStop } from './sail';

const pond = { [bigFishOf('pond').id]: 1 };

// 開始位置のある行に、岸・桟橋・船・水。水と崖を挟んだ 4 行下に、もう 1 そうの船
const pad = START_POS.x;
const row = (cells: string, fill: string) => fill.repeat(pad) + cells;
const empty = Array.from({ length: START_POS.y }, () => 'C'.repeat(pad + 4));
const map = loadWorld({
  terrain: [...empty, row('qdBw', 'C'), row('wwww', 'C'), row('CCCC', 'C'), row('wwww', 'C'), row('dBBd', 'C')],
  areas: [...empty.map((r) => '0'.repeat(r.length)), row('1111', '0'), row('1111', '0'), row('0000', '0'), row('2222', '0'), row('2222', '0')],
});
const Y = START_POS.y;
const stops: SailStop[] = [
  { area: 'pond', dock: { x: pad + 1, y: Y } },
  { area: 'brook', dock: { x: pad, y: Y + 4 } },
];
const key = (x: number, y: number) => y * map.width + x;

describe('船の停まる所', () => {
  test('開いた停まる所の先だけ、行ける所に入る', () => {
    const before = reachableBySea(map, {}, stops);
    expect([...before].sort()).toEqual([key(pad, Y), key(pad + 1, Y)].sort());
    const after = reachableBySea(map, pond, stops);
    expect(after.has(key(pad, Y + 4))).toBe(true);
    // 船の向こう側は、船が歩けないので入らない
    expect(after.has(key(pad + 3, Y + 4))).toBe(false);
  });

  test('歩いて着ける停まる所が 1 つも無ければ、開いていても船では行けない', () => {
    const lost: SailStop[] = [{ area: 'pond', dock: { x: pad + 3, y: Y + 4 } }, stops[1]!];
    expect(reachableBySea(map, pond, lost).has(key(pad, Y + 4))).toBe(false);
  });

  test('行き先に今いる所は出ない。まだ開いていない所は open: false で出る', () => {
    const three: SailStop[] = [...stops, { area: 'stream', dock: { x: 0, y: 0 } }];
    expect(destinations('pond', pond, three)).toEqual([{ area: 'brook', open: true }, { area: 'stream', open: false }]);
    expect(destinations('brook', pond, three)).toEqual([{ area: 'pond', open: true }, { area: 'stream', open: false }]);
  });

  test('船のマスを押すと、その場所の停まる所が返る。桟橋・水では null', () => {
    expect(sailStopAt(map, pad + 2, Y, stops)).toEqual(stops[0]);
    expect(sailStopAt(map, pad + 1, Y + 4, stops)).toEqual(stops[1]);
    expect(sailStopAt(map, pad + 2, Y + 4, stops)).toEqual(stops[1]);
    expect(sailStopAt(map, pad + 1, Y, stops)).toBeNull();
    expect(sailStopAt(map, pad + 3, Y, stops)).toBeNull();
    expect(sailStopAt(map, 999, 999, stops)).toBeNull();
    // 停まる所の無い船
    expect(sailStopAt(map, pad + 2, Y, [stops[1]!])).toBeNull();
  });
});

describe('本物の地図の停まる所', () => {
  const world = loadWorld(worldJson);
  const bigs = (n: number) => Object.fromEntries(AREA_ORDER.slice(0, n).map((a) => [bigFishOf(a).id, 1]));

  test('停まる所は歩けるマスで、船のすぐそば。頼む人から 2 マス以上離れている', () => {
    expect(SAIL_STOPS.map((s) => s.area)).toEqual(['port', 'offshore', 'coral', 'deep']);
    for (const { area, dock } of SAIL_STOPS) {
      expect(isWalkable(world, dock.x, dock.y, {}), area).toBe(true);
      const near = [-2, -1, 0, 1, 2].flatMap((dy) => [-2, -1, 0, 1, 2].map((dx) => sailStopAt(world, dock.x + dx, dock.y + dy)?.area));
      expect(near, area).toContain(area);
      const r = AREAS[area].requester;
      expect(Math.max(Math.abs(r.x - dock.x), Math.abs(r.y - dock.y)), area).toBeGreaterThanOrEqual(2);
    }
  });

  test('おき の船は、地図の船べりより上に描く船首を押しても船。船のとなりの水は水', () => {
    const area = (x: number, y: number) => sailStopAt(world, x, y)?.area ?? null;
    // 船べりは x=9〜14・y=150〜159。船首の絵はその上へ 3 マスはみ出す
    for (const [x, y] of [[11, 147], [10, 148], [12, 148], [13, 148], [9, 149], [10, 149], [14, 149], [9, 150], [14, 150]] as const) expect(area(x, y), `${x},${y}`).toBe('offshore');
    for (const [x, y] of [[11, 146], [10, 147], [13, 147], [9, 148], [14, 148], [8, 149], [15, 149], [8, 150], [15, 150], [8, 155], [15, 155], [11, 160]] as const) {
      expect(area(x, y), `${x},${y}`).toBeNull();
    }
  });

  test('しんかい の船も、船首を押すと船。すぐ北の岩山を押しても船にはならない', () => {
    const area = (x: number, y: number) => sailStopAt(world, x, y)?.area ?? null;
    for (const [x, y] of [[71, 147], [72, 148], [69, 149]] as const) expect(area(x, y), `${x},${y}`).toBe('deep');
    for (const [x, y] of [[73, 147], [74, 147]] as const) {
      expect(world.glyph(x, y), `${x},${y}`).toBe('r');
      expect(area(x, y), `${x},${y}`).toBeNull();
    }
  });

  test('船で行く所は、1 つ前の場所の大物を釣ると open: true になる', () => {
    const fromPort = (...open: boolean[]) => (['offshore', 'coral', 'deep'] as const).map((area, i) => ({ area, open: open[i]! }));
    expect(destinations('port', bigs(AREA_ORDER.indexOf('port')))).toEqual(fromPort(false, false, false));
    expect(destinations('port', bigs(AREA_ORDER.indexOf('offshore')))).toEqual(fromPort(true, false, false));
    expect(destinations('port', bigs(AREA_ORDER.indexOf('coral')))).toEqual(fromPort(true, true, false));
    expect(destinations('port', bigs(AREA_ORDER.indexOf('deep')))).toEqual(fromPort(true, true, true));
  });

  test('船で行った先からは、みなと と、ほかの海へ行ける', () => {
    const caught = bigs(AREA_ORDER.indexOf('deep'));
    const open = (...areas: AreaId[]) => areas.map((area) => ({ area, open: true }));
    expect(destinations('offshore', caught)).toEqual(open('port', 'coral', 'deep'));
    expect(destinations('coral', caught)).toEqual(open('port', 'offshore', 'deep'));
    expect(destinations('deep', caught)).toEqual(open('port', 'offshore', 'coral'));
  });
});
