import { describe, expect, test } from 'vitest';
import { AREA_ORDER, AREAS } from '../data/areas';
import { fishById } from '../data/fish';
import { emptySave } from '../save/save';
import { hintVisible, talkTo } from './requests';

describe('talkTo', () => {
  test('頼まれた魚を釣っていなければ ask で、セーブは変わらない', () => {
    const save = emptySave();
    const { result, save: next } = talkTo('pond', save);
    expect(result).toEqual({ kind: 'ask', fish: fishById(AREAS.pond.requester.wantFishId) });
    expect(next).toEqual(save);
  });

  test('釣っていれば thanks で、requestsDone に足される。2 回目は firstTime: false', () => {
    const save = { ...emptySave(), caught: { [AREAS.pond.requester.wantFishId]: 1 } };
    const first = talkTo('pond', save);
    expect(first.result).toEqual({ kind: 'thanks', area: 'pond', firstTime: true });
    expect(first.save.requestsDone).toEqual(['pond']);
    const second = talkTo('pond', first.save);
    expect(second.result).toEqual({ kind: 'thanks', area: 'pond', firstTime: false });
    expect(second.save.requestsDone).toEqual(['pond']);
  });

  test('元のセーブは書き換えない', () => {
    const save = { ...emptySave(), caught: { [AREAS.pond.requester.wantFishId]: 1 } };
    talkTo('pond', save);
    expect(save.requestsDone).toEqual([]);
  });
});

describe('hintVisible', () => {
  test('requestsDone に入っていれば true', () => {
    expect(hintVisible('brook', emptySave())).toBe(false);
    expect(hintVisible('brook', { ...emptySave(), requestsDone: ['brook'] })).toBe(true);
  });
});

describe('頼む魚のデータ', () => {
  test("every request is catchable before the requester's big fish", () => {
    AREA_ORDER.forEach((area, i) => {
      const fish = fishById(AREAS[area].requester.wantFishId);
      expect(fish, area).toBeDefined();
      const reachable = i === 0 ? ['pond'] : AREA_ORDER.slice(0, i);
      expect(reachable, `${area} の頼む魚 ${fish!.id}（${fish!.area}）`).toContain(fish!.area);
    });
  });

  test('wantFishId は大物でない', () => {
    for (const a of AREA_ORDER) expect(fishById(AREAS[a].requester.wantFishId)!.big, a).toBe(false);
  });
});
