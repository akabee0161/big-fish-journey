import type { AreaId, Fish, SpotKind, Vec2 } from '../core/types';
import { AREAS, AREA_ORDER } from '../data/areas';
import { startBite, tickBite } from '../game/bite';
import type { BiteTimer } from '../game/bite';
import { pickFish } from '../game/pick';
import { playSfx } from '../audio/sfx';
import { drawAreaBadge } from '../render/area-marks';
import { CORNER_BUTTON, cornerReady, drawCornerButton } from '../render/corner-button';
import { bob, drawIcon } from '../render/icons';
import {
  CARPENTER_SPOTS, applyTalk, boatTalks, carpenterTalks, leaveTalk, nextStep, prevArea, requesterTalks,
  type PersonName, type Talk, type TalkStep,
} from '../game/journey';
import { sendMender, startMender, stepMender } from '../game/mender';
import { bigFishOf, isAreaOpen, isBigAvailable } from '../game/progress';
import { RING_RADIUS } from '../render/big-mark';
import { portrait, portraitSize } from '../render/illust-sprites';
import { BUBBLE_TOP, playerPortrait, portraitRect } from '../render/portrait-layout';
import {
  drawBigRing, drawBigShadow, drawFish, drawFloat, drawMiss, drawPerson, drawPlayer, drawStand, groundPainter,
} from '../render/placeholder';
import { standingOrder, type PersonAct } from '../render/person-frame';
import { STAND_MARGIN, mossAt, standsIn, type Stand } from '../render/stand-art';
import type { Dir } from '../render/placeholder';
import { fishScale } from '../render/fish-sprites';
import { LOGICAL_H, LOGICAL_W, TILE } from '../render/viewport';
import { cameraFor } from '../world/camera';
import { findCastSpot } from '../world/cast';
import { isWalkable } from '../world/map';
import { findPath, nearestWalkable } from '../world/path';
import { REGIONS, regionAt, regionMap } from '../world/regions';
import { SAIL_STOPS, destinations, type SailStop } from '../world/sail';
import type { GameContext } from './context';
import { canDismiss } from './dismiss';
import { BANNER_H, BANNER_TOP, HIT, MARK_TOP, edgeArrow, mendAt, panAt, panMark, showSpot, spriteOnScreen } from './journey-view';
import { SAIL_FADE, choiceAt, drawSailMenu, menuCards, sailFade, type Card } from './sail-menu';
import type { Scene } from './scene';
import { canOpenZukan, isSameCast, startCellFor } from './walk-rules';
import { MISS_TIME, cellTarget, missMark, tapTarget, type TapTarget } from './walk-tap';

/** 主人公と大工の歩く速さ（マス / 秒） */
const WALK_SPEED = 4;
/** 大物の輪と影が、中心からはみ出す長さ（論理 px）。画面からこれより離れた印は描かない */
const MARK_MARGIN = RING_RADIUS + 8;
/** 「〇〇へ いけるよ！」の帯を出す長さ（秒） */
const BANNER_TIME = 3;
/** 沈んでから釣り上げる画面へ入るまで（秒） */
const SINK_TIME = 0.4;
/** 木づちを下ろすコマを、音の鳴る時刻に合わせるずれ（秒。コマは 0.22 秒ごとで、上げる → 下ろす） */
const HAMMER_SHIFT = 0.66 - HIT.first;

type After =
  | { kind: 'none' }
  | { kind: 'cast'; target: Vec2 }
  | { kind: 'talk'; area: AreaId }
  | { kind: 'carpenter'; bridge: AreaId; at: Vec2 }
  | { kind: 'board'; stop: SailStop; ship: Vec2 };

/**
 * 会話。talks の先頭を話している。stop は、船を押して始まったときの停まる所（終わると行き先の画面へ）。
 * resumedAt は、映す・直す動きの後に続きが出た時刻（出た直後の押しを無視するため。押して始めた会話は null）
 */
type Conversation = { talks: Talk[]; index: number; stop: SailStop | null; resumedAt: number | null };

const inRect = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

