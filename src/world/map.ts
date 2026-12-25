import type { AreaId, SpotKind, Vec2 } from '../core/types';
import { AREA_ORDER } from '../data/areas';
import { isAreaOpen } from '../game/progress';

/** マスの座標（整数）。プレイヤーの位置もこの単位で、マス (i, j) の中心を (i, j) とみなす */
export const START_POS: Vec2 = { x: 8, y: 84 };

export type Tile = {
  kind: 'ground' | 'sand' | 'block' | 'bridge' | 'gate' | 'water';
  spot?: SpotKind;
  area: AreaId | null;
};

export type WorldMap = {
  width: number;
  height: number;
  tile(x: number, y: number): Tile | null;
  /** 地形の元の文字（絵が木・岩・家を描き分けるため）。範囲の外は空の文字 */
  glyph(x: number, y: number): string;
};

/** areas の文字。0 はどの場所でもなく、1 からは AREA_ORDER の順。10 番目は a */
const AREA_GLYPHS = '0123456789a';

const TERRAIN: Record<string, Pick<Tile, 'kind' | 'spot'>> = {
  '.': { kind: 'ground' },
  s: { kind: 'sand' },
  T: { kind: 'block' },
  R: { kind: 'block' },
  P: { kind: 'block' }, // 針葉樹（けいりゅう）
  Y: { kind: 'block' }, // 陸の葦（ぬまの岸）
  C: { kind: 'block' }, // 崖（谷の両側・海岸）
  m: { kind: 'ground' }, // 干潟の泥
  k: { kind: 'ground' }, // 磯の岩場
  H: { kind: 'block' },
  q: { kind: 'ground' }, // 岸壁・防波堤
  d: { kind: 'bridge' }, // 桟橋
  B: { kind: 'block' }, // 船（下は水）
  L: { kind: 'block' }, // ヤシの木（さんごのうみ）
  '=': { kind: 'bridge' },
  g: { kind: 'gate' },
  '~': { kind: 'water', spot: 'shore' },
  w: { kind: 'water', spot: 'deep' },
  v: { kind: 'water', spot: 'weed' },
  r: { kind: 'water', spot: 'rock' },
  c: { kind: 'water', spot: 'current' },
};

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((r) => typeof r === 'string');
}

/** terrain と areas の同じ大きさの文字の行から作る。おかしければ、行と列を書いた Error */
export function loadWorld(raw: unknown): WorldMap {
  const o = raw as { terrain?: unknown; areas?: unknown } | null;
  if (!o || !isStringArray(o.terrain) || !isStringArray(o.areas)) {
    throw new Error('world: terrain と areas は文字の行の配列でなければならない');
  }
  const { terrain, areas } = o;
  if (terrain.length === 0 || terrain.length !== areas.length) {
    throw new Error(`world: terrain は ${terrain.length} 行、areas は ${areas.length} 行で、大きさが合わない`);
  }
  const width = terrain[0]!.length;
  const tiles: Tile[] = [];
  for (let y = 0; y < terrain.length; y++) {
    const t = terrain[y]!;
    const a = areas[y]!;
    if (t.length !== width) throw new Error(`world: terrain の ${y + 1} 行は ${t.length} 文字（${width} 文字のはず）`);
    if (a.length !== width) throw new Error(`world: areas の ${y + 1} 行は ${a.length} 文字（${width} 文字のはず）`);
    for (let x = 0; x < width; x++) {
      const tc = t[x]!;
      const ac = a[x]!;
      const def = TERRAIN[tc];
      if (!def) throw new Error(`world: terrain の ${y + 1} 行 ${x + 1} 列に知らない文字 '${tc}'`);
      const areaNo = AREA_GLYPHS.indexOf(ac);
      if (areaNo < 0) throw new Error(`world: areas の ${y + 1} 行 ${x + 1} 列に知らない文字 '${ac}'`);
      const area = areaNo === 0 ? null : AREA_ORDER[areaNo - 1]!;
      if (def.kind === 'gate' && area === null) {
        throw new Error(`world: 門の ${y + 1} 行 ${x + 1} 列に、開く場所の文字（1〜9・a）が無い`);
      }
      tiles.push(def.spot ? { kind: def.kind, spot: def.spot, area } : { kind: def.kind, area });
    }
  }
  const height = terrain.length;
  const rows = terrain;
  return {
    width,
    height,
    tile(x, y) {
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= width || y >= height) return null;
      return tiles[y * width + x] ?? null;
    },
    glyph(x, y) {
      return rows[y]?.[x] ?? '';
    },
  };
}

/** 地面・砂・橋と、開いた場所の門 */
export function isWalkable(map: WorldMap, x: number, y: number, caught: Record<string, number>): boolean {
  const t = map.tile(x, y);
  if (!t) return false;
  if (t.kind === 'ground' || t.kind === 'sand' || t.kind === 'bridge') return true;
  if (t.kind === 'gate') return t.area !== null && isAreaOpen(t.area, caught);
  return false;
}
