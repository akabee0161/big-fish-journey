// 会話の順番（だれが何を言うか・何回押すと閉じるか）。描画は scenes/walk.ts。
import type { Fish } from '../core/types';
import type { TalkResult } from './requests';

export type Speaker = 'requester' | 'player';
export type TalkStep = { speaker: Speaker; lines: string[]; fish: Fish | null };

const say = (speaker: Speaker, lines: string[], fish: Fish | null = null): TalkStep => ({ speaker, lines, fish });

export function talkSteps(result: TalkResult): TalkStep[] {
  if (result.kind === 'ask') {
    return [
      say('requester', [`${result.fish.name}を`, 'つって きて！'], result.fish),
      say('player', ['うん！ まかせて！']),
    ];
  }
  if (!result.firstTime) return [say('requester', ['おおものは', 'ここに いるよ'])];
  return [
    say('requester', ['ありがとう！', 'おおものは', 'ここに いるよ']),
    say('player', ['やったあ！']),
  ];
}

/** みなと の船に、まだ乗れないとき（船長の言葉） */
export function notYetSteps(): TalkStep[] {
  return [say('requester', ['まだ のれないよ', 'ここの おおものを', 'つったら のせるね'])];
}

/** 次の番号。もう無ければ null（閉じる） */
export function nextStep(steps: readonly TalkStep[], index: number): number | null {
  return index + 1 < steps.length ? index + 1 : null;
}
