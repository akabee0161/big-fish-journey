// 会話 1 段の見た目: 立ち絵（左に相手・右に主人公）・吹き出し・文・魚の絵・押して進める合図。
import { fishById } from '../data/fish';
import type { PersonName, TalkStep } from '../game/journey';
import type { Look } from '../save/save';
import { fishScale } from './fish-sprites';
import { bob, drawIcon } from './icons';
import { portrait, portraitSize } from './illust-sprites';
import { drawFish } from './placeholder';
import { BUBBLE_TOP, playerPortrait, portraitRect } from './portrait-layout';
import { LOGICAL_W } from './viewport';

/** 「ほしの魚の影」にする魚。絵ができるまでは、影を出さない */
const STAR_FISH = 'jinbeizame';

export type TalkView = {
  who: PersonName;
  step: TalkStep;
  look: Look | null;
  /** 動きの時計（秒） */
  time: number;
  /** 押して進めるか。進めるようになってから、右下に ▼ を出す */
  ready: boolean;
};

/** 立ち絵。文字の層はドット絵の層より手前に貼られるので、吹き出しの上端で切る */
function drawPortraits(ui: CanvasRenderingContext2D, { who, step, look }: TalkView): void {
  ui.save();
  ui.beginPath();
  ui.rect(0, 0, LOGICAL_W, BUBBLE_TOP);
  ui.clip();
  ui.imageSmoothingEnabled = true;
  ui.imageSmoothingQuality = 'high';
  const people = [
    { name: who, side: 'left', talking: step.speaker === 'other' },
    { name: playerPortrait(look), side: 'right', talking: step.speaker === 'player' },
  ] as const;
  for (const { name, side, talking } of people) {
    const image = portrait(name, !talking);
    const size = portraitSize(name);
    if (!image || !size) continue;
    const r = portraitRect(name, side, size.w, size.h);
    ui.drawImage(image, r.x, r.y, r.w, r.h);
  }
  ui.restore();
}

export function drawTalkStep(p: CanvasRenderingContext2D, ui: CanvasRenderingContext2D, view: TalkView): void {
  const { step, time } = view;
  drawPortraits(ui, view);
  const by = BUBBLE_TOP;
  p.fillStyle = '#ffffff';
  p.fillRect(12, by, LOGICAL_W - 24, 130);
  p.fillStyle = '#4a3200';
  p.fillRect(12, by, LOGICAL_W - 24, 3);
  p.fillRect(12, by + 127, LOGICAL_W - 24, 3);
  const starFish = step.star ? fishById(STAR_FISH) : undefined;
  if (starFish) drawFish(p, starFish, LOGICAL_W / 2, by + 92, fishScale('bubble', starFish), true, time * 1000);
  if (step.fish) drawFish(p, step.fish, LOGICAL_W / 2, by + 90, fishScale('bubble', step.fish), step.shadow, step.shadow ? undefined : time * 1000);
  ui.fillStyle = '#4a3200';
  ui.textAlign = 'center';
  ui.textBaseline = 'middle';
  ui.font = 'bold 18px sans-serif';
  step.lines.forEach((l, i) => ui.fillText(l, LOGICAL_W / 2, by + 22 + i * 24));
  if (view.ready) drawIcon(ui, 'down', 227, 425 + bob(time, 6), 22, '#b98a2e');
}
