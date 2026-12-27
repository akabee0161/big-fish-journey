import { describe, expect, test } from 'vitest';
import type { AreaId } from '../core/types';
import { AREA_ORDER, AREAS } from '../data/areas';
import { LEGEND } from '../data/fish';
import worldJson from '../data/world.json';
import { CARPENTER_SPOTS } from '../game/journey';
import { bigFishOf } from '../game/progress';
import { RING_RADIUS } from '../render/big-mark';
import { CORNER_BUTTON } from '../render/corner-button';
import { LOGICAL_H, LOGICAL_W, TILE } from '../render/viewport';
import { cameraFor } from '../world/camera';
import { loadWorld } from '../world/map';
import { regionAt } from '../world/regions';
import { SAIL_STOPS, sailStopAt } from '../world/sail';
import { PAN_MARK_H, edgeArrow, markedStop, mendAt, panAt, panMark, showSpot, spriteOnScreen } from './journey-view';

describe('大物の場所を映す動き', () => {
  test('1 秒で着き、2.4 秒止まり、0.9 秒で戻る', () => {
    expect(panAt(0)).toEqual({ k: 0, label: false, done: false });
    expect(panAt(1)).toEqual({ k: 1, label: true, done: false });
    expect(panAt(3.39)).toEqual({ k: 1, label: true, done: false });
    expect(panAt(4.31)).toEqual({ k: 0, label: false, done: true });
  });
  test('間は飛ばない', () => {
    for (let t = 0; t < 4.4; t += 0.02) expect(Math.abs(panAt(t + 0.02).k - panAt(t).k), `${t}`).toBeLessThan(0.05);
  });
});

describe('橋を直す動き', () => {
  test('4 回ふるい、2.1 秒で直り、3 秒で終わる', () => {
    expect([0.3, 0.4, 0.85, 2, 2.9].map((t) => mendAt(t).hits)).toEqual([0, 1, 2, 4, 4]);
    expect([2, 2.1, 2.9].map((t) => mendAt(t).fixed)).toEqual([false, true, true]);
    expect([2.9, 3].map((t) => mendAt(t).done)).toEqual([false, true]);
  });
});

describe('画面の端の矢印', () => {
  test('相手が画面の中なら出ない', () => {
    expect(edgeArrow({ x: LOGICAL_W / 2, y: LOGICAL_H / 2 })).toBeNull();
    expect(edgeArrow({ x: 20, y: LOGICAL_H - 20 })).toBeNull();
  });
  test('頭の上の印が画面の上に切れるときは、矢印を出す', () => {
    expect(edgeArrow({ x: LOGICAL_W / 2, y: 20 })).not.toBeNull();
  });
  test('どの向きでも、端から 20 ドット以上内側で、本のボタンと場所の札に重ならず、相手を向く', () => {
    const c = { x: LOGICAL_W / 2, y: LOGICAL_H / 2 };
    const HALF = 21; // 矢印の中心から先までの長さ（縁の線を含む）
    const badge = { x: 6, y: 6, w: 162, h: 40 }; // 左上の札の、いちばん長い範囲
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg / 180) * Math.PI;
      const target = { x: c.x + Math.cos(rad) * 900, y: c.y + Math.sin(rad) * 900 };
      const a = edgeArrow(target)!;
      expect(a.x, `${deg}`).toBeGreaterThanOrEqual(20);
      expect(a.x, `${deg}`).toBeLessThanOrEqual(LOGICAL_W - 20);
      expect(a.y, `${deg}`).toBeGreaterThanOrEqual(20);
      expect(a.y, `${deg}`).toBeLessThanOrEqual(LOGICAL_H - 20);
      for (const z of [CORNER_BUTTON, badge]) {
        expect(a.x + HALF <= z.x || a.x - HALF >= z.x + z.w || a.y + HALF <= z.y || a.y - HALF >= z.y + z.h, `${deg}`).toBe(true);
      }
      expect(Math.cos(a.angle - Math.atan2(target.y - a.y, target.x - a.x)), `${deg}`).toBeGreaterThan(0.99);
    }
  });
});

