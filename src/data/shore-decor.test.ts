import { describe, expect, test } from 'vitest';
import type { AreaId, SpotKind } from '../core/types';
import { CATCH_X, shapeCount, waterDepth } from '../world/shore';
import { AREA_ORDER } from './areas';
import { FAR, MATERIALS, PARTS, decorFor, type PartKind } from './shore-decor';
import { SHORES } from './shores';

const SPOTS: SpotKind[] = ['shore', 'deep', 'weed', 'rock', 'current'];
const ALL = AREA_ORDER.flatMap((area) => SPOTS.map((spot): [AreaId, SpotKind] => [area, spot]));
const startX = (area: AreaId) => CATCH_X + SHORES[area].distance;
const partsOf = (area: AreaId, spot: SpotKind, name: string) =>
  decorFor(area, spot).filter((d) => d.part === name).map((d) => d.x);
const nearStart = (area: AreaId, spot: SpotKind, kind: PartKind) =>
  decorFor(area, spot).filter((d) => PARTS[d.part]!.kind === kind && Math.abs(d.x - startX(area)) <= 135).length;

test('置いた部品はどれも部品の表にあり、世界の中の 2 の倍数の位置にある', () => {
  for (const [area, spot] of ALL) {
    for (const d of decorFor(area, spot)) {
      expect(PARTS[d.part], `${area} ${d.part}`).toBeDefined();
      expect(d.x % 2, `${area} ${d.part} ${d.x}`).toBe(0);
      expect(d.x).toBeGreaterThanOrEqual(0);
      expect(d.x).toBeLessThanOrEqual(SHORES[area].width);
    }
  }
});

test('草は決めた深さに生えている', () => {
  for (const [area, spot] of ALL) for (let v = 0; v < shapeCount(area, spot); v++) {
    for (const d of decorFor(area, spot)) {
      const range = PARTS[d.part]!.depth;
      if (PARTS[d.part]!.kind !== 'plant') continue;
      expect(range, d.part).toBeDefined();
      const depth = waterDepth(area, spot, d.x, v);
      expect(depth, `${area} ${spot} ${d.part} ${d.x}`).toBeGreaterThanOrEqual(range![0]);
      expect(depth, `${area} ${spot} ${d.part} ${d.x}`).toBeLessThanOrEqual(range![1]);
    }
  }
});

test('陸の物は陸に、底と水面の物は水の中にある', () => {
  for (const [area, spot] of ALL) for (let v = 0; v < shapeCount(area, spot); v++) {
    for (const d of decorFor(area, spot)) {
      const depth = waterDepth(area, spot, d.x, v);
      if (d.at === 'land') expect(depth, `${area} ${d.part} ${d.x}`).toBeLessThan(0);
      else expect(depth, `${area} ${d.part} ${d.x}`).toBeGreaterThanOrEqual(0);
    }
  }
});

test('ぬまは岸から アシ → 葉の浮く草 → 水の中の草', () => {
  const mean = (names: string[]) => {
    const xs = names.flatMap((n) => partsOf('pond', 'shore', n));
    expect(xs.length).toBeGreaterThan(0);
    return xs.reduce((a, b) => a + b, 0) / xs.length;
  };
  expect(mean(['reed'])).toBeLessThan(mean(['floating_leaf']));
  expect(mean(['floating_leaf'])).toBeLessThan(mean(['pond_weed', 'hornwort']));
});

test('すなはまに草と岩が無い・けいりゅうに草が無い', () => {
  for (const spot of SPOTS) {
    const kinds = (area: AreaId) => decorFor(area, spot).map((d) => PARTS[d.part]!.kind);
    expect(kinds('beach')).not.toContain('plant');
    expect(kinds('beach')).not.toContain('rock');
    expect(kinds('stream')).not.toContain('plant');
  }
});

test('草の位置は草が、岩の位置は岩が増える', () => {
  for (const [area, spot, kind] of [
    ['pond', 'weed', 'plant'], ['brook', 'weed', 'plant'], ['tideflat', 'weed', 'plant'], ['rocky', 'weed', 'plant'],
    ['stream', 'rock', 'rock'], ['rocky', 'rock', 'rock'],
  ] as const) {
    const base = nearStart(area, 'shore', kind);
    expect(nearStart(area, spot, kind), `${area} ${spot}`).toBeGreaterThanOrEqual(Math.max(2, base * 2));
  }
});

