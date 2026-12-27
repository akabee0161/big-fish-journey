import type { AreaId } from '../core/types';
import { AREA_ORDER, CLEAR_AREAS } from '../data/areas';
import { LEGEND } from '../data/fish';
import { bigFishOf, isAllCleared, isCleared, isLegendCaught, nextScene, type Celebration } from '../game/progress';
import { fitFont } from '../render/fit-text';
import { fishScale } from '../render/fish-sprites';
import { bob, drawIcon } from '../render/icons';
import { AREA_COLORS, drawFish } from '../render/placeholder';
import { LOGICAL_H, LOGICAL_W } from '../render/viewport';
import type { GameContext } from './context';
import { canDismiss } from './dismiss';
import type { Scene } from './scene';

type Look = {
  areas: AreaId[];
  title: [string, string];
  message: string;
  back: string;
  titleColor: string;
  textColor: string;
  /** まわる粒の 2 色 */
  sparks: [string, string];
};

const LOOKS: Record<Celebration, Look> = {
  six: {
    areas: CLEAR_AREAS,
    title: ['6 かしょの', 'おおものを つったよ！'],
    message: 'これからも つりを たのしもう',
    back: '#ffe9a8', titleColor: '#4a3200', textColor: '#7a5a20', sparks: ['#ffffff', '#ffd54a'],
  },
  // 夜の海に、金の粒。粒は文字より暗くして、重なっても濁点に見えないようにする
  all: {
    areas: AREA_ORDER,
    title: ['10 かしょの', 'おおものを ぜんぶ つったよ！'],
    message: 'でも ほしの さかなは…？',
    back: '#1f3a68', titleColor: '#ffe9a8', textColor: '#ffe9a8', sparks: ['#c2913a', '#94733c'],
  },
  // 大物のカードは並べず、ジンベエザメを大きく出す
  legend: {
    areas: [],
    title: ['ほしの さかなを', 'みつけたよ！'],
    message: 'きみは つりの めいじんだ！',
    back: '#1f3a68', titleColor: '#ffe9a8', textColor: '#ffe9a8', sparks: ['#c2913a', '#94733c'],
  },
};

const CARD_W = 100;
const CARD_H = 48;

/** 大物のカードの中心。2 列に並べ、10 匹のときは段の間を詰める */
export function clearCards(count: number): { x: number; y: number }[] {
  const [top, gap] = count <= 6 ? [190, 70] : [150, 54];
  return Array.from({ length: count }, (_, i) => ({ x: 75 + (i % 2) * 130, y: top + Math.floor(i / 2) * gap }));
}

/** 夜の海のお祝いで、文字の無い所にまたたく小さな金の粒 */
function drawTwinkles(p: CanvasRenderingContext2D, time: number): void {
  for (let i = 0; i < 44; i++) {
    if (Math.sin(time * 2.4 + i * 1.7) < -0.2) continue;
    const y = (i * 61 + 7) % (LOGICAL_H - 4);
    if ((y > 54 && y < 122) || (y > 406 && y < 464)) continue;
    p.fillStyle = i % 3 === 0 ? '#ffe9a8' : '#c99a3a';
    p.fillRect((i * 97 + 13) % (LOGICAL_W - 4), y, 2, 2);
  }
}

export function createClearScene(ctx: GameContext, kind: Celebration): Scene {
  let time = 0;
  const look = LOOKS[kind];
  const cards = clearCards(look.areas.length);
  return {
    update(dt) {
      time += dt;
    },
    draw(p, ui) {
      p.fillStyle = look.back;
      p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      if (kind !== 'six') drawTwinkles(p, time);
      for (let i = 0; i < 16; i++) {
        p.fillStyle = look.sparks[i % 2]!;
        const a = (i / 16) * Math.PI * 2 + time * 0.4;
        p.fillRect(Math.round(LOGICAL_W / 2 + Math.cos(a) * 120), Math.round(240 + Math.sin(a) * 200), 6, 6);
      }
      look.areas.forEach((area, i) => {
        const card = cards[i]!;
        const y = card.y + Math.round(Math.sin(time * 3 + i) * 3);
        p.fillStyle = AREA_COLORS[area];
        p.fillRect(card.x - CARD_W / 2, y - CARD_H / 2, CARD_W, CARD_H);
        p.fillStyle = '#ffffff';
        p.fillRect(card.x - CARD_W / 2 + 2, y - CARD_H / 2 + 2, CARD_W - 4, CARD_H - 4);
        drawFish(p, bigFishOf(area), card.x - 5, y, fishScale('clear', bigFishOf(area)), false);
      });
      if (kind === 'legend') drawFish(p, LEGEND, LOGICAL_W / 2, 250 + Math.round(Math.sin(time * 2) * 4), fishScale('caught', LEGEND), false, time * 1000);
      ui.fillStyle = look.titleColor;
      ui.textAlign = 'center';
      ui.textBaseline = 'middle';
      look.title.forEach((line, i) => {
        fitFont(ui, line, 22, LOGICAL_W - 20);
        ui.fillText(line, LOGICAL_W / 2, 70 + i * 36);
      });
      ui.font = 'bold 16px sans-serif';
      ui.fillStyle = look.textColor;
      ui.fillText(look.message, LOGICAL_W / 2, 420);
      if (canDismiss(time)) drawIcon(ui, 'down', 119, 436 + bob(time, 6), 32, look.textColor); // 押して進めるようになってから
    },
    onPointer(e) {
      if (e.kind !== 'down' || !canDismiss(time)) return;
      // 別のタブで進んだ分を消さないように、最新のセーブに書き足す。
      // 別のタブで「はじめから」にしていたら、新しい遊びのお祝いが出なくなるので、見たことにしない
      const latest = ctx.latestSave();
      if (kind === 'six') ctx.persist({ ...latest, clearSeen: latest.clearSeen || isCleared(latest.caught) });
      else if (kind === 'legend') ctx.persist({ ...latest, legendSeen: latest.legendSeen || isLegendCaught(latest.caught) });
      else ctx.persist({ ...latest, allClearSeen: latest.allClearSeen || isAllCleared(latest.caught) });
      const next = nextScene(ctx.save);
      if (next.to === 'clear') ctx.go('clear', next.arg);
      else ctx.go(next.to);
    },
  };
}