test('大物の場所の印は、輪に重ならず、上のボタンと札より下で、画面に収まる', () => {
  const world = loadWorld(worldJson);
  for (const area of AREA_ORDER) {
    const { x, y } = AREAS[area].bigSpot;
    const at = { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
    const ring = at.y - cameraFor(at, regionAt(x, y)).y;
    const { tip, up } = panMark(ring);
    const [top, bottom] = up ? [tip, tip + PAN_MARK_H] : [tip - PAN_MARK_H, tip];
    expect(world.tile(x, y)?.kind, area).toBe('water');
    expect(bottom <= ring - RING_RADIUS - 6 || top >= ring + RING_RADIUS + 6, area).toBe(true);
    expect(top, area).toBeGreaterThanOrEqual(50);
    expect(bottom, area).toBeLessThanOrEqual(LOGICAL_H);
  }
});

test('ふだんは輪の上から下向き、上に空きが無ければ輪の下から上向き', () => {
  expect(panMark(240)).toEqual({ tip: 184, up: false });
  expect(panMark(88)).toEqual({ tip: 144, up: true });
});

describe('見せる相手のいるマス', () => {
  const world = loadWorld(worldJson);
  const before = (area: AreaId) => AREA_ORDER.slice(0, AREA_ORDER.indexOf(area));
  /** area の大物を釣って、まだ見せていない記録 */
  const holding = (area: AreaId) => ({ caught: { [bigFishOf(area).id]: 1 }, shown: before(area) });
  const land = { x: 8, y: 84 };

  test('見せる大物が無ければ null', () => {
    expect(showSpot({ caught: {}, shown: [] }, land, 'brook')).toBeNull();
  });
  test('橋の場所は大工、みなと の大物は船長', () => {
    expect(showSpot(holding('pond'), land, 'brook')).toEqual({ x: 20, y: 72 });
    expect(showSpot(holding('rocky'), land, 'port')).toEqual({ x: 56, y: 112 });
    const { x, y } = AREAS.port.requester;
    expect(showSpot(holding('port'), land, null)).toEqual({ x, y });
  });
  test('大工がまだ前の橋にいる間は、つぎの橋に印を出さない（会話の間に、別のタブでつぎの大物を釣ったとき）', () => {
    expect(showSpot(holding('tideflat'), CARPENTER_SPOTS.tideflat!, 'tideflat')).toBeNull();
    expect(showSpot(holding('tideflat'), CARPENTER_SPOTS.tideflat!, 'rocky')).toEqual(CARPENTER_SPOTS.rocky);
  });
  test('おき・さんごのうみ の大物は、いまいる区画の船。そのマスを押すと船に乗る', () => {
    for (const area of ['offshore', 'coral'] as const) {
      for (const stop of SAIL_STOPS) {
        const at = stop.area === 'port' ? land : stop.dock;
        const spot = showSpot(holding(area), at, null)!;
        expect(sailStopAt(world, spot.x, spot.y)?.area, `${area} を ${stop.area} で`).toBe(stop.area);
      }
    }
  });

  const ship = { port: { x: 71, y: 121 }, coral: { x: 44, y: 163 }, deep: { x: 72, y: 150 }, offshore: { x: 12, y: 150 } };
  const spots = (save: Parameters<typeof showSpot>[0]) =>
    Object.fromEntries(SAIL_STOPS.map((s) => [s.area, showSpot(save, s.area === 'port' ? land : s.dock, null)]));
  test('ダイオウイカを釣ったら、しんかい では博士、ほかの場所では船', () => {
    const { x, y } = AREAS.deep.requester;
    expect(spots(holding('deep'))).toEqual({ ...ship, deep: { x, y } });
  });
  test('ほしの魚の影が出たら、おき では何も出さず、ほかの場所では船。釣ったらどこにも出さない', () => {
    const save = { ...holding('deep'), shown: AREA_ORDER };
    expect(spots(save)).toEqual({ ...ship, offshore: null });
    expect(spots({ ...save, caught: { ...save.caught, [LEGEND.id]: 1 } })).toEqual({ port: null, offshore: null, coral: null, deep: null });
  });
  test('行き先の画面で「!」を付けるのは、博士の しんかい か、影の出た おき', () => {
    expect(markedStop({ caught: {}, shown: before('deep') })).toBeNull();
    expect(markedStop(holding('deep'))).toBe('deep');
    expect(markedStop({ ...holding('deep'), shown: AREA_ORDER })).toBe('offshore');
    expect(markedStop({ caught: { ...holding('deep').caught, [LEGEND.id]: 1 }, shown: AREA_ORDER })).toBeNull();
  });
});

describe('人の絵が画面に映るか', () => {
  // マス (10, 10) に立つ人の絵は、地図の画素で x 152〜183・y 146〜177（32×32、足もとはマスの下端の中央）
  const cell = { x: 10, y: 10 };
  const seen = (x: number, y: number) => spriteOnScreen(cell, { x, y });

  test('画面のまん中なら映る', () => expect(seen(168 - LOGICAL_W / 2, 162 - LOGICAL_H / 2)).toBe(true));
  test('左右の端は、1 画素かかれば映り、完全に外なら映らない', () => {
    expect([183, 184].map((x) => seen(x, 0))).toEqual([true, false]);
    expect([152 - LOGICAL_W + 1, 152 - LOGICAL_W].map((x) => seen(x, 0))).toEqual([true, false]);
  });
  test('上下の端は、1 画素かかれば映り、完全に外なら映らない', () => {
    expect([177, 178].map((y) => seen(0, y))).toEqual([true, false]);
    expect([146 - LOGICAL_H + 1, 146 - LOGICAL_H].map((y) => seen(0, y))).toEqual([true, false]);
  });
});
