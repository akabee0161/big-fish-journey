import { describe, expect, test } from 'vitest';
import type { Vec2 } from '../core/types';
import { AREA_ORDER, AREAS } from '../data/areas';
import { LEGEND } from '../data/fish';
import worldJson from '../data/world.json';
import { findCastSpot } from '../world/cast';
import { loadWorld } from '../world/map';
import { SAIL_STOPS } from '../world/sail';
import { LEGEND_RANGE, LEGEND_SPOT, doctorWaits, isLegendOut, legendTarget, legendWaits } from './legend';
import { BIG_RANGE, pickFish } from './pick';
import { bigFishOf } from './progress';

const squid = { [bigFishOf('deep').id]: 1 };
const before = AREA_ORDER.slice(0, -1);
const out = { caught: squid, shown: AREA_ORDER };
const around = (c: Vec2, r: number): Vec2[] =>
  Array.from({ length: (r * 2 + 1) ** 2 }, (_, i) => ({ x: c.x - r + (i % (r * 2 + 1)), y: c.y - r + Math.floor(i / (r * 2 + 1)) }));

test('博士に見せる前・見せた後・ジンベエザメを釣った後', () => {
  const state = (s: Parameters<typeof doctorWaits>[0]) => [doctorWaits(s), isLegendOut(s), legendWaits(s)];
  expect(state({ caught: {}, shown: before })).toEqual([false, false, false]);
  expect(state({ caught: squid, shown: before })).toEqual([true, false, false]);
  expect(state(out)).toEqual([false, true, true]);
  expect(state({ ...out, caught: { ...squid, [LEGEND.id]: 1 } })).toEqual([false, true, false]);
});

describe('ジンベエザメの釣れる所', () => {
  const pick = (target: Vec2, save: typeof out, r: number) => pickFish('offshore', 'deep', target, save, () => r).id;

  test('影が出ていれば、3 マス以内（斜めも）で必ず釣れる。2 匹目からも同じ', () => {
    for (const cell of around(LEGEND_SPOT, LEGEND_RANGE)) for (const r of [0, 0.6, 0.999]) expect(pick(cell, out, r)).toBe(LEGEND.id);
    expect(pick(LEGEND_SPOT, { ...out, caught: { ...squid, [LEGEND.id]: 3 } }, 0.9)).toBe(LEGEND.id);
  });
  test('4 マス離れた所・影の出る前・ほかの場所では釣れない', () => {
    for (const r of [0, 0.5, 0.999]) {
      expect(pick({ x: LEGEND_SPOT.x - 4, y: LEGEND_SPOT.y }, out, r)).not.toBe(LEGEND.id);
      expect(pick(LEGEND_SPOT, { caught: squid, shown: before }, r)).not.toBe(LEGEND.id);
      expect(pickFish('port', 'deep', LEGEND_SPOT, out, () => r).id).not.toBe(LEGEND.id);
    }
  });
  test('クロマグロの範囲と重ならない', () => {
    const big = new Set(around(AREAS.offshore.bigSpot, BIG_RANGE).map((c) => `${c.x},${c.y}`));
    expect(around(LEGEND_SPOT, LEGEND_RANGE).filter((c) => big.has(`${c.x},${c.y}`))).toEqual([]);
  });
  test('輪の中の水は、どこを押しても届く（左の端は、同じ高さの届くマスへ寄せる）', () => {
    const map = loadWorld(worldJson);
    const dock = SAIL_STOPS.find((s) => s.area === 'offshore')!.dock;
    for (const cell of around(LEGEND_SPOT, LEGEND_RANGE).filter((c) => map.tile(c.x, c.y)?.kind === 'water')) {
      const target = legendTarget(cell, out);
      expect(findCastSpot(map, dock, target, AREA_ORDER)?.kind, `${cell.x},${cell.y}`).toBe('cast');
      expect(pick(target, out, 0.9)).toBe(LEGEND.id);
    }
  });
  test('影の出る前と、輪の外は、押したマスのまま', () => {
    const left = { x: LEGEND_SPOT.x - LEGEND_RANGE, y: LEGEND_SPOT.y };
    expect(legendTarget(left, { caught: squid, shown: before })).toEqual(left);
    expect(legendTarget({ x: left.x - 1, y: left.y }, out)).toEqual({ x: left.x - 1, y: left.y });
  });
  test('おき の船の上から、範囲の中の水 20 マス以上へ投げられる', () => {
    const map = loadWorld(worldJson);
    const dock = SAIL_STOPS.find((s) => s.area === 'offshore')!.dock;
    const plans = around(LEGEND_SPOT, LEGEND_RANGE).filter((c) => findCastSpot(map, dock, c, AREA_ORDER)?.kind === 'cast');
    expect(plans).toContainEqual(LEGEND_SPOT);
    expect(plans.length).toBeGreaterThanOrEqual(20);
  });
});
