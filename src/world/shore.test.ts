import { describe, expect, test } from 'vitest';
import type { AreaId, SpotKind } from '../core/types';
import { AREA_ORDER } from '../data/areas';
import { FISH } from '../data/fish';
import { SHORES } from '../data/shores';
import { placeholderFishSize } from '../render/placeholder-fish';
import {
  BIG_HALF, LEGEND_HALF, CATCH_X, SMALL_HALF, bodyReach, cameraX, chaseX, dartPos, fishPos, floorY, pickShape, restY, shadowHalf, shapeCount,
  steepness, waterDepth,
} from './shore';

type Combo = [AreaId, SpotKind];

/** 魚の表の位置の種類（28 通り） */
const AREA_SPOTS: Combo[] = AREA_ORDER.flatMap((area) =>
  [...new Set(FISH.filter((f) => f.area === area).flatMap((f) => Object.keys(f.weights) as SpotKind[]))]
    .map((spot): Combo => [area, spot]));
/** マップの水には岸もあるので、表に岸の無い場所の岸も確かめる */
const BASE: Combo[] = [
  ...AREA_SPOTS,
  ...AREA_ORDER.filter((a) => !AREA_SPOTS.some(([x, s]) => x === a && s === 'shore')).map((a): Combo => [a, 'shore']),
];
/** 底の形の違いまで含めた全部 */
const ALL = BASE.flatMap(([area, spot]) =>
  Array.from({ length: shapeCount(area, spot) }, (_, v): [AreaId, SpotKind, number] => [area, spot, v]));
const DEPTHS = Array.from({ length: 251 }, (_, i) => i * 0.005);
const startX = (area: AreaId) => CATCH_X + SHORES[area].distance;

/** 水ぎわから始まりまでの、1px ごとの深さの増え方の最大 */
function maxRise(area: AreaId, spot: SpotKind, v: number, from: number, to: number): number {
  let max = 0;
  for (let x = from; x < to; x++) max = Math.max(max, waterDepth(area, spot, x + 1, v) - waterDepth(area, spot, x, v));
  return max;
}

test('魚の表の位置の種類は 28 通り', () => {
  expect(AREA_SPOTS).toHaveLength(28);
});

test('急な順は しんかい > いそ > おき > けいりゅう > みなと > ぬま > かわ > さんごのうみ > すなはま > ひがた', () => {
  const s = (['deep', 'rocky', 'offshore', 'stream', 'port', 'pond', 'brook', 'coral', 'beach', 'tideflat'] as const).map((a) => steepness(a));
  for (let i = 1; i < s.length; i++) expect(s[i - 1]!).toBeGreaterThan(s[i]!);
});

/** 足もとからまっすぐ深い場所 */
const CLIFFS: AreaId[] = ['deep', 'rocky', 'offshore', 'stream', 'port'];

test('ぬま・かわ・すなはま・ひがた・さんごのうみ に崖が無い', () => {
  for (const [area, spot, v] of ALL) {
    if (CLIFFS.includes(area)) continue;
    expect(maxRise(area, spot, v, SHORES[area].waterlineX, startX(area)), `${area} ${spot}`).toBeLessThan(1);
  }
});

test('しんかい・いそ・おき・けいりゅう・みなと の足もとは崖', () => {
  for (const [area, spot, v] of ALL) {
    if (!CLIFFS.includes(area)) continue;
    const w = SHORES[area].waterlineX;
    expect(maxRise(area, spot, v, w, w + 40), `${area} ${spot}`).toBeGreaterThanOrEqual(2);
  }
});

test('魚は底にめり込まない（大物の高さ）', () => {
  for (const [area, spot, v] of ALL) {
    for (const d of DEPTHS) {
      const p = fishPos(area, spot, d, BIG_HALF, v);
      expect(p.y + BIG_HALF, `${area} ${spot} ${d}`).toBeLessThanOrEqual(floorY(area, spot, p.x, v));
    }
  }
});

test('釣れる手前のほかは水面の下', () => {
  for (const [area, spot, v] of ALL) {
    for (const d of DEPTHS) {
      const top = fishPos(area, spot, d, BIG_HALF, v).y - BIG_HALF;
      const limit = SHORES[area].surfaceY - (d > 0.36 ? 0 : 12);
      expect(top, `${area} ${spot} ${d}`).toBeGreaterThanOrEqual(limit);
    }
  }
});

