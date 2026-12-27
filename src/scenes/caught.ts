import type { Fish } from '../core/types';
import { sfxSeconds } from '../audio/sfx';
import { cancelPendingVoice, playVoice } from '../audio/voice';
import { showTo } from '../game/journey';
import { nextCelebration } from '../game/progress';
import { fitFont } from '../render/fit-text';
import { fishScale } from '../render/fish-sprites';
import { bob, drawIcon } from '../render/icons';
import { drawFish, drawPerson } from '../render/placeholder';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import type { GameContext } from './context';
import { canDismiss } from './dismiss';
import type { Scene } from './scene';

const SHOW_TO = { carpenter: 'だいくさんに', port: 'せんちょうに', deep: 'はかせに' };

export function createCaughtScene(ctx: GameContext, fish: Fish, firstTime: boolean): Scene {
  let time = 0;
  const listener = showTo(fish, firstTime);
  // 釣れたときの効果音が終わってから読み上げる
  playVoice(fish.id, sfxSeconds('caught'));
  return {
    update(dt) {
      time += dt;
    },

    draw(p, ui) {
      p.fillStyle = fish.big || fish.legend ? '#ffe9a8' : '#d8f0fa';
      p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      // 光
      p.fillStyle = 'rgba(255, 255, 255, 0.5)';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + time * 0.5;
        p.fillRect(Math.round(LOGICAL_W / 2 + Math.cos(a) * 100), Math.round(190 + Math.sin(a) * 100), 6, 6);
      }
      const bounce = Math.round(Math.sin(time * 4) * 4);
      drawFish(p, fish, LOGICAL_W / 2 - (fish.legend ? 0 : 10), 190 + bounce, fishScale('caught', fish), false, time * 1000);

      if (firstTime) {
        p.fillStyle = '#e03a3a';
        p.fillRect(16, 40, 112, 34);
        p.fillStyle = '#ffd54a';
        p.fillRect(16, 40, 112, 4);
      }
      if (listener) {
        // 見せに行く相手
        p.fillStyle = '#ffffff';
        p.fillRect(24, 322, 222, 86);
        p.fillStyle = '#b98a2e';
        p.fillRect(24, 322, 222, 3);
        p.fillRect(24, 405, 222, 3);
        p.save();
        p.translate(64, 400);
        p.scale(2, 2);
        drawPerson(p, listener, 0, 0, time * 1000);
        p.restore();
      }

      ui.textAlign = 'center';
      ui.textBaseline = 'middle';
      if (firstTime) {
        ui.fillStyle = '#ffffff';
        ui.font = 'bold 20px sans-serif';
        ui.fillText('はじめて！', 72, 58);
      }
      ui.fillStyle = '#4a3200';
      fitFont(ui, fish.name, 40, LOGICAL_W - 20);
      ui.fillText(fish.name, LOGICAL_W / 2, 290);
      if (listener) {
        ui.font = 'bold 17px sans-serif';
        ui.fillText(SHOW_TO[listener], 164, 352);
        ui.fillText('みせに いこう！', 164, 378);
      }
      if (canDismiss(time)) drawIcon(ui, 'down', 119, 426 + bob(time, 6), 32, '#7a5a20'); // 押して進めるようになってから
    },

    onPointer(e) {
      if (e.kind !== 'down' || !canDismiss(time)) return;
      cancelPendingVoice(); // 鳴り始める前に先へ進んだら鳴らさない
      // 別のタブで見たお祝いをもう一度出さないように、最新のセーブで決める
      const celebration = nextCelebration(ctx.latestSave());
      if (celebration) ctx.go('clear', celebration);
      else ctx.go('walk');
    },
  };
}
