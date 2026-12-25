import type { AreaId, Fish, SpotKind, Vec2 } from '../core/types';
import { AREAS, AREA_ORDER } from '../data/areas';
import { startBite, tickBite } from '../game/bite';
import type { BiteTimer } from '../game/bite';
import { pickFish } from '../game/pick';
import { playSfx } from '../audio/sfx';
import { bigFishOf, isAreaOpen, isBigAvailable } from '../game/progress';
import { hintVisible, talkTo } from '../game/requests';
import { nextStep, notYetSteps, talkSteps } from '../game/talk-steps';
import type { TalkStep } from '../game/talk-steps';
import { RING_RADIUS } from '../render/big-mark';
import { portrait, portraitSize } from '../render/illust-sprites';
import { BUBBLE_TOP, playerPortrait, portraitRect } from '../render/portrait-layout';
import {
  drawBigRing, drawBigShadow, drawFish, drawFloat, drawPerson, drawPlayer, drawStand, groundPainter,
} from '../render/placeholder';
import { standingOrder } from '../render/person-frame';
import { STAND_MARGIN, mossAt, standsIn, type Stand } from '../render/stand-art';
import type { Dir } from '../render/placeholder';
import { fishScale } from '../render/fish-sprites';
import { LOGICAL_H, LOGICAL_W, TILE } from '../render/viewport';
import { cameraFor } from '../world/camera';
import { findCastSpot } from '../world/cast';
import { isWalkable } from '../world/map';
import { findPath, nearestWalkable } from '../world/path';
import { REGIONS, regionAt, regionMap } from '../world/regions';
import { SAIL_STOPS, destinations, sailStopAt, type SailStop } from '../world/sail';
import type { GameContext } from './context';
import { canDismiss } from './dismiss';
import { SAIL_FADE, choiceAt, drawSailMenu, menuCards, sailFade, type Card } from './sail-menu';
import type { Scene } from './scene';
import { canOpenZukan, isSameCast, startCellFor } from './walk-rules';

/** 歩く速さ（マス / 秒） */
const WALK_SPEED = 4;
/** 大物の輪と影が、中心からはみ出す長さ（論理 px）。画面からこれより離れた印は描かない */
const MARK_MARGIN = RING_RADIUS + 8;
/** 沈んでから釣り上げる画面へ入るまで（秒） */
const SINK_TIME = 0.4;
/** 図鑑の押せる枠（論理座標。24px 以上） */
export const ZUKAN_BUTTON = { x: LOGICAL_W - 38, y: 6, w: 32, h: 32 };

type After =
  | { kind: 'none' }
  | { kind: 'cast'; target: Vec2 }
  | { kind: 'talk'; area: AreaId }
  | { kind: 'board'; stop: SailStop; ship: Vec2 };

type Bubble = { steps: TalkStep[]; index: number; area: AreaId };

const inRect = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

function wrap(text: string, perLine: number): string[] {
  const lines: string[] = [];
  for (let i = 0; i < text.length; i += perLine) lines.push(text.slice(i, i + perLine));
  return lines;
}