export function createWalkScene(ctx: GameContext): Scene {
  const { map } = ctx;
  const caught = () => ctx.save.caught;
  const shown = () => ctx.save.shown;

  const startCell = startCellFor(map, ctx.save.player, shown());
  /** 位置（マスの座標。マス (i, j) の中心が (i, j)） */
  const pos: Vec2 = { x: startCell.x, y: startCell.y };
  let path: Vec2[] = [];
  let after: After = { kind: 'none' };
  let dir: Dir = 'down';
  let time = 0;
  /** 右上を最後に使えるようにした時刻（画面が出た時、行き先の画面を × で閉じた時） */
  let cornerAt = 0;
  let casting: { target: Vec2; timer: BiteTimer; sinkLeft: number | null; fish: Fish | null; spot: SpotKind; startedAt: number } | null = null;
  let chat: Conversation | null = null;
  /** 大工。橋を直すと、つぎの橋へ歩く。画面を開き直したら、もう着いている */
  let mender = startMender(shown());
  /** 大工が橋を直している間。t は始まりからの秒 */
  let mending: { area: AreaId; t: number } | null = null;
  /** 大物の場所を映している間。t は始まりからの秒 */
  let pan: { to: Vec2; t: number } | null = null;
  let banner: { text: string; left: number } | null = null;
  /** 押した水に届かない「×」。left は残りの秒 */
  let miss: { cell: Vec2; left: number } | null = null;
  /** 船の行き先を選ぶ画面 */
  let menu: { cards: Card[]; openedAt: number } | null = null;
  /** 船で移る間の暗転。t は出発からの秒 */
  let sailing: { to: SailStop; t: number; arrived: boolean } | null = null;

  /** 会話・行き先の画面・映す動き・直す動き・船の移動が、どれも無い */
  const free = () => !chat && !menu && !pan && !mending && !sailing;
  /** 大工が着いている橋。歩いていれば null */
  const menderAt = () => (mender.path.length === 0 ? mender.bridge : null);
  const cellOf = (p: Vec2): Vec2 => ({ x: Math.round(p.x), y: Math.round(p.y) });
  const px = (cell: number) => (cell + 0.5) * TILE;
  const camera = (): Vec2 => {
    const c = cellOf(pos);
    const region = regionAt(c.x, c.y);
    const own = cameraFor({ x: px(pos.x), y: px(pos.y) }, region);
    if (!pan) return own;
    const far = cameraFor({ x: px(pan.to.x), y: px(pan.to.y) }, region);
    const { k } = panAt(pan.t);
    return { x: own.x + (far.x - own.x) * k, y: own.y + (far.y - own.y) * k };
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

  let ground: { shown: string; draw: ReturnType<typeof groundPainter> } | null = null;
  /** 地面を描く。開いた場所が変わったら、直った橋の絵にするため作り直す（直している間は、直るまで前の絵のまま） */
  function drawGround(p: CanvasRenderingContext2D, camX: number, camY: number): void {
    const now = shown().filter((id) => !(mending && !mendAt(mending.t).fixed && id === prevArea(mending.area)));
    if (ground?.shown !== now.join()) {
      ground = { shown: now.join(), draw: groundPainter(map, (x, y) => isWalkable(map, x, y, now), mosses) };
    }
    ground.draw(p, camX, camY);
  }

  /** 会話の立ち絵（左に相手・右に主人公）。文字の層はドット絵の層より手前に貼られるので、吹き出しの上端で切る */
  function drawPortraits(ui: CanvasRenderingContext2D, who: PersonName, speaker: TalkStep['speaker']): void {
    ui.save();
    ui.beginPath();
    ui.rect(0, 0, LOGICAL_W, BUBBLE_TOP);
    ui.clip();
    ui.imageSmoothingEnabled = true;
    ui.imageSmoothingQuality = 'high';
    const people = [
      { name: who, side: 'left', talking: speaker === 'other' },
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

  /** 会話を始める。話すことが無ければ、船なら行き先の画面へ */
  function startChat(talks: Talk[], stop: SailStop | null = null): void {
    chat = { talks, index: 0, stop, resumedAt: null };
    if (talks.length === 0) endChat();
  }

  function endChat(): void {
    const stop = chat?.stop;
    chat = null;
    if (!stop) return;
    const list = destinations(stop.area, shown());
    if (list.some((d) => d.open)) menu = { cards: menuCards(list), openedAt: time };
  }

  /** つぎの会話へ。無ければ終わる */
  function nextTalk(): void {
    if (!chat) return;
    chat.talks = chat.talks.slice(1);
    chat.index = 0;
    if (chat.talks.length === 0) endChat();
  }

  /** 映す・直す動きが終わったので、会話の続きを出す */
  function resumeChat(): void {
    if (chat) chat.resumedAt = time;
    nextTalk();
  }

  /** 会話が 1 つ終わった。保存済みの最新に結果を足してから、起きることを見せる */
  function finishTalk(talk: Talk): void {
    if (talk.end === 'none') return nextTalk();
    ctx.persist(applyTalk(ctx.latestSave(), talk));
    if (talk.end === 'met') return nextTalk();
    const kept = talk.end === 'open' ? isAreaOpen(talk.area, shown()) : ctx.save.requestsDone.includes(talk.area);
    if (!kept) {
      chat = null; // 会話の間に、別のタブで魚の記録が消えていた
      return;
    }
    if (talk.end === 'hint') {
      pan = { to: AREAS[talk.area].bigSpot, t: 0 };
    } else if (talk.who === 'carpenter') {
      mending = { area: talk.area, t: 0 };
    } else {
      announce(talk.area);
      nextTalk();
    }
  }

  function announce(area: AreaId): void {
    playSfx('caught');
    banner = { text: `${AREAS[area].name}へ いけるよ！`, left: BANNER_TIME };
  }

  /** 大物の場所を映す・橋を直す動きを進める。終わったら会話の続きへ */
  function tickShow(dt: number): void {
    if (pan) {
      const before = panAt(pan.t).label;
      pan.t += dt;
      const now = panAt(pan.t);
      if (now.label && !before) playSfx('bite');
      if (now.done) {
        pan = null;
        resumeChat();
      }
    } else if (mending) {
      const before = mendAt(mending.t);
      mending.t += dt;
      const now = mendAt(mending.t);
      if (now.hits > before.hits) playSfx('reel');
      if (now.fixed && !before.fixed) announce(mending.area);
      if (now.done) {
        if (chat) chat.talks.splice(1, 0, leaveTalk(mending.area));
        mending = null;
        resumeChat();
      }
    }
  }

  /** 大工を、直していない橋へ歩かせる */
  function tickMender(dt: number): void {
    const cam = camera();
    mender = stepMender(sendMender(mender, map, shown()), WALK_SPEED * dt, (cell) => spriteOnScreen(cell, cam));
  }

  /** ウキを待つ・沈んだら釣る画面へ */
  function tickCasting(dt: number): void {
    if (!casting) return;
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
  }

  function tickWalk(dt: number): void {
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
      const req = AREAS[a.area].requester;
      faceToward(req.x - pos.x, req.y - pos.y);
      startChat(requesterTalks(a.area, ctx.save));
    } else if (a.kind === 'carpenter') {
      faceToward(a.at.x - pos.x, a.at.y - pos.y);
      startChat(carpenterTalks(a.bridge, ctx.save));
    } else if (a.kind === 'board') {
      faceToward(a.ship.x - pos.x, a.ship.y - pos.y);
      startChat(boatTalks(ctx.save, destinations(a.stop.area, shown()).some((d) => d.open)), a.stop);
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
    const found = findPath(map, from, to, shown());
    if (!found) return false;
    const rest = dropLast ? found.slice(0, -1) : found;
    path = path[0] ? [path[0], ...rest] : rest;
    after = next;
    casting = null;
    if (path.length === 0) arrive();
    return true;
  }

  /** 船・大工・頼む人へ歩き始める。そこへ行けないか、相手でなければ false */
  function approach(target: TapTarget): boolean {
    switch (target?.kind) {
      case 'board':
        return walkTo(target.stop.dock, { kind: 'board', stop: target.stop, ship: target.ship });
      case 'carpenter': {
        const at = CARPENTER_SPOTS[mender.bridge]!;
        return walkTo(at, { kind: 'carpenter', bridge: mender.bridge, at }, true);
      }
      case 'talk': {
        const { x, y } = AREAS[target.area].requester;
        return walkTo({ x, y }, { kind: 'talk', area: target.area }, true);
      }
      default:
        return false;
    }
  }

  function handleTap(lx: number, ly: number): void {
    if (casting?.sinkLeft != null) return;
    const cam = camera();
    const tap = { x: lx + cam.x, y: ly + cam.y };
    const bridge = menderAt();
    const target = tapTarget(map, tap, {
      carpenter: (bridge && CARPENTER_SPOTS[bridge]) ?? null,
      open: AREA_ORDER.filter((id) => isAreaOpen(id, shown())),
      marked: showSpot(ctx.save, cellOf(pos), bridge),
    });
    if (approach(target)) return;
    const place = cellTarget(map, tap); // 相手の所へ行けないときも、押したマスとして扱う
    if (!place) return;
    const { cell } = place;
    const from = path[0] ?? cellOf(pos);

    if (place.kind === 'ground') {
      if (walkTo(cell, { kind: 'none' })) return;
      const near = nearestWalkable(map, from, cell, shown());
      if (near) walkTo(near, { kind: 'none' });
      return;
    }

    // 待っている間に、いまのウキのあたりを押しても、待ちをやり直さない
    if (casting && isSameCast(casting.target, cell)) return;
    const plan = findCastSpot(map, from, cell, shown());
    if (missMark(plan)) miss = { cell, left: MISS_TIME };
    if (plan?.kind === 'cast') walkTo(plan.stand, { kind: 'cast', target: plan.target });
    else if (plan) walkTo(plan.to, { kind: 'none' });
  }

  /** 直している橋の、木くず（直る前）と光（直った後） */
  function drawMending(p: CanvasRenderingContext2D, m: { area: AreaId; t: number }, camX: number, camY: number): void {
    const { fixed } = mendAt(m.t);
    const x0 = Math.floor(camX / TILE);
    const y0 = Math.floor(camY / TILE);
    for (let y = y0; y <= y0 + Math.ceil(LOGICAL_H / TILE); y++) {
      for (let x = x0; x <= x0 + Math.ceil(LOGICAL_W / TILE); x++) {
        const t = map.tile(x, y);
        if (t?.kind !== 'gate' || t.area !== m.area) continue;
        for (let i = 0; i < 7; i++) {
          const rise = (m.t * 1.7 + i / 7) % 1;
          p.fillStyle = fixed ? (i % 2 ? '#fff3b0' : '#ffd54a') : 'rgba(240, 226, 200, 0.8)';
          p.fillRect(Math.round(px(x) - camX - 9 + ((i * 37 + x * 11) % 18)), Math.round(px(y) - camY + 6 - rise * (fixed ? 26 : 13)), 3, 3);
        }
      }
    }
  }

  /** 大物を見せる相手の目印。画面の中なら頭の上の「!」、外なら画面の端の矢印 */
  function drawGoal(p: CanvasRenderingContext2D, ui: CanvasRenderingContext2D, camX: number, camY: number): void {
    const goal = showSpot(ctx.save, cellOf(pos), menderAt());
    if (!goal) return;
    const x = px(goal.x) - camX;
    const y = px(goal.y) - camY;
    const arrow = edgeArrow({ x, y });
    if (!arrow) {
      const top = y - MARK_TOP + Math.round(Math.sin(time * 5) * 2);
      p.fillStyle = '#7a4f00';
      p.fillRect(x - 7, top, 14, 18);
      p.fillStyle = '#ffd54a';
      p.fillRect(x - 6, top + 1, 12, 16);
      p.fillStyle = '#c0392b';
      p.fillRect(x - 1, top + 3, 3, 7);
      p.fillRect(x - 1, top + 12, 3, 3);
      return;
    }
    const back = 2 + Math.sin(time * 5) * 2; // 端へはみ出さないよう、内側へだけ揺らす
    ui.save();
    ui.translate(arrow.x - Math.cos(arrow.angle) * back, arrow.y - Math.sin(arrow.angle) * back);
    ui.rotate(arrow.angle);
    ui.beginPath();
    ui.moveTo(18, 0);
    for (const [ax, ay] of [[-2, -15], [-2, -6], [-16, -6], [-16, 6], [-2, 6], [-2, 15]] as const) ui.lineTo(ax, ay);
    ui.closePath();
    ui.lineWidth = 5;
    ui.lineJoin = 'round';
    ui.strokeStyle = '#ffffff';
    ui.stroke();
    ui.fillStyle = '#ff7a2f';
    ui.fill();
    ui.restore();
  }

  /** 大物の場所を映している間の、大きな ▼。x・y は輪の中心。輪に近づかない向きへだけ揺らす */
  function drawPanMark(ui: CanvasRenderingContext2D, x: number, y: number): void {
    const { tip, up } = panMark(y);
    const size = 62;
    ui.save();
    ui.translate(x, up ? tip + bob(time, 6) : tip - bob(time, 6));
    if (up) ui.scale(1, -1);
    drawIcon(ui, 'down', -size / 2, (-19 * size) / 24, size, '#ff7a2f', '#ffffff'); // 図形の先は y 19
    ui.restore();
  }

  function drawBanner(p: CanvasRenderingContext2D, ui: CanvasRenderingContext2D, text: string): void {
    p.fillStyle = '#4a3200';
    p.fillRect(15, BANNER_TOP, 240, BANNER_H);
    p.fillStyle = '#ffe9a8';
    p.fillRect(18, BANNER_TOP + 3, 234, BANNER_H - 6);
    ui.fillStyle = '#4a3200';
    ui.textAlign = 'center';
    ui.textBaseline = 'middle';
    ui.font = 'bold 18px sans-serif';
    ui.fillText(text, LOGICAL_W / 2, BANNER_TOP + 24);
  }

  return {
    update(dt) {
      time += dt;
      if (sailing) {
        tickSailing(dt);
        return;
      }
      if (miss && (miss.left -= dt) <= 0) miss = null;
      const talking = chat !== null && !pan && !mending;
      if (banner && !talking && (banner.left -= dt) <= 0) banner = null; // 会話で隠れている間は、時間を進めない
      if (pan || mending) {
        tickShow(dt);
        return;
      }
      if (chat || menu) return;
      if (casting) tickCasting(dt);
      else tickWalk(dt);
      if (free()) tickMender(dt); // 着いて会話が始まったコマからは止まる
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

      // 木・家などと、頼む人・大工・主人公は、足もとが奥の方から描く
      const open = AREA_ORDER.filter((id) => isAreaOpen(id, shown()));
      for (const s of standingOrder(pos.y, open, stands.filter(near), mender.pos)) {
        if (s.kind === 'stand') {
          drawStand(p, s.stand, camX, camY);
        } else if (s.kind === 'person') {
          const r = AREAS[s.area].requester;
          drawPerson(p, s.area, px(r.x) - camX, px(r.y) - camY + TILE / 2, time * 1000);
        } else if (s.kind === 'carpenter') {
          const [act, clock]: [PersonAct, number] = mending && !mendAt(mending.t).fixed ? [{ kind: 'hammer' }, mending.t + HAMMER_SHIFT]
            : mender.path.length > 0 ? [{ kind: 'walk', dir: mender.dir }, free() ? time : 0] // 止まっている間は、足をそろえたコマ
              : [{ kind: 'stand' }, time];
          drawPerson(p, 'carpenter', px(mender.pos.x) - camX, px(mender.pos.y) - camY + TILE / 2, clock * 1000, act);
        } else {
          drawPlayer(
            p, ctx.save.look, px(pos.x) - camX, px(pos.y) - camY + TILE / 2, dir,
            casting ? 'cast' : path.length > 0 ? 'walk' : 'stand', time, casting ? (time - casting.startedAt) * 1000 : 0,
          );
        }
      }

      if (mending) drawMending(p, mending, camX, camY);

      // 大物の影と輪・ウキは遊びの手がかりなので、木や葦に隠れないように最後に描く
      for (const [i, id] of AREA_ORDER.entries()) {
        const s = AREAS[id].bigSpot;
        const sx = px(s.x) - camX;
        const sy = px(s.y) - camY;
        if (sx < -MARK_MARGIN || sy < -MARK_MARGIN || sx > LOGICAL_W + MARK_MARGIN || sy > LOGICAL_H + MARK_MARGIN) continue;
        if (isBigAvailable(id, caught())) drawBigShadow(p, bigFishOf(id), sx, sy, time, i);
        if (ctx.save.requestsDone.includes(id)) drawBigRing(p, sx, sy, time);
      }
      if (casting) {
        drawFloat(p, px(casting.target.x) - camX, px(casting.target.y) - camY, casting.sinkLeft !== null);
      }

      if (miss) drawMiss(p, px(miss.cell.x) - camX, px(miss.cell.y) - camY);
      if (free()) drawGoal(p, ui, camX, camY);

      // 左上の場所の札と右上の本は、行き先の画面と船の間は出さない（文字の層は、暗い幕より手前に出るため）
      if (!menu && !sailing) {
        const here = cellOf(pos);
        const area = map.tile(here.x, here.y)?.area;
        if (area) drawAreaBadge(ui, area);
        drawCornerButton(ui, 'book');
      }

      if (pan && panAt(pan.t).label) drawPanMark(ui, px(pan.to.x) - camX, px(pan.to.y) - camY);
      const talking = chat !== null && !pan && !mending; // 映す・直す動きの間は、吹き出しを閉じておく
      if (banner && !pan && !talking && !menu && !sailing) drawBanner(p, ui, banner.text);

      if (chat && talking) {
        const talk = chat.talks[0]!;
        const step = talk.steps[chat.index]!;
        drawPortraits(ui, talk.who, step.speaker);
        const by = BUBBLE_TOP;
        p.fillStyle = '#ffffff';
        p.fillRect(12, by, LOGICAL_W - 24, 130);
        p.fillStyle = '#4a3200';
        p.fillRect(12, by, LOGICAL_W - 24, 3);
        p.fillRect(12, by + 127, LOGICAL_W - 24, 3);
        if (step.fish) drawFish(p, step.fish, LOGICAL_W / 2, by + 90, fishScale('bubble', step.fish), step.shadow, step.shadow ? undefined : time * 1000);
        ui.fillStyle = '#4a3200';
        ui.textAlign = 'center';
        ui.textBaseline = 'middle';
        ui.font = 'bold 18px sans-serif';
        step.lines.forEach((l, i) => ui.fillText(l, LOGICAL_W / 2, by + 22 + i * 24));
        // 押して進めるようになってから、右下に ▼ を出す
        if (chat.resumedAt === null || canDismiss(time - chat.resumedAt)) drawIcon(ui, 'down', 227, 425 + bob(time, 6), 22, '#b98a2e');
      }
      if (menu) drawSailMenu(p, ui, menu.cards);
      if (sailing) {
        p.fillStyle = `rgba(0, 0, 0, ${sailFade(sailing.t).dark})`;
        p.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      }
    },

    onPointer(e) {
      if (e.kind !== 'down' || sailing || pan || mending) return;
      if (menu) {
        if (!canDismiss(time - menu.openedAt)) return; // 船を連打した指で、行き先を選ばない
        const choice = choiceAt(menu.cards, e.x, e.y);
        if (!choice) return;
        menu = null;
        if (choice.kind === 'cancel') cornerAt = time; // × の連打で、下の本を押さない
        const to = choice.kind === 'go' ? SAIL_STOPS.find((s) => s.area === choice.area) : undefined;
        if (to) {
          sailing = { to, t: 0, arrived: false };
          banner = null; // 着いてから「いけるよ！」を出さない
        }
        return;
      }
      if (chat) {
        // 会話中は、どこを押しても会話が 1 つ進む（または終わる）だけ
        if (chat.resumedAt !== null && !canDismiss(time - chat.resumedAt)) return; // 動きの間から押し続けた指で、読む前に閉じない
        const talk = chat.talks[0]!;
        const next = nextStep(talk.steps, chat.index);
        if (next === null) finishTalk(talk);
        else chat.index = next;
        return;
      }
      if (inRect(CORNER_BUTTON, e.x, e.y)) {
        if (!cornerReady(time - cornerAt)) return; // 連打で、開いてすぐ閉じない（歩きもしない）
        if (!canOpenZukan(casting)) return;
        persistPosition(); // 歩く画面は作り直されるので、いまのマスを覚えておく
        ctx.go('zukan');
        return;
      }
      handleTap(e.x, e.y);
    },
  };
}
