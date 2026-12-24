import type { AreaId, Fight, Fish, SpotKind } from '../core/types';
import { AREA_ORDER } from './areas';
import raw from './fish.json';

const SPOTS: SpotKind[] = ['shore', 'deep', 'weed', 'rock', 'current'];

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isRange(v: unknown): v is [number, number] {
  return Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n)) && v[0] <= v[1];
}

/** 不正なら、どの魚のどの欄かを書いた Error を投げる */
export function validateFish(input: unknown): Fish[] {
  if (!Array.isArray(input)) throw new Error('魚の表が配列ではない');
  return input.map((item, i) => {
    const o = isObj(item) ? item : {};
    const id = typeof o.id === 'string' ? o.id : `#${i}`;
    const bad = (field: string): never => {
      throw new Error(`魚 ${id} の欄 ${field} が不正または欠けている`);
    };
    if (typeof o.id !== 'string') bad('id');
    if (typeof o.name !== 'string' || o.name === '') bad('name');
    if (typeof o.area !== 'string' || !AREA_ORDER.includes(o.area as AreaId)) bad('area');
    if (!isObj(o.weights)) bad('weights');
    const weights: Fish['weights'] = {};
    for (const [k, v] of Object.entries(o.weights as Record<string, unknown>)) {
      if (!SPOTS.includes(k as SpotKind) || typeof v !== 'number' || !(v >= 0)) bad(`weights.${k}`);
      weights[k as SpotKind] = v as number;
    }
    if (typeof o.big !== 'boolean') bad('big');
    if (typeof o.rare !== 'boolean') bad('rare');
    if (typeof o.color !== 'string') bad('color');
    const scale = o.caughtScale;
    if (scale !== undefined && !(Number.isInteger(scale) && (scale as number) >= 1 && (scale as number) <= 4)) bad('caughtScale');
    const f = o.fight;
    if (!isObj(f)) return bad('fight');
    if (typeof f.strength !== 'number' || !(f.strength >= 0 && f.strength <= 1)) bad('fight.strength');
    if (!isRange(f.interval)) bad('fight.interval');
    if (!isRange(f.duration)) bad('fight.duration');
    if (typeof f.reelSpeed !== 'number' || !(f.reelSpeed > 0)) bad('fight.reelSpeed');
    return {
      id: o.id as string,
      name: o.name as string,
      area: o.area as AreaId,
      weights,
      big: o.big as boolean,
      rare: o.rare as boolean,
      fight: f as unknown as Fight,
      color: o.color as string,
      ...(scale === undefined ? {} : { caughtScale: scale as number }),
    };
  });
}

export const FISH: Fish[] = validateFish(raw);

export function fishById(id: string): Fish | undefined {
  return FISH.find((f) => f.id === id);
}
