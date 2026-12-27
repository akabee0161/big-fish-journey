// 足す魚の名簿（docs/fish-roster.json）の決まり。描画の列と、ゲームへの組み込みの両方がこの値を読む。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Fish, SpotKind } from '../core/types';
import { FISH } from './fish';

type RosterFish = Fish & { frame: [number, number]; mouth: boolean; lane: string };

const ROSTER = JSON.parse(readFileSync(join(__dirname, '..', '..', 'docs', 'fish-roster.json'), 'utf-8')) as RosterFish[];
const LANES = ['now', 'port', 'offshore', 'coral', 'deep'];
/** 新しい場所の水にある位置の種類（設計書 4 章）。今の 6 か所は fish.test.ts が地図から確かめる */
const NEW_AREA_SPOTS: Record<string, SpotKind[]> = {
  port: ['shore', 'deep', 'rock'],
  offshore: ['deep', 'current'],
  coral: ['shore', 'rock', 'deep'],
  deep: ['deep', 'rock'],
};

/** 大物ではないが、とても長いので 48×24 で描く魚（依頼者が決めた） */
const LONG_FISH = ['ryuuguunotsukai'];

describe('足す魚の名簿', () => {
  it('ID と名前が重ならない', () => {
    expect(new Set(ROSTER.map((f) => f.id)).size).toBe(ROSTER.length);
    expect(new Set(ROSTER.map((f) => f.name)).size).toBe(ROSTER.length);
  });

  it('名前はカタカナで、ゲームの別の ID の魚と重ならない', () => {
    for (const f of ROSTER) {
      expect(f.name, f.id).toMatch(/^[ァ-ヶー]+$/);
      expect(FISH.filter((g) => g.name === f.name && g.id !== f.id), f.id).toHaveLength(0);
    }
  });

  it('描画の列は 5 つのどれか。今の場所の魚は now、新しい場所の魚は場所と同じ名前', () => {
    for (const f of ROSTER) {
      expect(LANES, f.id).toContain(f.lane);
      expect(f.lane, f.id).toBe(f.area in NEW_AREA_SPOTS ? f.area : 'now');
    }
  });

  it('隠しボスは 1 匹だけで、80×40。大物・珍しい魚には数えず、どの位置にも出ない', () => {
    const legends = ROSTER.filter((f) => f.legend);
    expect(legends.map((f) => f.id)).toEqual(['jinbeizame']);
    expect(legends[0]).toMatchObject({ frame: [80, 40], big: false, rare: false, weights: {}, area: 'offshore' });
  });

  it('コマの大きさは、大物ととても長い魚が 48×24、ほかは 32×16 か 24×24', () => {
    for (const f of ROSTER.filter((x) => !x.legend)) {
      const sizes = f.big || LONG_FISH.includes(f.id) ? ['48x24'] : ['32x16', '24x24'];
      expect(sizes, f.id).toContain(f.frame.join('x'));
    }
  });

  it('ゲームの表にも入った魚は、名前・場所・重み・大物・珍しいが同じ', () => {
    for (const f of ROSTER) {
      const game = FISH.find((g) => g.id === f.id);
      if (!game) continue;
      const pick = (x: Fish) => ({ name: x.name, area: x.area, weights: x.weights, big: x.big, rare: x.rare, caughtScale: x.caughtScale, legend: x.legend });
      expect(pick(game), f.id).toEqual(pick(f));
    }
  });

  it('実物が小さく、釣れた画面で 3 倍にする魚は 4 種', () => {
    const small = ROSTER.filter((f) => f.caughtScale !== undefined);
    expect(small.map((f) => f.id).sort()).toEqual(['kakurekumanomi', 'kusafugu', 'mendako', 'tatsunootoshigo']);
    for (const f of small) expect(f.caughtScale, f.id).toBe(3);
  });

  it('ゲームの表と合わせて 92 種', () => {
    expect(new Set([...FISH, ...ROSTER].map((f) => f.id)).size).toBe(92);
  });

  it('新しい場所は、大物と珍しい魚が 1 種ずつで、重みはその場所の水にある位置だけ', () => {
    for (const [area, spots] of Object.entries(NEW_AREA_SPOTS)) {
      const inArea = ROSTER.filter((f) => (f.area as string) === area);
      expect(inArea.filter((f) => f.big), area).toHaveLength(1);
      expect(inArea.filter((f) => f.rare), area).toHaveLength(1);
      for (const f of inArea) for (const k of Object.keys(f.weights)) expect(spots, `${f.id} の ${k}`).toContain(k);
      for (const k of spots) {
        const regular = inArea.filter((f) => !f.big && !f.rare && (f.weights[k] ?? 0) > 0);
        expect(regular.length, `${area} の ${k}`).toBeGreaterThan(0);
      }
    }
  });
});