test('糸が底の下を通らない', () => {
  const under: string[] = [];
  for (const [area, spot, v] of ALL) {
    for (const d of DEPTHS) {
      const p = fishPos(area, spot, d, BIG_HALF, v);
      const tip = { x: 125, y: SHORES[area].surfaceY - 85 };
      const head = { x: p.x - 40, y: p.y };
      for (let x = 126; x <= head.x; x += 4) {
        const y = tip.y + ((head.y - tip.y) * (x - tip.x)) / (head.x - tip.x);
        if (y > floorY(area, spot, x, v)) under.push(`${area} ${spot} ${d} x=${x}`);
      }
    }
  }
  expect(under).toEqual([]);
});

test('depth が増えると x も増え、少しの変化で飛ばない（1.25 まで）', () => {
  for (const [area, spot, v] of ALL) {
    for (let i = 1; i < DEPTHS.length; i++) {
      const a = fishPos(area, spot, DEPTHS[i - 1]!, BIG_HALF, v);
      const b = fishPos(area, spot, DEPTHS[i]!, BIG_HALF, v);
      expect(b.x).toBeGreaterThan(a.x);
      expect(b.x - a.x).toBeLessThan(8);
      expect(Math.abs(b.y - a.y), `${area} ${spot} ${DEPTHS[i]}`).toBeLessThan(8);
    }
  }
});

test('釣れるとき画面は左端', () => {
  for (const area of AREA_ORDER) expect(cameraX(area, CATCH_X)).toBe(0);
});

test('画面は世界の外に出ない・2 の倍数・魚は画面の中', () => {
  for (const [area, spot, v] of ALL) {
    for (const d of DEPTHS) {
      const { x } = fishPos(area, spot, d, BIG_HALF, v);
      const cam = cameraX(area, x);
      expect(cam).toBeGreaterThanOrEqual(0);
      expect(cam).toBeLessThanOrEqual(SHORES[area].width - 270);
      expect(cam % 2).toBe(0);
      expect(x - cam, `${area} ${d}`).toBeGreaterThanOrEqual(170);
      expect(x - cam, `${area} ${d}`).toBeLessThanOrEqual(227);
    }
  }
});

test('大物は尾が切れないように、画面の少し左に置く', () => {
  for (const area of AREA_ORDER) {
    const { x } = fishPos(area, 'shore', 1, BIG_HALF);
    // 大物の絵の枠は 96px で、中心から尾の先まで 48px
    expect(x - cameraX(area, x, true) + 48, area).toBeLessThanOrEqual(270);
    expect(cameraX(area, CATCH_X, true)).toBe(0);
  }
});

test('使わない位置の種類は岸と同じ', () => {
  expect(waterDepth('pond', 'current', 700)).toBe(waterDepth('pond', 'shore', 700));
});

test('深い位置は、始まりのまわりの底が下がる', () => {
  const x = startX('pond');
  expect(waterDepth('pond', 'deep', x)).toBe(waterDepth('pond', 'shore', x) + 30);
  expect(waterDepth('pond', 'deep', x + 60)).toBe(waterDepth('pond', 'shore', x + 60) + 30);
  expect(waterDepth('pond', 'deep', x - 240)).toBe(waterDepth('pond', 'shore', x - 240));
});

describe('色', () => {
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  function lab(hex: string): [number, number, number] {
    const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255)) as [number, number, number];
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
    const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
    const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  const de = (a: string, b: string) => {
    const p = lab(a);
    const q = lab(b);
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  };

  test('魚の影と水の明るさの差、糸の 3 色と水の色の違い', () => {
    for (const area of AREA_ORDER) {
      for (const water of SHORES[area].water) {
        expect(lab(water)[0], `${area} ${water}`).toBeGreaterThanOrEqual(lab('#10202c')[0] + 22);
        for (const line of ['#ffffff', '#ffe14a', '#ff3b30']) {
          expect(de(line, water), `${area} ${water} ${line}`).toBeGreaterThanOrEqual(25);
        }
      }
    }
  });
});

