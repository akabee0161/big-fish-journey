// 結び。ジンベエザメを海へ帰し、暗転して、ぬま のおじいさんに話す。見終えたことは、このあとの最後のお祝いで残す。
import { LEGEND } from '../data/fish';
import { homeSteps, nextStep, releaseSteps } from '../game/journey';
import { fishScale } from '../render/fish-sprites';
import { drawFish } from '../render/placeholder';
import { drawReelBg } from '../render/reel-bg';
import { drawTalkStep } from '../render/talk-view';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import type { GameContext } from './context';
import { canDismiss } from './dismiss';
import { sailFade } from './sail-menu';
import type { Scene } from './scene';

/** 海へ帰る泳ぎ: 始めの位置・高さ・加速（論理 px / 秒²） */
const SWIM = { x: 108, y: 252, pull: 50 };

export function createEndingScene(ctx: GameContext): Scene {
  const [release, home] = [releaseSteps(), homeSteps()];
  let time = 0;
  let part: 'release' | 'fade' | 'home' | 'done' = 'release';
  let index = 0;
  /** 暗転の始まりからの秒 */
  let fade = 0;
  /** いまの段が出た時刻。読む前に進まないようにする段（海へ帰す 2 段と、暗転の後の 1 段目）で使う */
  let shownAt = 0;
  /** 泳ぎ始めた時刻 */
  let swimAt = Infinity;

  const ready = () => (part === 'home' && index > 0) || canDismiss(time - shownAt);

  function advance(): void {
    const next = nextStep(part === 'release' ? release : home, index);
    if (next !== null) {
      index = next;
      shownAt = time;
      if (part === 'release') swimAt = time;
    } else if (part === 'release') {
      part = 'fade';
    } else {
      part = 'done';
      ctx.go('clear', 'legend');
    }
  }

  return {
    update(dt) {
      time += dt;
      if (part !== 'fade') return;
      fade += dt;
      if (!sailFade(fade).done) return;
      part = 'home';
      index = 0;
      shownAt = time;
    },

    draw(p, ui) {
      const { dark, arrived } = part === 'fade' ? sailFade(fade) : { dark: 0, arrived: part !== 'release' };
      drawReelBg(p, arrived ? 'pond' : 'offshore', 'deep', 0, time);
      if (!arrived && swimAt < Infinity) {
        const t = time - swimAt;
        drawFish(p, LEGEND, SWIM.x - (SWIM.pull * t * t) / 2, SWIM.y + Math.round(Math.sin(t * 3) * 3), fishScale('reel', LEGEND), false, time * 1000);
      }
      if (part === 'fade') {
        p.fillStyle = `rgba(0, 0, 0, ${dark})`;
        p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
        return;
      }
      const steps = part === 'release' ? release : home;
      drawTalkStep(p, ui, { who: part === 'release' ? null : 'pond', step: steps[index]!, look: ctx.save.look, time, ready: ready() });
    },

    onPointer(e) {
      if (e.kind !== 'down' || part === 'fade' || part === 'done' || !ready()) return;
      advance();
    },
  };
}
