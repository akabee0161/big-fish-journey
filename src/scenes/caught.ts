import type { AreaId, Fish } from '../core/types';
import { sfxSeconds } from '../audio/sfx';
import { cancelPendingVoice, playVoice } from '../audio/voice';
import { nextCelebration, openedArea } from '../game/progress';
import { fitFont } from '../render/fit-text';
import { fishScale } from '../render/fish-sprites';
import { drawFish } from '../render/placeholder';
import { standSprite } from '../render/tile-sprites';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import { SAIL_STOPS } from '../world/sail';
import type { GameContext } from './context';
import { canDismiss } from './dismiss';
import type { Scene } from './scene';

/** 大物をはじめて釣って、つぎの場所が開くときの絵: なおった橋 */
function drawMendedBridge(p: CanvasRenderingContext2D): void {
  p.fillStyle = '#2a6fb0';
  p.fillRect(LOGICAL_W / 2 - 40, 330, 80, 22);
  p.fillStyle = '#a9794a';
  p.fillRect(LOGICAL_W / 2 - 46, 326, 92, 8);
  p.fillRect(LOGICAL_W / 2 - 46, 348, 92, 8);
  p.fillStyle = '#7d5530';
  for (let x = -40; x < 40; x += 10) p.fillRect(LOGICAL_W / 2 + x, 334, 6, 14);
}

/** 船で行く場所が開くときの絵: みなと の船 */
function drawReadyBoat(p: CanvasRenderingContext2D): void {
  const cx = LOGICAL_W / 2;
  p.fillStyle = '#2a6fb0';
  p.fillRect(cx - 46, 322, 92, 92);
  const boat = standSprite('boat');
  if (boat) {
    p.drawImage(boat, cx - boat.width / 2, 326);
    return;
  }
  p.fillStyle = '#f4f6fa';
  p.fillRect(cx - 18, 340, 36, 66);
  p.fillStyle = '#3d7fbb';
  p.fillRect(cx - 14, 354, 28, 46);
}

/** 船で行く場所（みなと は歩いて行く） */
const bySea = (area: AreaId) => area !== 'port' && SAIL_STOPS.some((s) => s.area === area);

export function createCaughtScene(ctx: GameContext, fish: Fish, firstTime: boolean): Scene {
  let time = 0;
  const opened = openedArea(fish, firstTime);
  // 釣れたときの効果音が終わってから読み上げる
  playVoice(fish.id, sfxSeconds('caught'));
  return {
    update(dt) {
      time += dt;
    },

    draw(p, ui) {
      p.fillStyle = fish.big ? '#ffe9a8' : '#d8f0fa';
      p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      // 光
      p.fillStyle = 'rgba(255, 255, 255, 0.5)';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + time * 0.5;
        p.fillRect(Math.round(LOGICAL_W / 2 + Math.cos(a) * 100), Math.round(190 + Math.sin(a) * 100), 6, 6);
      }
      const bounce = Math.round(Math.sin(time * 4) * 4);
      drawFish(p, fish, LOGICAL_W / 2 - 10, 190 + bounce, fishScale('caught', fish), false, time * 1000);

      if (firstTime) {
        p.fillStyle = '#e03a3a';
        p.fillRect(16, 40, 112, 34);
        p.fillStyle = '#ffd54a';
        p.fillRect(16, 40, 112, 4);
      }
      if (opened) (bySea(opened) ? drawReadyBoat : drawMendedBridge)(p);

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
      ui.font = 'bold 16px sans-serif';
      ui.fillStyle = '#7a5a20';
      ui.fillText('さわって すすむ', LOGICAL_W / 2, LOGICAL_H - 40);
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