export function createWalkScene(ctx: GameContext): Scene {
  const { map } = ctx;
  const caught = () => ctx.save.caught;

  const startCell = startCellFor(map, ctx.save.player, caught());
  /** 位置（マスの座標。マス (i, j) の中心が (i, j)） */
  const pos: Vec2 = { x: startCell.x, y: startCell.y };
  let path: Vec2[] = [];
  let after: After = { kind: 'none' };
  let dir: Dir = 'down';
  let time = 0;
  let casting: { target: Vec2; timer: BiteTimer; sinkLeft: number | null; fish: Fish | null; spot: SpotKind; startedAt: number } | null = null;
  let bubble: Bubble | null = null;
  /** 船の行き先を選ぶ画面 */
  let menu: { cards: Card[]; openedAt: number } | null = null;
  /** 船で移る間の暗転。t は出発からの秒 */
  let sailing: { to: SailStop; t: number; arrived: boolean } | null = null;

  const cellOf = (p: Vec2): Vec2 => ({ x: Math.round(p.x), y: Math.round(p.y) });
  const px = (cell: number) => (cell + 0.5) * TILE;
  const camera = (): Vec2 => {
    const c = cellOf(pos);
    return cameraFor({ x: px(pos.x), y: px(pos.y) }, regionAt(c.x, c.y));
  };

  // 立っている物と苔は動かないので、最初に地図全体から集めておく
  const stands = REGIONS.flatMap((r) => standsIn(regionMap(map, r), r.x, r.y, r.x + r.w, r.y + r.h));
  const mosses: Stand[] = [];
  for (const r of REGIONS) {
    const part = regionMap(map, r);
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const moss = mossAt(part, x, y);
        if (moss) mosses.push(moss);
      }
    }
  }

  // 門が開くのは大物を釣ったとき（釣り上げる画面）で、戻るとこの画面は作り直される
  const drawGround = groundPainter(map, (x, y) => isWalkable(map, x, y, caught()), mosses);

  /** 会話の立ち絵（左に頼む人・右に主人公）。文字の層はドット絵の層より手前に貼られるので、吹き出しの上端で切る */
  function drawPortraits(ui: CanvasRenderingContext2D, area: AreaId, speaker: TalkStep['speaker']): void {
    ui.save();
    ui.beginPath();
    ui.rect(0, 0, LOGICAL_W, BUBBLE_TOP);
    ui.clip();
    ui.imageSmoothingEnabled = true;
    ui.imageSmoothingQuality = 'high';
    const people = [
      { name: area, side: 'left', talking: speaker === 'requester' },
      { name: playerPortrait(ctx.save.look), side: 'right', talking: speaker === 'player' },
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

  function persistPosition(): void {
    const c = cellOf(pos);
    ctx.persist({ ...ctx.latestSave(), player: { x: c.x, y: c.y } }); // 別のタブの進み具合を消さないよう、保存済みの最新に位置だけ足す
  }

  function faceToward(dx: number, dy: number): void {
    if (Math.abs(dx) > Math.abs(dy)) dir = dx > 0 ? 'right' : 'left';
    else if (dy !== 0) dir = dy > 0 ? 'down' : 'up';
  }

  function arrive(): void {
    persistPosition();
    const a = after;
    after = { kind: 'none' };
    if (a.kind === 'cast') {
      faceToward(a.target.x - pos.x, a.target.y - pos.y);
      casting = { target: a.target, timer: startBite(ctx.rng), sinkLeft: null, fish: null, spot: 'shore', startedAt: time };
      playSfx('cast');
    } else if (a.kind === 'talk') {
      const r = talkTo(a.area, ctx.save);
      if (r.save !== ctx.save) ctx.persist(r.save);
      const req = AREAS[a.area].requester;
      faceToward(req.x - pos.x, req.y - pos.y);
      bubble = { steps: talkSteps(r.result), index: 0, area: a.area };
    } else if (a.kind === 'board') {
      faceToward(a.ship.x - pos.x, a.ship.y - pos.y);
      const list = destinations(a.stop.area, caught());
      if (list.some((d) => d.open)) menu = { cards: menuCards(list), openedAt: time };
      else bubble = { steps: notYetSteps(), index: 0, area: 'port' };
    }
  }

  /** 暗転を進める。真っ暗になったコマで、行き先の船のそばへ移して保存する */
  function tickSailing(dt: number): void {
    if (!sailing) return;
    sailing.t += dt;
    if (!sailing.arrived && sailFade(sailing.t).arrived) {
      sailing.t = SAIL_FADE; // 移ったコマを、必ず真っ暗で描く
      sailing.arrived = true;
      pos.x = sailing.to.dock.x;
      pos.y = sailing.to.dock.y;
      path = [];
      after = { kind: 'none' };
      casting = null;
      dir = 'down';
      persistPosition();
    }
    if (sailFade(sailing.t).done) sailing = null;
  }

  /** いま向かっているマス（動いていなければ今のマス）から、to までの道を歩き始める */
  function walkTo(to: Vec2, next: After, dropLast = false): boolean {
    const from = path[0] ?? cellOf(pos);
    const found = findPath(map, from, to, caught());
    if (!found) return false;
    const rest = dropLast ? found.slice(0, -1) : found;
    path = path[0] ? [path[0], ...rest] : rest;
    after = next;
    casting = null;
    if (path.length === 0) arrive();
    return true;
  }

  function handleTap(lx: number, ly: number): void {
    if (casting?.sinkLeft != null) return;
    const cam = camera();
    const cx = Math.floor((lx + cam.x) / TILE);
    const cy = Math.floor((ly + cam.y) / TILE);
    const tile = map.tile(cx, cy);
    if (!tile) return;
    const from = path[0] ?? cellOf(pos);

    const stop = sailStopAt(map, cx, cy);
    if (stop && walkTo(stop.dock, { kind: 'board', stop, ship: { x: cx, y: cy } })) return;

    if (tile.kind !== 'water') {
      // 頼む人（その場所が開いていて、近くを押したとき）
      for (const id of AREA_ORDER) {
        const req = AREAS[id].requester;
        if (isAreaOpen(id, caught()) && Math.abs(cx - req.x) <= 1 && Math.abs(cy - req.y) <= 1) {
          if (walkTo({ x: req.x, y: req.y }, { kind: 'talk', area: id }, true)) return;
        }
      }
      if (walkTo({ x: cx, y: cy }, { kind: 'none' })) return;
      const near = nearestWalkable(map, from, { x: cx, y: cy }, caught());
      if (near) walkTo(near, { kind: 'none' });
      return;
    }

    // 待っている間に、いまのウキのあたりを押しても、待ちをやり直さない
    if (casting && isSameCast(casting.target, { x: cx, y: cy })) return;
    const plan = findCastSpot(map, from, { x: cx, y: cy }, caught());
    if (!plan) return;
    if (plan.kind === 'cast') walkTo(plan.stand, { kind: 'cast', target: plan.target });
    else walkTo(plan.to, { kind: 'none' });
  }

  return {
    update(dt) {
      time += dt;
      if (sailing) {
        tickSailing(dt);
        return;
      }
      if (bubble || menu) return;
      if (casting) {
        if (casting.sinkLeft !== null) {
          casting.sinkLeft -= dt;
          if (casting.sinkLeft <= 0 && casting.fish) ctx.go('reel', { fish: casting.fish, spot: casting.spot });
        } else if (tickBite(casting.timer, dt)) {
          const t = map.tile(casting.target.x, casting.target.y);
          const area = t?.area ?? 'pond';
          const spot = t?.spot ?? 'shore';
          casting.spot = spot;
          casting.fish = pickFish(area, spot, casting.target, caught(), ctx.rng);
          casting.sinkLeft = SINK_TIME;
          playSfx('bite');
        }
        return;
      }
      let budget = WALK_SPEED * dt;
      while (budget > 0 && path.length > 0) {
        const next = path[0]!;
        const dx = next.x - pos.x;
        const dy = next.y - pos.y;
        const d = Math.hypot(dx, dy);
        faceToward(dx, dy);
        if (d <= budget) {
          pos.x = next.x;
          pos.y = next.y;
          budget -= d;
          path.shift();
          if (path.length === 0) arrive();
        } else {
          pos.x += (dx / d) * budget;
          pos.y += (dy / d) * budget;
          budget = 0;
        }
      }
    },

    draw(p, ui) {
      const cam = camera();
      const camX = Math.round(cam.x);
      const camY = Math.round(cam.y);
      p.fillStyle = '#071428';
      p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      const x0 = Math.floor(camX / TILE);
      const y0 = Math.floor(camY / TILE);
      const x1 = Math.ceil((camX + LOGICAL_W) / TILE);
      const y1 = Math.ceil((camY + LOGICAL_H) / TILE);
      drawGround(p, camX, camY);

      const near = (s: Stand) =>
        s.x >= x0 - STAND_MARGIN.side && s.x < x1 + STAND_MARGIN.side && s.y >= y0 - STAND_MARGIN.top && s.y < y1 + STAND_MARGIN.bottom;

      // 木・家などと、頼む人・主人公は、足もとが奥の方から描く
      const open = AREA_ORDER.filter((id) => isAreaOpen(id, caught()));
      for (const s of standingOrder(pos.y, open, stands.filter(near))) {
        if (s.kind === 'stand') {
          drawStand(p, s.stand, camX, camY);
        } else if (s.kind === 'person') {
          const r = AREAS[s.area].requester;
          drawPerson(p, s.area, px(r.x) - camX, px(r.y) - camY + TILE / 2, time * 1000);
        } else {
          drawPlayer(
            p, ctx.save.look, px(pos.x) - camX, px(pos.y) - camY + TILE / 2, dir,
            casting ? 'cast' : path.length > 0 ? 'walk' : 'stand', time, casting ? (time - casting.startedAt) * 1000 : 0,
          );
        }
      }

      // 大物の影と輪・ウキは遊びの手がかりなので、木や葦に隠れないように最後に描く
      for (const [i, id] of AREA_ORDER.entries()) {
        const s = AREAS[id].bigSpot;
        const sx = px(s.x) - camX;
        const sy = px(s.y) - camY;
        if (sx < -MARK_MARGIN || sy < -MARK_MARGIN || sx > LOGICAL_W + MARK_MARGIN || sy > LOGICAL_H + MARK_MARGIN) continue;
        if (isBigAvailable(id, caught())) drawBigShadow(p, bigFishOf(id), sx, sy, time, i);
        if (hintVisible(id, ctx.save)) drawBigRing(p, sx, sy, time);
      }
      if (casting) {
        drawFloat(p, px(casting.target.x) - camX, px(casting.target.y) - camY, casting.sinkLeft !== null);
      }

      // 図鑑の枠（本の絵）
      const z = ZUKAN_BUTTON;
      p.fillStyle = 'rgba(0, 0, 0, 0.35)';
      p.fillRect(z.x, z.y, z.w, z.h);
      p.fillStyle = '#c0392b';
      p.fillRect(z.x + 5, z.y + 5, z.w - 10, z.h - 10);
      p.fillStyle = '#ffffff';
      p.fillRect(z.x + 8, z.y + 9, z.w - 16, 3);
      p.fillRect(z.x + 8, z.y + 15, z.w - 16, 3);
      p.fillRect(z.x + 8, z.y + 21, z.w - 16, 3);

      if (bubble) {
        const step = bubble.steps[bubble.index]!;
        drawPortraits(ui, bubble.area, step.speaker);
        const by = BUBBLE_TOP;
        p.fillStyle = '#ffffff';
        p.fillRect(12, by, LOGICAL_W - 24, 130);
        p.fillStyle = '#4a3200';
        p.fillRect(12, by, LOGICAL_W - 24, 3);
        p.fillRect(12, by + 127, LOGICAL_W - 24, 3);
        if (step.fish) drawFish(p, step.fish, LOGICAL_W / 2, by + 90, fishScale('bubble', step.fish), true);
        ui.fillStyle = '#4a3200';
        ui.textAlign = 'center';
        ui.textBaseline = 'middle';
        ui.font = 'bold 18px sans-serif';
        step.lines.flatMap((l) => wrap(l, 12)).forEach((l, i) => ui.fillText(l, LOGICAL_W / 2, by + 22 + i * 24));
      }
      if (menu) drawSailMenu(p, ui, menu.cards);
      if (sailing) {
        p.fillStyle = `rgba(0, 0, 0, ${sailFade(sailing.t).dark})`;
        p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }
    },

    onPointer(e) {
      if (e.kind !== 'down' || sailing) return;
      if (menu) {
        if (!canDismiss(time - menu.openedAt)) return; // 船を連打した指で、行き先を選ばない
        const choice = choiceAt(menu.cards, e.x, e.y);
        if (!choice) return;
        menu = null;
        const to = choice.kind === 'go' ? SAIL_STOPS.find((s) => s.area === choice.area) : undefined;
        if (to) sailing = { to, t: 0, arrived: false };
        return;
      }
      if (bubble) {
        // 会話中は、どこを押しても会話が 1 つ進む（または閉じる）だけ
        const next = nextStep(bubble.steps, bubble.index);
        if (next === null) bubble = null;
        else bubble.index = next;
        return;
      }
      if (inRect(ZUKAN_BUTTON, e.x, e.y)) {
        if (!canOpenZukan(casting)) return;
        persistPosition(); // 歩く画面は作り直されるので、いまのマスを覚えておく
        ctx.go('zukan');
        return;
      }
      handleTap(e.x, e.y);
    },
  };
}
