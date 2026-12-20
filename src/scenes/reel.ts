import type { Fish } from '../core/types';
import { isThrashing, startReel, stepReel } from '../game/reel';
import type { ReelState } from '../game/reel';
import { playSfx } from '../audio/sfx';
import { fishScale } from '../render/fish-sprites';
import { reelRodBase } from '../render/player-frame';
import { drawFish, drawPlayerReel, drawReelBackground, fishHeadX } from '../render/placeholder';
import { LOGICAL_W } from '../render/viewport';
import type { GameContext } from './context';
import type { Scene } from './scene';

const SURFACE_Y = 150;
const FLOOR_Y = 420;
const FISH_X = 175;
/** 切れたあと歩く画面へ戻るまで（秒） */
const SNAP_TIME = 1;
/** 糸を巻く音の間隔（秒） */
const REEL_SFX_GAP = 0.14;

const LINE_WHITE = '#ffffff';
const LINE_YELLOW = '#ffe14a';
const LINE_RED = '#ff3b30';

export function lineColor(tension: number): string {
  return tension < 0.5 ? LINE_WHITE : tension < 0.8 ? LINE_YELLOW : LINE_RED;
}

function plot(p: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, w = 1): void {
  p.fillStyle = color;
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) {
    p.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), w, w);
  }
}

export function createReelScene(ctx: GameContext, fish: Fish): Scene {
  let state: ReelState = startReel(fish.fight, ctx.rng);
  const pressed = new Set<number>();
  let time = 0;
  let sfxClock = 0;
  let snapTimer = 0;

  return {
    update(dt) {
      time += dt;
      if (state.result === 'snapped') {
        snapTimer += dt;
        if (snapTimer >= SNAP_TIME) ctx.go('walk');
        return;
      }
      if (state.result !== 'playing') return;
      const holding = pressed.size > 0;
      state = stepReel(state, holding, dt, fish.fight, ctx.rng);
      if (holding) {
        sfxClock += dt;
        if (sfxClock >= REEL_SFX_GAP) {
          sfxClock = 0;
          playSfx('reel');
        }
      }
      if (state.result === 'caught') {
        const before = ctx.save.caught[fish.id] ?? 0;
        ctx.persist({ ...ctx.save, caught: { ...ctx.save.caught, [fish.id]: before + 1 } });
        playSfx('caught');
        ctx.go('caught', { fish, firstTime: before === 0 });
      } else if (state.result === 'snapped') {
        playSfx('snap');
      }
    },

    draw(p, ui) {
      drawReelBackground(p, fish.area, time);

      // 魚: 釣れるまで黒い影。暴れている間は左右に大きく揺らす
      const thrash = isThrashing(state);
      const sway = thrash ? Math.sin(time * 40) * 14 : Math.sin(time * 2) * 5;
      const fishX = FISH_X + sway;
      const fishY = SURFACE_Y + 12 + state.depth * (FLOOR_Y - SURFACE_Y - 12);
      const fled = state.result === 'snapped';
      if (!fled || snapTimer < SNAP_TIME * 0.6) {
        drawFish(p, fish, fled ? fishX + snapTimer * 220 : fishX, fishY, fishScale('reel', fish), true, time * 1000);
      }

      // 釣り人と竿: 張るほど竿がしなる
      const bend = state.tension * 26;
      const { x: baseX, y: baseY } = reelRodBase(42, SURFACE_Y, 2);
      const tipX = 125;
      const tipY = SURFACE_Y - 85 + bend;
      const midX = (baseX + tipX) / 2;
      const midY = (baseY + tipY) / 2 - 10 + bend * 0.4;
      // 竿を先に描き、拳をその上に重ねる（握っているので、拳が竿の後ろに見えない）
      plot(p, baseX, baseY, midX, midY, '#7d5530', 2);
      plot(p, midX, midY, tipX, tipY, '#7d5530', 2);
      drawPlayerReel(p, ctx.save.look, 42, SURFACE_Y, 2, state.tension);

      // 糸: 白 → 黄 → 赤。赤のときは震わせる
      if (!fled) {
        const color = lineColor(state.tension);
        const jitter = state.tension >= 0.8 ? Math.round(Math.sin(time * 60) * 1.5) : 0;
        plot(p, tipX, tipY, tipX + jitter, SURFACE_Y, color);
        plot(p, tipX + jitter, SURFACE_Y, fishHeadX(fish, fishX, fishScale('reel', fish)) + jitter, fishY, color);
      }

      if (fled) {
        ui.fillStyle = '#ffffff';
        ui.textAlign = 'center';
        ui.textBaseline = 'middle';
        ui.font = 'bold 28px sans-serif';
        ui.fillText('きれた…', LOGICAL_W / 2, 90);
      }
    },

    onPointer(e) {
      if (e.kind === 'down') pressed.add(e.id);
      else if (e.kind === 'up' || e.kind === 'cancel') pressed.delete(e.id);
    },
  };
}