test('けいりゅう の滝は始まりより沖の側にある', () => {
  for (const spot of SPOTS) {
    const falls = decorFor('stream', spot).filter((d) => PARTS[d.part]!.kind === 'fall');
    expect(falls.length).toBeGreaterThan(0);
    for (const f of falls) expect(f.x).toBeGreaterThan(startX('stream'));
  }
});

test('等間隔に並べない', () => {
  for (const [area, spot] of ALL) {
    const names = new Set(decorFor(area, spot).map((d) => d.part));
    for (const name of names) {
      const xs = partsOf(area, spot, name).sort((a, b) => a - b);
      for (let i = 2; i < xs.length; i++) {
        expect(xs[i]! - xs[i - 1]!, `${area} ${spot} ${name} ${xs[i]}`).not.toBe(xs[i - 1]! - xs[i - 2]!);
      }
    }
  }
});

test('使わない位置の種類は岸と同じ', () => {
  expect(decorFor('pond', 'current')).toEqual(decorFor('pond', 'shore'));
});

describe('材質と遠くの景色', () => {
  test('全部の場所ぶんある', () => {
    for (const area of AREA_ORDER) {
      expect(MATERIALS[area].color).toMatch(/^#[0-9a-f]{6}$/);
      expect(MATERIALS[area].landColor).toMatch(/^#[0-9a-f]{6}$/);
      expect(FAR[area]).toBeTruthy();
    }
  });
});

test('みなと: 岩の位置は消波ブロックが増え、草は生えない', () => {
  expect(nearStart('port', 'rock', 'rock')).toBeGreaterThanOrEqual(Math.max(2, nearStart('port', 'shore', 'rock') * 2));
  for (const spot of SPOTS) expect(decorFor('port', spot).map((d) => PARTS[d.part]!.kind)).not.toContain('plant');
  expect(MATERIALS.port).toMatchObject({ top: 'port_top', body: 'port_body', land: 'quay_land', wall: 'quay_wall' });
  expect(FAR.port).toBe('far_port');
});

test('おき: 底の物は 1 つも置かず、水面の物だけ', () => {
  for (const spot of SPOTS) expect(decorFor('offshore', spot).every((d) => d.at === 'surface')).toBe(true);
  expect(decorFor('offshore', 'current').map((d) => d.part)).toContain('drift_weed');
  expect(decorFor('offshore', 'deep').map((d) => d.part)).not.toContain('drift_weed');
  expect(MATERIALS.offshore.hull).toBe('ship_side');
  expect(FAR.offshore).toBe('far_offshore');
});

test('船の横腹は おき と しんかい。底の絵が無いのは、底の無い海（おき）だけ', () => {
  for (const area of AREA_ORDER) {
    expect(MATERIALS[area].hull !== undefined, area).toBe(area === 'offshore' || area === 'deep');
    expect(MATERIALS[area].top === undefined, area).toBe(SHORES[area].bottomless === true);
  }
});

test('さんごのうみ: 岩の位置はサンゴが増え、深い位置は砂が広い', () => {
  expect(nearStart('coral', 'rock', 'rock')).toBeGreaterThanOrEqual(Math.max(3, nearStart('coral', 'shore', 'rock') * 2));
  expect(nearStart('coral', 'deep', 'rock')).toBeLessThanOrEqual(1);
  expect(MATERIALS.coral).toMatchObject({ top: 'coral_top', body: 'coral_body', land: 'sand_land' });
  expect(FAR.coral).toBe('far_coral');
});

test('しんかい: 岩の位置は岩山が増え、どの位置でも光る物が見える', () => {
  expect(nearStart('deep', 'rock', 'rock')).toBeGreaterThanOrEqual(Math.max(3, nearStart('deep', 'deep', 'rock') * 2));
  for (const spot of ['deep', 'rock'] as const) {
    const glow = decorFor('deep', spot).filter((d) => d.part.startsWith('glow_')).map((d) => d.x);
    expect(glow.length).toBeGreaterThanOrEqual(4);
    // 1 画面（幅 270）に 3 つまで
    for (const x of glow) expect(glow.filter((v) => v >= x && v < x + 270).length, `${spot} ${x}`).toBeLessThanOrEqual(3);
  }
  expect(MATERIALS.deep).toMatchObject({ top: 'abyss_top', body: 'abyss_body', hull: 'ship_side' });
  expect(FAR.deep).toBe('far_deep');
});
