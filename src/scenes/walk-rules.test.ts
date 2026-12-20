import { describe, expect, test } from 'vitest';
import { AREAS } from '../data/areas';
import worldJson from '../data/world.json';
import { bigFishOf } from '../game/progress';
import { START_POS, loadWorld } from '../world/map';
import { canOpenZukan, isSameCast, startCellFor } from './walk-rules';

describe('isSameCast（待っている間に同じ水を押しても、待ちをやり直さない）', () => {
  const target = { x: 13, y: 44 };
  test('ウキから 1 マス以内（斜めも）は同じ投げ', () => {
    expect(isSameCast(target, { x: 13, y: 44 })).toBe(true);
    expect(isSameCast(target, { x: 14, y: 45 })).toBe(true);
  });
  test('2 マス以上離れていれば別の投げ', () => {
    expect(isSameCast(target, { x: 15, y: 44 })).toBe(false);
  });
});

describe('startCellFor（保存された位置から始めてよいか）', () => {
  const world = loadWorld(worldJson);
  const pondSpot = { x: AREAS.pond.requester.x, y: AREAS.pond.requester.y };
  const brookSpot = { x: AREAS.brook.requester.x, y: AREAS.brook.requester.y };

  test('保存が無ければ START_POS', () => {
    expect(startCellFor(world, null, {})).toEqual(START_POS);
  });
  test('歩いて行ける保存位置はそのまま使う', () => {
    expect(startCellFor(world, pondSpot, {})).toEqual(pondSpot);
  });
  test('まだ開いていない場所の中（大物の記録が消えた保存）は START_POS に戻す', () => {
    expect(startCellFor(world, brookSpot, {})).toEqual(START_POS);
  });
  test('その場所が開いていれば、中の保存位置を使う', () => {
    expect(startCellFor(world, brookSpot, { [bigFishOf('pond').id]: 1 })).toEqual(brookSpot);
  });
  test('歩けないマス・範囲の外は START_POS', () => {
    expect(startCellFor(world, { x: 0, y: 0 }, {})).toEqual(START_POS);
    expect(startCellFor(world, { x: 999, y: 999 }, {})).toEqual(START_POS);
  });
});

describe('canOpenZukan（ウキが沈んでいる間は図鑑へ移らない）', () => {
  test('沈んでいる間だけ false', () => {
    expect(canOpenZukan(null)).toBe(true);
    expect(canOpenZukan({ sinkLeft: null })).toBe(true);
    expect(canOpenZukan({ sinkLeft: 0.3 })).toBe(false);
  });
});
