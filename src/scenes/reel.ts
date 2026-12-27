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
import { drawBubbles, drawFinger, drawFlickArrow } from '../render/reel-hints';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import { ANGLER_X, BIG_HALF, SMALL_HALF, bodyReach, chaseX, dartPos, fishPos, floorY, pickShape, restY, shadowHalf } from '../world/shore';
import type { GameContext } from './context';
import { fingerPose, hitFeel, startFeel, stepFeel } from './reel-feel';
import { INTRO_TIME, introCamera } from './reel-intro';
import type { Scene } from './scene';

/** 竿の先の x と、水面からの高さ */
const TIP_X = 125;
const TIP_UP = 85;
/** 逃げられたあと歩く画面へ戻るまで（秒） */
const LOST_TIME = 1.5;
/** 逃げた魚が沖へ泳ぐ速さ（px / 秒） */
const FLEE_SPEED = 220;
/** 落ち着いている魚の左右の揺れ（px） */
const SWAY = 4;
/** 走る魚・逃げる魚の、絵の動きの速さ */
const RUN_ANIM = 2.4;

/** はじく向きの矢印の位置 */
const ARROW_X = 135;
const ARROW_Y = 72;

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
  let animTime = 0;
  let feel = startFeel();
  // まだ 1 匹も釣っていない間だけ、指の手本を出す
  const tutorial = Object.keys(ctx.latestSave().caught).length === 0;
  let fingerTime = 0;
  const { surfaceY } = SHORES[fish.area];
  const inIntro = () => intro < INTRO_TIME - 1e-9;

  /** 規則の新しい状態を受け取り、走り始めと終わりを 1 度だけ扱う */
  function apply(next: ReelState): void {
    const prev = state;
    state = next;
    if (!prev.run && next.run) {
      playSfx('bite');
      feel = hitFeel(feel, 'pull');
    }
    // 走る・走り終えるで矢印の向きが変わるので、手本の指は始めからやり直す
    if (prev.run?.need !== next.run?.need) fingerTime = 0;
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
      const fast = state.run !== null || LOST_TEXT[state.result] !== undefined;
      animTime += dt * (fast ? RUN_ANIM : 1);
      feel = stepFeel(feel, state, dt);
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
      fingerTime += dt;
      apply(stepReel(state, dt, foe, ctx.rng));
    },

    draw(p, ui) {
      const lost = LOST_TEXT[state.result];
      const fled = lost !== undefined;
      // 絵の読み込みが遅いと釣っている途中で仮の絵から替わるので、魚の大きさは描くたびに見る
      const sprite = fishSprite(fish.id);
      const half = shadowHalf(fish.big, sprite?.h ?? null, fish.legend);
      // 大物と同じ幅の絵の魚（リュウグウノツカイ）も、尾が画面の右に出ないように左へ寄せる
      const long = fish.big || !!fish.legend || (sprite?.w ?? 0) >= 48;
      const reach = bodyReach(long ? Math.max(half, BIG_HALF) : half);
      const tail = reach.tail;
      const base = fishPos(fish.area, spot, feel.shown, half, shape);
      const dart = { x: feel.dart.x + Math.sin(time * 2) * SWAY, y: feel.dart.y };
      const at = dartPos(fish.area, spot, base, dart, half, tail, shape);
      // 画面は左右の揺れに付いて行かない。逃げられたら depth が変わらないので止まる
      const still = dartPos(fish.area, spot, base, feel.dart, half, tail, shape);
      const camX = introCamera(intro, chaseX(fish.area, base.x, still.x + SWAY, tail, long));

      // 画面の揺れは、ドット絵の層の中身だけ。端にすき間が出ないように、ずらす前の背景を下に敷く
      const jolt = feel.shake > 0 ? Math.round(Math.sin(time * 70) * 3) : 0;
      if (jolt !== 0) drawReelBg(p, fish.area, spot, camX, time, shape);
      p.save();
      p.translate(jolt, 0);
      drawReelBg(p, fish.area, spot, camX, time, shape);

      const fishX = at.x + (fled ? lostTimer * FLEE_SPEED : 0);
      const fishY = fled ? restY(fish.area, spot, fishX, at.y, half, shape) : at.y;
      const scale = fishScale('reel', fish);
      const x = Math.round(fishX - camX);
      const y = Math.round(fishY);
      drawFish(p, fish, x, y, scale, false, animTime * 1000);
      if (state.run && state.result === 'playing') {
        // 泡は水の中だけ
        p.save();
        p.beginPath();
        p.rect(0, surfaceY, LOGICAL_W, LOGICAL_H - surfaceY);
        p.clip();
        // 長い魚は、沖へ走るときの泡が体に重ならないように、体の分だけ後ろへ出す
        const back = long && state.run.need === 'left' ? reach.head - bodyReach(SMALL_HALF).head : 0;
        drawBubbles(p, x - back, y, state.run.need, time);
        p.restore();
      }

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
        const { x: headX, y: headY } = fishHead(fish, x, y, scale);
        const bendX = Math.round((tipX + headX) / 2) + jitter;
        const bendY = Math.round((tipY + headY) / 2);
        plot(p, tipX, tipY, bendX, bendY, color);
        plot(p, bendX, bendY, headX, headY, color);
      }
      p.restore();

      if (feel.flash) {
        const { good, left } = feel.flash;
        p.fillStyle = good ? `rgba(255,240,170,${left * 1.4})` : `rgba(255,60,40,${left * 1.2})`;
        p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }

      // 矢印・指・文字は、線がなめらかに見えるように文字の層へ描く
      if (state.result === 'playing' && !inIntro()) {
        const { run } = state;
        if (run) {
          const pop = Math.min(1, (run.total - run.left) * 8);
          const beat = 1 + Math.sin(time * 14) * 0.08;
          drawFlickArrow(ui, ARROW_X, ARROW_Y, run.need, 34 * pop * beat, '#ff7a2f', '#ffffff');
        } else {
          const drift = (time * 26) % 18;
          drawFlickArrow(ui, ARROW_X - drift, ARROW_Y, 'left', 17, 'rgba(255,255,255,0.8)', 'rgba(20,60,90,0.55)');
        }
        if (tutorial) {
          const pose = fingerPose(fingerTime, run?.need ?? 'left');
          drawFinger(ui, pose.x, pose.y, pose.down);
        }
      }
      if (lost !== undefined) {
        ui.textAlign = 'center';
        ui.textBaseline = 'middle';
        ui.font = 'bold 28px sans-serif';
        ui.lineJoin = 'round';
        ui.lineWidth = 7;
        ui.strokeStyle = 'rgba(6,30,48,0.85)';
        ui.strokeText(lost, LOGICAL_W / 2, 90);
        ui.fillStyle = '#ffffff';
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
      if (hit === 'good' || hit === 'wrong') feel = hitFeel(feel, hit);
      apply(next);
    },
  };
}