describe('底の形の違い（投げるたびに選ぶ）', () => {
  const POND: SpotKind[] = ['shore', 'weed', 'deep'];
  const start = startX('pond');
  /** 投げた所の画面に映る範囲で、2 つの形の深さがいちばん違う所の差 */
  const gap = (spot: SpotKind, a: number, b: number) => {
    let max = 0;
    for (let x = start - 135; x <= start + 50; x++) {
      max = Math.max(max, Math.abs(waterDepth('pond', spot, x, a) - waterDepth('pond', spot, x, b)));
    }
    return max;
  };

  test('ぬまは位置の種類ごとに 3 通り、ほかの場所は 1 通り', () => {
    for (const [area, spot] of BASE) expect(shapeCount(area, spot), `${area} ${spot}`).toBe(area === 'pond' ? 3 : 1);
    expect(shapeCount('pond', 'current')).toBe(3);
  });

  test('3 通りは、投げた所の画面で見て分かるほど違う', () => {
    for (const spot of POND) {
      for (const [a, b] of [[0, 1], [0, 2], [1, 2]] as const) expect(gap(spot, a, b), `${spot} ${a} ${b}`).toBeGreaterThanOrEqual(14);
    }
  });

  test('始まりのまわりの外は変わらない', () => {
    for (const spot of POND) {
      for (let v = 1; v < 3; v++) {
        for (let x = 0; x <= SHORES.pond.width; x += 2) {
          if (Math.abs(x - start) <= 135) continue;
          expect(waterDepth('pond', spot, x, v), `${spot} ${v} ${x}`).toBe(waterDepth('pond', spot, x, 0));
        }
      }
    }
  });

  test('どの形でも、急さの順は変わらない', () => {
    for (let v = 0; v < 3; v++) {
      expect(steepness('pond', v)).toBeLessThan(steepness('stream'));
      expect(steepness('pond', v)).toBeGreaterThan(steepness('brook'));
    }
  });

  test('pickShape は乱数で形を選ぶ', () => {
    expect(pickShape('pond', 'weed', () => 0)).toBe(0);
    expect(pickShape('pond', 'weed', () => 0.5)).toBe(1);
    expect(pickShape('pond', 'weed', () => 0.99)).toBe(2);
    expect(pickShape('brook', 'weed', () => 0.99)).toBe(0);
  });
});

test('魚の体は、頭から尾まで底にめり込まない（左右の揺れを含む）', () => {
  const sunk: string[] = [];
  for (const [area, spot, v] of ALL) {
    for (const half of [SMALL_HALF, BIG_HALF]) {
      const { head, tail } = bodyReach(half);
      for (const d of DEPTHS) {
        const p = fishPos(area, spot, d, half, v);
        for (const sway of [-14, -5, 0, 5, 14]) {
          const fx = p.x + sway;
          const y = restY(area, spot, fx, p.y, half, v);
          for (let x = fx - head; x <= fx + tail; x += 2) {
            const floor = floorY(area, spot, x, v);
            // 体が入らないほど浅い所（釣れる直前の岸ぎわ）は除く
            if (floor - SHORES[area].surfaceY < half * 2) continue;
            if (y + half > floor + 0.001) sunk.push(`${area} ${spot} ${v} ${half} ${d} ${sway}`);
          }
        }
      }
    }
  }
  expect([...new Set(sunk.map((s) => s.split(' ').slice(0, 3).join(' ')))]).toEqual([]);
});

test('大物の体の幅は、本番の絵の枠（96px）と同じ', () => {
  expect(bodyReach(BIG_HALF)).toEqual({ head: 48, tail: 48 });
});

test.each([['小さい魚', false, SMALL_HALF], ['大物', true, BIG_HALF]] as const)(
  '体の幅は、絵が読めないときの仮の絵（尾の先まで）を含む: %s', (_, big, half) => {
    const { w, tailW } = placeholderFishSize(big, 2);
    const { head, tail } = bodyReach(half);
    expect(head).toBeGreaterThanOrEqual(w / 2);
    expect(tail).toBeGreaterThanOrEqual(w / 2 + tailW);
  },
);

test('影の高さの半分は、大物と高さ 24 の魚が大きい方。絵が無ければ大物かどうかで決める', () => {
  expect(shadowHalf(false, 24)).toBe(BIG_HALF);
  expect(shadowHalf(false, 16)).toBe(SMALL_HALF);
  expect(shadowHalf(true, 24)).toBe(BIG_HALF);
  expect(shadowHalf(true, null)).toBe(BIG_HALF);
  expect(shadowHalf(false, null)).toBe(SMALL_HALF);
});

