import { describe, expect, test } from 'vitest';
import { fishById } from '../data/fish';
import { nextStep, notYetSteps, talkSteps } from './talk-steps';

const funa = fishById('funa')!;

describe('会話の順番', () => {
  test('頼むとき: 頼む人が魚の絵つきで頼み、主人公が返す', () => {
    expect(talkSteps({ kind: 'ask', fish: funa })).toEqual([
      { speaker: 'requester', lines: [`${funa.name}を`, 'つって きて！'], fish: funa },
      { speaker: 'player', lines: ['うん！ まかせて！'], fish: null },
    ]);
  });

  test('お礼の 1 回目: 主人公が喜ぶ', () => {
    expect(talkSteps({ kind: 'thanks', area: 'pond', firstTime: true })).toEqual([
      { speaker: 'requester', lines: ['ありがとう！', 'おおものは', 'ここに いるよ'], fish: null },
      { speaker: 'player', lines: ['やったあ！'], fish: null },
    ]);
  });

  test('2 回目以降: 返事なし', () => {
    expect(talkSteps({ kind: 'thanks', area: 'pond', firstTime: false })).toEqual([
      { speaker: 'requester', lines: ['おおものは', 'ここに いるよ'], fish: null },
    ]);
  });

  test('返事があれば 2 回、無ければ 1 回押すと閉じる', () => {
    const ask = talkSteps({ kind: 'ask', fish: funa });
    expect(nextStep(ask, 0)).toBe(1);
    expect(nextStep(ask, 1)).toBeNull();
    expect(nextStep(talkSteps({ kind: 'thanks', area: 'pond', firstTime: false }), 0)).toBeNull();
  });

  test('まだ船に乗れないときは船長が 1 回だけ話す', () => {
    expect(notYetSteps()).toEqual([
      { speaker: 'requester', lines: ['まだ のれないよ', 'ここの おおものを', 'つったら のせるね'], fish: null },
    ]);
  });
});
