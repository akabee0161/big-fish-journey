import { describe, expect, test } from 'vitest';
import type { AreaId } from '../core/types';
import { AREA_ORDER, AREAS } from '../data/areas';
import worldJson from '../data/world.json';
import { CARPENTER_SPOTS } from '../game/journey';
import { bigFishOf } from '../game/progress';
import { RING_RADIUS } from '../render/big-mark';
import { LOGICAL_H, LOGICAL_W, TILE } from '../render/viewport';
import { cameraFor } from '../world/camera';
import { loadWorld } from '../world/map';
import { regionAt } from '../world/regions';
import { SAIL_STOPS, sailStopAt } from '../world/sail';
import { BANNER_H, edgeArrow, mendAt, panAt, panBannerTop, showSpot, workingBridge } from './journey-view';
import { ZUKAN_BUTTON } from './walk';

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
  test('どの向きでも、端から 20 ドット以上内側で、図鑑の枠に重ならず、相手を向く', () => {
    const c = { x: LOGICAL_W / 2, y: LOGICAL_H / 2 };
    const HALF = 18; // 矢印の中心から先までの長さ
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg / 180) * Math.PI;
      const target = { x: c.x + Math.cos(rad) * 900, y: c.y + Math.sin(rad) * 900 };
      const a = edgeArrow(target)!;
      expect(a.x, `${deg}`).toBeGreaterThanOrEqual(20);
      expect(a.x, `${deg}`).toBeLessThanOrEqual(LOGICAL_W - 20);
      expect(a.y, `${deg}`).toBeGreaterThanOrEqual(20);
      expect(a.y, `${deg}`).toBeLessThanOrEqual(LOGICAL_H - 20);
      const z = ZUKAN_BUTTON;
      expect(a.x + HALF <= z.x || a.x - HALF >= z.x + z.w || a.y + HALF <= z.y || a.y - HALF >= z.y + z.h, `${deg}`).toBe(true);
      expect(Math.cos(a.angle - Math.atan2(target.y - a.y, target.x - a.x)), `${deg}`).toBeGreaterThan(0.99);
    }
  });
});

test('「この あたりだよ！」の帯は、映している大物の輪に重ならず、画面に収まる', () => {
  const world = loadWorld(worldJson);
  for (const area of AREA_ORDER) {
    const { x, y } = AREAS[area].bigSpot;
    const at = { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
    const ring = at.y - cameraFor(at, regionAt(x, y)).y;
    const top = panBannerTop(ring);
    expect(world.tile(x, y)?.kind, area).toBe('water');
    expect(top + BANNER_H <= ring - RING_RADIUS || top >= ring + RING_RADIUS, area).toBe(true);
    expect(top, area).toBeGreaterThanOrEqual(44); // 図鑑の枠の下
    expect(top + BANNER_H, area).toBeLessThanOrEqual(LOGICAL_H);
  }
});

describe('見せる相手のいるマス', () => {
  const world = loadWorld(worldJson);
  const before = (area: AreaId) => AREA_ORDER.slice(0, AREA_ORDER.indexOf(area));
  /** area の大物を釣って、まだ見せていない記録 */
  const holding = (area: AreaId) => ({ caught: { [bigFishOf(area).id]: 1 }, shown: before(area) });
  const land = { x: 8, y: 84 };

  test('見せる大物が無ければ null', () => {
    expect(showSpot({ caught: {}, shown: [] }, land, 'brook')).toBeNull();
    expect(showSpot({ caught: { [bigFishOf('deep').id]: 1 }, shown: before('deep') }, land, null)).toBeNull();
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
});

describe('大工のいる橋', () => {
  const before = (area: AreaId) => AREA_ORDER.slice(0, AREA_ORDER.indexOf(area));
  const bridges: AreaId[] = ['brook', 'stream', 'beach', 'tideflat', 'rocky', 'port'];

  test.each(bridges)('%s の橋を直した後は、20 マス離れるまでそこにいて、離れたらつぎの橋へ移る（船の場所だけが残ればいなくなる）', (area) => {
    const at = CARPENTER_SPOTS[area]!;
    const next = bridges[bridges.indexOf(area) + 1] ?? null;
    const shown = before(area); // 前の場所まで見せて、area が開いた記録
    expect(workingBridge(area, shown, at)).toBe(area);
    expect(workingBridge(area, shown, { x: at.x, y: at.y + 19.9 })).toBe(area);
    expect(workingBridge(area, shown, { x: at.x, y: at.y + 20 })).toBe(next);
  });
  test('まだ直していない橋からは、離れても動かない', () => {
    expect(workingBridge('brook', [], { x: 20, y: 172 })).toBe('brook');
  });
  test('別のタブで先へ進んでいても、離れれば今の橋へ移る。記録が消えて橋がまた閉じたら、すぐ戻る', () => {
    expect(workingBridge('brook', before('beach'), { x: 8, y: 112 })).toBe('tideflat');
    expect(workingBridge('stream', [], CARPENTER_SPOTS.stream!)).toBe('brook');
    expect(workingBridge(null, [], { x: 8, y: 84 })).toBe('brook');
  });
});