test('隠しボスの体（前後 80・上下 40）は、おき のどの位置でも、走っても、水面・底・画面の中に収まる', () => {
  expect(shadowHalf(false, 40)).toBe(LEGEND_HALF);
  expect(shadowHalf(false, null, true)).toBe(LEGEND_HALF);
  const { head, tail } = bodyReach(LEGEND_HALF);
  expect({ head, tail }).toEqual({ head: 80, tail: 80 });
  const { surfaceY, width } = SHORES.offshore;
  const bad = new Set<string>();
  for (const [area, spot, v] of ALL.filter(([a]) => a === 'offshore')) {
    for (const d of DEPTHS) {
      const base = fishPos(area, spot, d, LEGEND_HALF, v);
      for (const [dx, dy] of [[0, 0], [40, 0], [8, 62], [8, -72]] as const) {
        for (const sway of [-4, 0, 4]) {
          const p = dartPos(area, spot, base, { x: dx + sway, y: dy }, LEGEND_HALF, tail, v);
          const cam = chaseX(area, base.x, p.x, tail, true);
          const where = `${spot} ${d.toFixed(2)} ${dx},${dy}`;
          if (p.y - LEGEND_HALF < surfaceY - 0.001 && p.y < base.y - 0.001) bad.add(`水面 ${where}`);
          if (p.x + tail > width || p.x - head - cam < 0 || p.x + tail - cam > 270) bad.add(`画面 ${where}`);
          for (let x = p.x - head; x <= p.x + tail; x += 2) {
            const floor = floorY(area, spot, x, v);
            if (floor - surfaceY >= LEGEND_HALF * 2 && p.y + LEGEND_HALF > floor + 0.001) bad.add(`底 ${where}`);
          }
        }
      }
    }
  }
  expect([...bad]).toEqual([]);
});

describe('走る魚と画面の位置', () => {
  /** 逃げるずれ（沖・下・上）と、その途中の大きさ。走っていないときは 0 */
  const DARTS = [[0, 0], [40, 0], [8, 62], [8, -72]].flatMap(([x, y]) => [0.5, 1].map((k) => ({ x: x! * k, y: y! * k })));
  const SWAYS = [-4, 0, 4];
  /** 小さい魚・大物・大物と同じ幅で背の低い魚 */
  const BODIES = [
    { half: SMALL_HALF, head: 32, tail: 38, big: false },
    { half: BIG_HALF, head: 48, tail: 48, big: true },
    { half: SMALL_HALF, head: 48, tail: 48, big: true },
  ];

  type Case = { area: AreaId; spot: SpotKind; v: number; body: (typeof BODIES)[number]; base: { x: number; y: number }; p: { x: number; y: number }; label: string };
  function failures(bad: (c: Case) => boolean): string[] {
    const found = new Set<string>();
    for (const [area, spot, v] of ALL) {
      for (const body of BODIES) {
        for (const d of DEPTHS) {
          const base = fishPos(area, spot, d, body.half, v);
          for (const dart of DARTS) {
            for (const sway of SWAYS) {
              const p = dartPos(area, spot, base, { x: dart.x + sway, y: dart.y }, body.half, body.tail, v);
              const label = `${area} ${spot} ${v} half=${body.half} tail=${body.tail}`;
              if (bad({ area, spot, v, body, base, p, label })) found.add(label);
            }
          }
        }
      }
    }
    return [...found];
  }

  test('走っても体が底にめり込まない', () => {
    expect(failures(({ area, spot, v, body, p }) => {
      for (let x = p.x - body.head; x <= p.x + body.tail; x += 2) {
        const floor = floorY(area, spot, x, v);
        // 体が入らないほど浅い所（釣れる直前の岸ぎわ）は除く
        if (floor - SHORES[area].surfaceY < body.half * 2) continue;
        // restY が底を見る範囲は体の形（half）で決まる
        if (x < p.x - bodyReach(body.half).head || x > p.x + bodyReach(body.half).tail) continue;
        if (p.y + body.half > floor + 0.001) return true;
      }
      return false;
    })).toEqual([]);
  });

  test('走っても水の上へ出ない', () => {
    expect(failures(({ area, spot, v, body, base, p }) => {
      const { surfaceY } = SHORES[area];
      if (floorY(area, spot, p.x, v) - surfaceY < body.half * 2) return false;
      return p.y < surfaceY + body.half - 0.001 && p.y < base.y - 0.001;
    })).toEqual([]);
  });

  test('走っても頭と尾が画面の中', () => {
    expect(failures(({ area, body, base, p }) => {
      const cam = chaseX(area, base.x, p.x, body.tail, body.big);
      return cam % 2 !== 0 || p.x - body.head - cam < 0 || p.x + body.tail - cam > 270 || cam > SHORES[area].width - 270;
    })).toEqual([]);
  });

  test('走らなければ今と同じ', () => {
    for (const [area, spot, v] of ALL) {
      for (const body of BODIES) {
        for (const d of DEPTHS.filter((x) => x <= 1)) {
          const base = fishPos(area, spot, d, body.half, v);
          expect(dartPos(area, spot, base, { x: 0, y: 0 }, body.half, body.tail, v), `${area} ${spot} ${d}`).toEqual(base);
          expect(chaseX(area, base.x, base.x, body.tail, body.big), `${area} ${spot} ${d}`).toBe(cameraX(area, base.x, body.big));
        }
      }
    }
  });
});
