import { describe, expect, test } from 'vitest';
import { AREAS } from '../data/areas';
import worldJson from '../data/world.json';
import { bigFishOf } from '../game/progress';
import { START_POS, isWalkable, loadWorld } from '../world/map';
import { reachableBySea } from '../world/sail';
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
  test('船の上の保存は、タチウオ を釣っていればそのまま、いなければ START_POS', () => {
    const upToPort = (['pond', 'brook', 'stream', 'beach', 'tideflat', 'rocky'] as const).map((a) => [bigFishOf(a).id, 1]);
    const deck = { x: 12, y: 155 };
    expect(startCellFor(world, deck, Object.fromEntries(upToPort))).toEqual(START_POS);
    expect(startCellFor(world, deck, Object.fromEntries([...upToPort, [bigFishOf('port').id, 1]]))).toEqual(deck);
  });
  test('さんごのうみ の島の保存は、クロマグロ を釣っていればそのまま、いなければ START_POS', () => {
    const upToPort = (['pond', 'brook', 'stream', 'beach', 'tideflat', 'rocky', 'port'] as const).map((a) => [bigFishOf(a).id, 1]);
    const island = { x: 40, y: 158 };
    expect(startCellFor(world, island, Object.fromEntries(upToPort))).toEqual(START_POS);
    expect(startCellFor(world, island, Object.fromEntries([...upToPort, [bigFishOf('offshore').id, 1]]))).toEqual(island);
  });
  test('しんかい の船の上の保存は、メガネモチノウオ を釣っていればそのまま、いなければ START_POS', () => {
    const upToOffshore = (['pond', 'brook', 'stream', 'beach', 'tideflat', 'rocky', 'port', 'offshore'] as const).map((a) => [bigFishOf(a).id, 1]);
    const deck = { x: 71, y: 153 };
    expect(startCellFor(world, deck, Object.fromEntries(upToOffshore))).toEqual(START_POS);
    expect(startCellFor(world, deck, Object.fromEntries([...upToOffshore, [bigFishOf('coral').id, 1]]))).toEqual(deck);
  });
  test('歩けないマス・範囲の外は START_POS', () => {
    expect(startCellFor(world, { x: 0, y: 0 }, {})).toEqual(START_POS);
    expect(startCellFor(world, { x: 999, y: 999 }, {})).toEqual(START_POS);
  });
  test('前の地図で保存された位置は、新しい地図で水・木・閉じた場所になっても START_POS から行ける所に戻る', () => {
    const before = [{ x: 30, y: 76 }, { x: 17, y: 47 }, { x: 22, y: 5 }, { x: 13, y: 74 }];
    const opened = { [bigFishOf('pond').id]: 1, [bigFishOf('brook').id]: 1 };
    for (const saved of before) {
      for (const caught of [{}, opened]) {
        const cell = startCellFor(world, saved, caught);
        expect(isWalkable(world, cell.x, cell.y, caught), `${saved.x},${saved.y}`).toBe(true);
        expect(reachableBySea(world, caught).has(cell.y * world.width + cell.x)).toBe(true);
      }
    }
    // 前の いそ の岩場は、新しい地図では松林
    const rockyOpen = Object.fromEntries((['pond', 'brook', 'stream', 'beach', 'tideflat'] as const).map((a) => [bigFishOf(a).id, 1]));
    expect(startCellFor(world, { x: 44, y: 118 }, rockyOpen)).toEqual(START_POS);
    // 前の地図の開始位置・ぬまの頼む人の位置は、新しい地図では崖の中。START_POS に戻る
    expect(startCellFor(world, { x: 30, y: 76 }, {})).toEqual(START_POS);
    expect(startCellFor(world, { x: 13, y: 74 }, {})).toEqual(START_POS);
  });
});

describe('canOpenZukan（ウキが沈んでいる間は図鑑へ移らない）', () => {
  test('沈んでいる間だけ false', () => {
    expect(canOpenZukan(null)).toBe(true);
    expect(canOpenZukan({ sinkLeft: null })).toBe(true);
    expect(canOpenZukan({ sinkLeft: 0.3 })).toBe(false);
  });
});
