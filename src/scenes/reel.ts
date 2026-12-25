import type { Fish, SpotKind } from '../core/types';
import { SHORES } from '../data/shores';
import { readFlick } from '../game/flick';
import type { Finger } from '../game/flick';
import { flickReel, foeOf, rollLuck, startReel, stepReel } from '../game/reel';
import type { ReelResult, ReelState } from '../game/reel';
import { playSfx } from '../audio/sfx';
import { preloadVoice } from '../audio/voice';
import { fishSprite, fishScale } from '../render/fish-sprites';
import { reelRodBase } from '../render/player-frame';
import { drawFish, drawPlayerReel, fishHead } from '../render/placeholder';
import { drawReelBg } from '../render/reel-bg';
import { LOGICAL_W } from '../render/viewport';
import { ANGLER_X, cameraX, fishPos, floorY, pickShape, restY, shadowHalf } from '../world/shore';
import type { GameContext } from './context';
import { INTRO_TIME, introCamera } from './reel-intro';
import type { Scene } from './scene';

/** 竿の先の x と、水面からの高さ */
const TIP_X = 125;
const TIP_UP = 85;
/** 逃げられたあと歩く画面へ戻るまで（秒） */
const LOST_TIME = 1.5;
/** 逃げた魚が沖へ泳ぐ速さ（px / 秒） */
const FLEE_SPEED = 220;

const LINE_WHITE = '#ffffff';
const LINE_YELLOW = '#ffe14a';
const LINE_RED = '#ff3b30';

const LOST_TEXT: Partial<Record<ReelResult, string>> = {
  snapped: 'いとが きれた…',
  away: 'とおくへ にげた…',
  slipped: 'はりが はずれた…',
};

export type ReelArg = { fish: Fish; spot: SpotKind };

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

export function createReelScene(ctx: GameContext, { fish, spot }: ReelArg): Scene {
  preloadVoice(fish.id);
  // 運と強さは、かかったときに 1 度だけ決める
  const foe = foeOf(fish, rollLuck(ctx.rng), ctx.escapes);
  let state: ReelState = startReel(ctx.rng);
  // 底の形は投げるたびに選ぶ
  const shape = pickShape(fish.area, spot, ctx.rng);
  let finger: Finger | null = null;
  let time = 0;
  let intro = 0;
  let lostTimer = 0;
  const { surfaceY } = SHORES[fish.area];
  const inIntro = () => intro < INTRO_TIME - 1e-9;

  /** 規則の新しい状態を受け取り、走り始めと終わりを 1 度だけ扱う */
  function apply(next: ReelState): void {
    const prev = state;
    state = next;
    if (!prev.run && next.run) playSfx('bite');
    if (prev.result !== 'playing' || next.result === 'playing') return;
    if (next.result === 'caught') {
      ctx.escapes = 0;
      // 別のタブで進んだ記録を消さないよう、保存済みの最新に足す
      const latest = ctx.latestSave();
      const before = latest.caught[fish.id] ?? 0;
      ctx.persist({ ...latest, caught: { ...latest.caught, [fish.id]: before + 1 } });
      playSfx('caught');
      ctx.go('caught', { fish, firstTime: before === 0 });
    } else {
      ctx.escapes += 1;
      playSfx('snap');
    }
  }

  return {
    update(dt) {
      time += dt;
      if (state.result !== 'playing') {
        if (state.result === 'caught') return;
        lostTimer += dt;
        if (lostTimer >= LOST_TIME) ctx.go('walk');
        return;
      }
      // 始まりの動きの間は釣りを進めない
      if (inIntro()) {
        intro += dt;
        return;
      }
      apply(stepReel(state, dt, foe, ctx.rng));
    },

    draw(p, ui) {
      const lost = LOST_TEXT[state.result];
      const fled = lost !== undefined;
      // 絵の読み込みが遅いと釣っている途中で仮の絵から替わるので、影の高さは描くたびに見る
      const sprite = fishSprite(fish.id);
      const half = shadowHalf(!!fish.big, sprite?.h ?? null);
      // 大物と同じ幅の絵の魚（リュウグウノツカイ）も、尾が画面の右に出ないように左へ寄せる
      const long = fish.big || (sprite?.w ?? 0) >= 48;
      const base = fishPos(fish.area, spot, state.depth, half, shape);
      // 画面は揺れに付いて行かない。逃げられたら depth が変わらないので止まる
      const camX = introCamera(intro, cameraX(fish.area, base.x, long));
      drawReelBg(p, fish.area, spot, camX, time, shape);

      // 魚: 釣れるまで黒い影。走っている間は左右に大きく揺らし、底にめり込まないようにする
      const sway = state.run ? Math.sin(time * 40) * 14 : Math.sin(time * 2) * 5;
      const fishX = base.x + sway + (fled ? lostTimer * FLEE_SPEED : 0);
      const fishY = restY(fish.area, spot, fishX, base.y, half, shape);
      const scale = fishScale('reel', fish);
      drawFish(p, fish, Math.round(fishX - camX), Math.round(fishY), scale, true, time * 1000);

      // 釣り人と竿: 張るほど竿がしなる
      const anglerX = ANGLER_X - camX;
      const foot = Math.round(floorY(fish.area, spot, ANGLER_X, shape));
      const bend = state.tension * 26;
      const { x: baseX, y: baseY } = reelRodBase(anglerX, foot, 2);
      const tipX = TIP_X - camX;
      const tipY = surfaceY - TIP_UP + bend;
      const midX = (baseX + tipX) / 2;
      const midY = (baseY + tipY) / 2 - 10 + bend * 0.4;
      // 竿を先に描き、拳をその上に重ねる（握っているので、拳が竿の後ろに見えない）
      plot(p, baseX, baseY, midX, midY, '#7d5530', 2);
      plot(p, midX, midY, tipX, tipY, '#7d5530', 2);
      drawPlayerReel(p, ctx.save.look, anglerX, foot, 2, state.tension);

      // 糸: 竿の先から魚の頭まで。白 → 黄 → 赤。赤のときは震わせる
      if (!fled) {
        const color = lineColor(state.tension);
        const jitter = state.tension >= 0.8 ? Math.round(Math.sin(time * 60) * 2) : 0;
        const { x: headX, y: headY } = fishHead(fish, Math.round(fishX - camX), Math.round(fishY), scale);
        const bendX = Math.round((tipX + headX) / 2) + jitter;
        const bendY = Math.round((tipY + headY) / 2);
        plot(p, tipX, tipY, bendX, bendY, color);
        plot(p, bendX, bendY, headX, headY, color);
      }

      if (lost !== undefined) {
        ui.fillStyle = '#ffffff';
        ui.textAlign = 'center';
        ui.textBaseline = 'middle';
        ui.font = 'bold 28px sans-serif';
        ui.fillText(lost, LOGICAL_W / 2, 90);
      }
    },

    onPointer(e) {
      const read = readFlick(finger, e);
      finger = read.finger;
      // 始まりの間から押している指は、離すまで数えない
      if (inIntro()) {
        if (finger) finger = { ...finger, used: true };
        return;
      }
      if (!read.dir || state.result !== 'playing') return;
      const { state: next, hit } = flickReel(state, read.dir, foe, ctx.rng);
      if (hit === 'good') playSfx('reel');
      apply(next);
    },
  };
}
