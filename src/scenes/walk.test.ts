import { afterEach, describe, expect, test, vi } from 'vitest';
import type { AreaId, Vec2 } from '../core/types';
import { AREA_ORDER, AREAS } from '../data/areas';
import worldJson from '../data/world.json';
import { CARPENTER_SPOTS } from '../game/journey';
import { REQUESTER_LINES } from '../game/lines';
import { bigFishOf, bigThreshold, regularFishOf } from '../game/progress';
import { emptySave, type SaveData } from '../save/save';
import { CORNER_BUTTON, CORNER_GUARD } from '../render/corner-button';
import { LOGICAL_H, LOGICAL_W, TILE } from '../render/viewport';
import { findCastSpot } from '../world/cast';
import { START_POS, isWalkable, loadWorld } from '../world/map';
import { SAIL_STOPS } from '../world/sail';
import type { GameContext } from './context';
import { MIN_SHOW_TIME } from './dismiss';
import { SAIL_FADE, menuCards } from './sail-menu';
import { createWalkScene } from './walk';

test('船で着いた位置の保存で、別のタブで進んだ釣果を消さない（保存済みの最新のセーブに位置だけ足す）', () => {
  const [port, offshore] = SAIL_STOPS;
  const shown = AREA_ORDER.slice(0, AREA_ORDER.indexOf('offshore'));
  const caught = Object.fromEntries(shown.map((a) => [bigFishOf(a).id, 1]));
  let stored: SaveData = { ...emptySave(), caught, shown, player: offshore!.dock };
  const ctx = {
    map: loadWorld(worldJson),
    save: stored,
    persist(save: SaveData) { ctx.save = stored = save; },
    latestSave: () => stored,
    go: () => {},
    rng: () => 0.5,
  } as unknown as GameContext;
  const scene = createWalkScene(ctx);

  scene.onPointer({ kind: 'down', x: 135, y: 240 - 2 * 16, id: 1 }); // 主人公は画面のまん中。2 マス上の船首を押す
  scene.update(MIN_SHOW_TIME + 0.01);
  stored = { ...stored, caught: { ...caught, madai: 2 } }; // 行き先の画面を出している間に、別のタブで釣った
  const card = menuCards([{ area: 'port', open: true }])[0]!;
  scene.onPointer({ kind: 'down', x: card.x + 5, y: card.y + 5, id: 1 });
  scene.update(SAIL_FADE);

  expect(stored.player).toEqual(port!.dock);
  expect(stored.caught).toEqual({ ...caught, madai: 2 });
});

afterEach(() => vi.unstubAllGlobals());

/** 何を呼ばれても何もしない描画先。fillText の文字を said に、四角と、塗った図形の色を drawn に集める */
function fakeCanvas(said: string[] = [], drawn: string[] = []): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    fillText: (t: string) => { said.push(t); },
    fillRect: (x: number, y: number, w: number, h: number) => { drawn.push([target.fillStyle, x, y, w, h].join()); },
    fill: (path?: { d?: string }) => { drawn.push(`fill ${target.fillStyle} ${path?.d ?? ''}`); },
  };
  return new Proxy(target, { get: (o, k) => o[k as string] ?? (() => {}) }) as unknown as CanvasRenderingContext2D;
}

/** 大物を見せる会話の段の数（見せる・感想・手がかり・締め） */
const SHOW = 4;

const PLACE_NAMES = AREA_ORDER.map((a) => AREAS[a].name);

/** 歩く画面と、保存（stored を書き換えると、別のタブが保存したことになる） */
function play(start: Partial<SaveData> & { player: Vec2 }, settle = CORNER_GUARD) {
  const go = vi.fn();
  const map = loadWorld(worldJson);
  const tab = { stored: { ...emptySave(), introSeen: true, ...start } as SaveData };
  const ctx = {
    map,
    save: tab.stored,
    persist(save: SaveData) { ctx.save = tab.stored = save; },
    latestSave: () => tab.stored,
    go,
    rng: () => 0.5,
  } as unknown as GameContext;
  const scene = createWalkScene(ctx);
  scene.update(settle); // 出てすぐは、右上のボタンを押しても開かない
  const tapAt = (x: number, y: number) => scene.onPointer({ kind: 'down', x, y, id: 1 });
  const draw = () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => fakeCanvas() }) });
    vi.stubGlobal('Path2D', class { constructor(readonly d: string) {} });
    const [said, dots, arrows]: [string[], string[], string[]] = [[], [], []];
    scene.draw(fakeCanvas([], dots), fakeCanvas(said, arrows), { scale: 1, offsetX: 0, offsetY: 0 });
    return { said, dots, arrows };
  };
  return {
    tab, go, map,
    /** 主人公が from に立っているとき（画面のまん中）に、マス cell を押す */
    tap: (from: Vec2, cell: Vec2) => tapAt(LOGICAL_W / 2 + (cell.x - from.x) * TILE, LOGICAL_H / 2 + (cell.y - from.y) * TILE),
    talk: (times: number) => { for (let i = 0; i < times; i++) tapAt(LOGICAL_W / 2, LOGICAL_H - 60); },
    /** いま画面に出ている文字（左上の札の、場所の名前を除く） */
    texts: () => draw().said.filter((t) => !PLACE_NAMES.includes(t)),
    /** 届かない水の「×」が出ているか */
    miss: () => draw().dots.some((d) => d.startsWith('#e03030,')),
    /** 画面の端に、つぎの相手への矢印が出ているか */
    arrow: () => draw().arrows.some((d) => d.startsWith('fill #ff7a2f')),
    /** 主人公が from に立っているとき（画面のまん中）の、大工のいる所（マスの単位）。仮の絵の体の四角で見つける */
    carpenterAt: (from: Vec2): Vec2 | null => {
      const body = draw().dots.find((d) => d.startsWith('#8a5a2e,') && d.endsWith(',8,8'));
      if (!body) return null;
      const [x, y] = body.split(',').slice(1, 3).map(Number) as [number, number];
      const round = (v: number) => Math.round(v * 10) / 10;
      return { x: round(from.x + (x + 4 - LOGICAL_W / 2) / TILE), y: round(from.y + (y + 10 - TILE / 2 - LOGICAL_H / 2) / TILE) };
    },
    zukan: () => tapAt(CORNER_BUTTON.x + 5, CORNER_BUTTON.y + 5),
    wait: (seconds: number) => { for (let i = 0; i < Math.round(seconds / 0.05); i++) scene.update(0.05); },
  };
}

describe('始まりの会話', () => {
  const fresh = { introSeen: false, player: START_POS };

  test('出た直後に連打しても、読む前に進まない。0.8 秒後から進み、5 段で終わって記録する', () => {
    const g = play(fresh, 0);
    const first = g.texts();
    expect(first[0]).toBe('わしは むかし');
    g.talk(3);
    expect(g.texts()).toEqual(first);
    g.wait(MIN_SHOW_TIME + 0.05);
    g.talk(4);
    expect(g.tab.stored.introSeen).toBe(false);
    g.talk(1);
    expect(g.tab.stored.introSeen).toBe(true);
    expect(g.texts()).toEqual([]);
  });

  test('始まりの間は、図鑑を開かず、歩きもしない', () => {
    const g = play(fresh);
    g.zukan();
    expect(g.go).not.toHaveBeenCalled();
    expect(g.tab.stored.player).toEqual(START_POS);
  });

  test('見終えていれば出ない', () => {
    expect(play({ player: START_POS }).texts()).toEqual([]);
  });
});

describe('大工に大物を見せる', () => {
  const carpenter = CARPENTER_SPOTS.brook!;
  const beside = { x: carpenter.x, y: carpenter.y + 1 };
  const across = { x: carpenter.x + 4, y: carpenter.y };
  const holding = { caught: { [bigFishOf('pond').id]: 1 }, player: beside };

  test('大工に見せると橋が直り、渡れる', () => {
    const g = play(holding);
    g.tap(beside, carpenter);
    g.talk(SHOW - 1);
    expect(g.tab.stored.shown).toEqual([]); // まだ話の途中
    g.talk(1);
    expect(g.tab.stored.shown).toEqual(['pond']);
    g.wait(3.1 + MIN_SHOW_TIME);
    expect(g.texts()).toEqual(['つぎの はしを', 'なおしに いくよ！']);
    g.talk(1);
    g.tap(beside, across);
    g.wait(3);
    g.zukan();
    expect(g.go).toHaveBeenCalledWith('zukan');
    expect(g.tab.stored.player).toEqual(across);
  });

  test('直している間の操作は無視される', () => {
    const g = play(holding);
    g.tap(beside, carpenter);
    g.talk(SHOW);
    g.wait(1);
    g.tap(beside, { x: beside.x + 1, y: beside.y });
    g.zukan();
    g.wait(1.5);
    g.zukan();
    expect(g.go).not.toHaveBeenCalled();
    g.wait(1 + MIN_SHOW_TIME);
    g.talk(1);
    g.zukan();
    expect(g.go).toHaveBeenCalledTimes(1);
    expect(g.tab.stored.player).toEqual(beside);
  });

  test('直している間から押し続けても、つぎの橋へ行くせりふは、すぐには閉じない', () => {
    const g = play(holding);
    g.tap(beside, carpenter);
    g.talk(SHOW);
    g.wait(3.1);
    g.talk(1);
    expect(g.texts()).toEqual(['つぎの はしを', 'なおしに いくよ！']);
    g.wait(MIN_SHOW_TIME);
    g.talk(1);
    expect(g.texts()).toEqual(['かわへ いけるよ！']);
  });

  test('会話の間に別のタブで釣った分が残る', () => {
    const g = play(holding);
    g.tap(beside, carpenter);
    g.tab.stored = { ...g.tab.stored, caught: { ...holding.caught, madai: 2 } };
    g.talk(SHOW);
    expect(g.tab.stored.shown).toEqual(['pond']);
    expect(g.tab.stored.caught).toEqual({ ...holding.caught, madai: 2 });
  });

  test('会話の間に別のタブで「はじめから」にされたら、見せたことにならず、橋も直らない', () => {
    const g = play(holding);
    g.tap(beside, carpenter);
    g.tab.stored = emptySave();
    g.talk(SHOW);
    expect(g.tab.stored.shown).toEqual([]);
    g.wait(3);
    expect(g.texts()).toEqual([]);
    expect(g.carpenterAt(beside)).toEqual(carpenter); // 歩き出さない
    g.tap(beside, across);
    g.wait(3);
    g.zukan();
    expect(g.go).toHaveBeenCalledTimes(1);
    expect(g.tab.stored.player!.x).toBeLessThan(carpenter.x + 2); // 橋の手前
  });

  test('「いけるよ！」の帯は、大工の会話の間は時間が進まず、閉じた後にも見える', () => {
    const g = play(holding);
    g.tap(beside, carpenter);
    g.talk(SHOW);
    g.wait(3.1);
    g.wait(5);
    g.talk(1);
    expect(g.texts()).toEqual(['かわへ いけるよ！']);
    g.wait(3);
    expect(g.texts()).toEqual([]);
  });
});

describe('直した大工が、つぎの橋へ歩く', () => {
  const before = (area: AreaId): AreaId[] => AREA_ORDER.slice(0, AREA_ORDER.indexOf(area));
  /** area の橋の大工のとなりで、橋を直してもらい、大工の会話を閉じた所。more は、ほかに釣った魚 */
  function mended(area: AreaId, beside: Vec2, more: string[] = []) {
    const prev = AREA_ORDER[AREA_ORDER.indexOf(area) - 1]!;
    const caught = Object.fromEntries([bigFishOf(prev).id, ...more].map((id) => [id, 1]));
    const g = play({ shown: before(prev), caught, player: beside });
    g.tap(beside, CARPENTER_SPOTS[area]!);
    g.talk(SHOW);
    g.wait(3.1 + MIN_SHOW_TIME);
    return g;
  }

  test('主人公が止まっていても、すなはま から ひがた の橋まで歩いて着く。着けば話せる', () => {
    const beside = { x: 25, y: 102 };
    const g = mended('beach', beside);
    expect(g.carpenterAt(beside)).toEqual(CARPENTER_SPOTS.beach); // 会話の間は止まっている
    g.talk(1);
    g.wait(1);
    const walking = g.carpenterAt(beside)!;
    expect(walking).not.toEqual(CARPENTER_SPOTS.beach);
    expect(walking).not.toEqual(CARPENTER_SPOTS.tideflat);
    g.wait(4);
    expect(g.carpenterAt(beside)).toEqual(CARPENTER_SPOTS.tideflat);
    g.tap(beside, CARPENTER_SPOTS.tideflat!);
    g.wait(5);
    expect(g.texts()[0]).toBe('ぼくは だいく！');
  });

  test('ウキを待つ間も歩く', () => {
    const beside = { x: 25, y: 102 };
    const g = mended('beach', beside);
    g.talk(1);
    g.tap(beside, { x: 23, y: 102 }); // 川。その場から届く
    g.wait(1);
    const at = g.carpenterAt(beside)!;
    expect(Math.abs(at.x - 25) + Math.abs(at.y - 103)).toBeCloseTo(4, 0);
  });

  test('ほかの人と話している間は止まり、終わると続きを歩く', () => {
    const beside = { x: 34, y: 112 };
    const g = mended('rocky', beside);
    g.talk(1);
    const { x, y } = AREAS.tideflat.requester;
    g.tap(beside, { x, y });
    g.wait(1.5);
    expect(g.texts().length).toBeGreaterThan(0); // 頼む人と話している
    const at = g.carpenterAt(beside);
    expect(at).not.toBeNull();
    g.wait(2);
    expect(g.carpenterAt(beside)).toEqual(at);
    g.talk(2);
    g.wait(0.5);
    expect(g.carpenterAt(beside)).not.toEqual(at);
  });

  test('遠い けいりゅう の橋には、主人公が止まったままでも、両方が画面の外に出たら着く。着くまで矢印は出ない', () => {
    const at = CARPENTER_SPOTS.brook!;
    const beside = { x: at.x, y: at.y + 1 };
    const g = mended('brook', beside, [bigFishOf('brook').id]);
    g.talk(1);
    g.wait(1);
    expect(g.carpenterAt(beside)).not.toBeNull();
    expect(g.arrow()).toBe(false);
    g.wait(9);
    expect(g.arrow()).toBe(true);
  });

  test('歩いている途中で図鑑へ移っても、開き直すと けいりゅう の橋に着いている', () => {
    const at = CARPENTER_SPOTS.brook!;
    const g = mended('brook', { x: at.x, y: at.y + 1 });
    g.talk(1);
    g.wait(1);
    g.zukan();
    expect(g.go).toHaveBeenCalledWith('zukan');
    const next = CARPENTER_SPOTS.stream!;
    const beside = { x: next.x, y: next.y + 1 };
    const again = play({ ...g.tab.stored, player: beside });
    expect(again.carpenterAt(beside)).toEqual(next);
    again.tap(beside, next);
    expect(again.texts()[0]).toBe('ぼくは だいく！');
  });

  test('みなと の橋を直した大工は、全部直ったと言って、その場に残る。開き直しても残り、話すと同じせりふ', () => {
    const at = CARPENTER_SPOTS.port!;
    const beside = { x: at.x, y: at.y + 1 };
    const done = ['これで はしは', 'ぜんぶ なおったよ！'];
    const g = mended('port', beside);
    expect(g.texts()).toEqual(done);
    g.talk(1);
    g.wait(5);
    expect(g.carpenterAt(beside)).toEqual(at);
    const again = play({ ...g.tab.stored, player: beside });
    expect(again.carpenterAt(beside)).toEqual(at);
    again.tap(beside, at);
    expect(again.texts()).toEqual(done);
  });

  test('みなと に残った大工の隣のマスを押すと歩き、大工のマスを押すと話す', () => {
    const at = CARPENTER_SPOTS.port!;
    const beside = { x: at.x, y: at.y + 1 };
    const next = { x: at.x + 1, y: at.y };
    const g = play({ shown: before('port'), player: beside });
    g.tap(beside, next);
    g.wait(1);
    g.zukan();
    expect(g.go).toHaveBeenCalledTimes(1);
    expect(g.tab.stored.player).toEqual(next);
    g.tap(next, at);
    g.zukan(); // 会話を閉じるだけ
    expect(g.go).toHaveBeenCalledTimes(1);
    g.zukan();
    expect(g.go).toHaveBeenCalledTimes(2);
  });
});

describe('押した所へ動く', () => {
  test('頼む人のとなりのマスを押すと、話さずにそのマスへ歩く。本人を押すと話す', () => {
    const { x, y } = AREAS.pond.requester;
    const from = { x, y: y + 2 };
    const next = { x, y: y + 1 };
    const g = play({ player: from });
    g.tap(from, next);
    g.wait(1);
    expect(g.texts()).toEqual([]);
    g.tap(next, { x, y });
    expect(g.texts()).toEqual(REQUESTER_LINES.pond.ask);
    g.talk(2);
    g.zukan();
    expect(g.tab.stored.player).toEqual(next);
  });

  /** from から見える水のうち、投げられる・投げられないもの */
  const water = (from: Vec2, reach: boolean): Vec2 => {
    const map = loadWorld(worldJson);
    for (let dy = -12; dy <= 12; dy++) {
      for (let dx = -7; dx <= 7; dx++) {
        const cell = { x: from.x + dx, y: from.y + dy };
        const plan = findCastSpot(map, from, cell, []);
        if (map.tile(cell.x, cell.y)?.kind === 'water' && (plan?.kind === 'cast') === reach) return cell;
      }
    }
    throw new Error(`${from.x},${from.y} から見える水が無い`);
  };
  const shore = { x: 20, y: 73 };

  test('届かない水を押すと「×」が 0.8 秒出る', () => {
    const g = play({ player: shore });
    g.tap(shore, water(shore, false));
    expect(g.miss()).toBe(true);
    g.wait(0.7);
    expect(g.miss()).toBe(true);
    g.wait(0.15);
    expect(g.miss()).toBe(false);
  });

  test('ほしの魚の影の左の端を押しても「×」は出ず、投げる', () => {
    const at = { x: 10, y: 154 };
    const g = play({ shown: AREA_ORDER, caught: { daiouika: 1 }, player: at });
    g.tap(at, { x: 3, y: 154 });
    expect(g.miss()).toBe(false);
    g.wait(20);
    expect(g.go.mock.calls[0]?.[1]?.fish?.id).toBe('jinbeizame');
  });
  test('届く水では「×」は出ない', () => {
    const g = play({ player: shore });
    g.tap(shore, water(shore, true));
    expect(g.miss()).toBe(false);
  });

  test('「×」が出ている間も、別の所を押せば歩き、話せる', () => {
    const carpenter = CARPENTER_SPOTS.brook!;
    const g = play({ player: shore });
    g.tap(shore, water(shore, false));
    g.tap(shore, carpenter);
    expect(g.miss()).toBe(true);
    g.wait(0.6); // 歩きかけたマスから、大工のとなりへ
    expect(g.texts()[0]).toBe('ぼくは だいく！');
  });
});

describe('頼む人のお礼', () => {
  test('はじめて話し、もう釣っていれば、お礼まで進む。大物の場所を映す間は動けない', () => {
    const { requester } = AREAS.pond;
    const map = loadWorld(worldJson);
    const beside = [[0, 1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: requester.x + dx!, y: requester.y + dy! })).find((c) => isWalkable(map, c.x, c.y, []))!;
    const fish = [...regularFishOf('pond').slice(0, bigThreshold('pond')).map((f) => f.id), requester.wantFishId];
    const g = play({ caught: Object.fromEntries(fish.map((id) => [id, 1])), player: beside });
    g.tap(beside, requester);
    g.talk(3);
    expect(g.tab.stored.requestsDone).toEqual(['pond']);
    expect(g.tab.stored.met).toEqual(['pond']);
    g.wait(2);
    g.zukan();
    g.wait(2.2);
    g.zukan();
    expect(g.go).not.toHaveBeenCalled();
    g.wait(0.2);
    g.zukan();
    expect(g.go).toHaveBeenCalledTimes(1);
    expect(g.tab.stored.player).toEqual(beside);
  });
});

describe('博士にダイオウイカを見せる', () => {
  test('頼まれごとを一度もしていなくても、頼む会話のあと最後まで進み、見せたことになる', () => {
    const { requester } = AREAS.deep;
    const beside = [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([dx, dy]) => ({ x: requester.x + dx!, y: requester.y + dy! })).find((c) => isWalkable(loadWorld(worldJson), c.x, c.y, AREA_ORDER))!;
    const shown: AreaId[] = AREA_ORDER.slice(0, -1);
    const g = play({ shown, caught: { [bigFishOf('deep').id]: 1 }, player: beside });
    g.tap(beside, requester);
    expect(g.texts()[0]).toBe(REQUESTER_LINES.deep.ask[0]);
    g.talk(2);
    expect(g.texts()).toEqual(['ついに つったよ！', 'ぬしだ！']);
    g.talk(5);
    expect(g.tab.stored.shown).toEqual(shown);
    expect(g.texts()).toEqual(['おきに いって みる！']);
    g.talk(1);
    expect(g.tab.stored.shown).toEqual(AREA_ORDER);
    expect(g.texts()).toEqual([]);
  });
});

describe('船長に大物を見せる', () => {
  test('はじめて会ったときに頼まれた魚も大物もあれば、お礼 → 場所を映す → 大物を見せる と続き、おき が開く', () => {
    const { requester } = AREAS.port;
    const shown: AreaId[] = AREA_ORDER.slice(0, AREA_ORDER.indexOf('port'));
    const beside = { x: requester.x, y: requester.y + 1 };
    const g = play({ shown, caught: { [requester.wantFishId]: 1, [bigFishOf('port').id]: 1 }, player: beside });
    g.tap(beside, requester);
    expect(g.texts()[0]).toBe(REQUESTER_LINES.port.ask[0]);
    g.talk(1);
    expect(g.texts()).toEqual(['もう つったよ！ みて！']);
    g.talk(1);
    expect(g.texts()[0]).toBe(REQUESTER_LINES.port.thanks[0]);
    g.talk(1);
    expect(g.tab.stored.requestsDone).toEqual(['port']);
    g.wait(2);
    expect(g.texts()).toEqual([]); // 言葉でなく、橙の ▼ で示す
    expect(g.arrow()).toBe(true);
    g.wait(2.4);
    expect(g.texts()[0]).toMatch(/^あと \d しゅるい$/);
    g.talk(1); // 出た直後の押しは無視される
    expect(g.texts()[0]).toMatch(/^あと \d しゅるい$/);
    g.wait(MIN_SHOW_TIME);
    g.talk(1);
    expect(g.texts()).toEqual(['それから これも みて！']);
    g.talk(SHOW - 1);
    expect(g.texts()).toContain('ふねを さわってね');
    expect(g.tab.stored.shown).toEqual(shown);
    g.talk(1);
    expect(g.tab.stored.shown).toEqual([...shown, 'port']);
    expect(g.texts()).toEqual(['おきへ いけるよ！']);
  });

  test('船を押して見せると、続けて行き先の画面が開き、新しい場所へ行ける', () => {
    const [port, offshore, coral] = SAIL_STOPS;
    const shown: AreaId[] = AREA_ORDER.slice(0, AREA_ORDER.indexOf('offshore'));
    const g = play({ shown, caught: { [bigFishOf('offshore').id]: 1 }, player: offshore!.dock });
    g.tap(offshore!.dock, { x: offshore!.dock.x, y: offshore!.dock.y - 2 }); // 船首
    g.talk(SHOW);
    expect(g.tab.stored.shown).toEqual([...shown, 'offshore']);
    g.wait(MIN_SHOW_TIME + 0.05);
    const card = menuCards([port!, coral!].map((s) => ({ area: s.area, open: true })))[1]!;
    g.tap({ x: 0, y: 0 }, { x: 0, y: (card.y + 5 - LOGICAL_H / 2) / TILE });
    g.wait(SAIL_FADE * 2 + 0.1);
    expect(g.tab.stored.player).toEqual(coral!.dock);
  });

  test('船を押して見せた後、すぐ行き先を選ぶと、着いてから「いけるよ！」の帯は出ない', () => {
    const [port, offshore, coral] = SAIL_STOPS;
    const shown: AreaId[] = AREA_ORDER.slice(0, AREA_ORDER.indexOf('offshore'));
    const g = play({ shown, caught: { [bigFishOf('offshore').id]: 1 }, player: offshore!.dock });
    const bow = { x: offshore!.dock.x, y: offshore!.dock.y - 2 };
    const card = menuCards([port!, coral!].map((s) => ({ area: s.area, open: true })))[1]!;
    g.tap(offshore!.dock, bow);
    g.talk(SHOW);
    g.wait(MIN_SHOW_TIME + 0.05);
    g.tap({ x: 0, y: 0 }, { x: 0, y: (card.y + 5 - LOGICAL_H / 2) / TILE });
    g.wait(SAIL_FADE * 2 + 0.1);
    expect(g.texts()).toEqual([]);
  });

  test('船を押して見せた後、× を押すと、「いけるよ！」の帯が見える', () => {
    const [, offshore] = SAIL_STOPS;
    const shown: AreaId[] = AREA_ORDER.slice(0, AREA_ORDER.indexOf('offshore'));
    const g = play({ shown, caught: { [bigFishOf('offshore').id]: 1 }, player: offshore!.dock });
    g.tap(offshore!.dock, { x: offshore!.dock.x, y: offshore!.dock.y - 2 });
    g.talk(SHOW);
    g.wait(MIN_SHOW_TIME + 0.05);
    g.zukan(); // 行き先の画面の × は、本のボタンと同じ四角
    expect(g.go).not.toHaveBeenCalled();
    expect(g.texts()).toEqual(['さんごのうみへ いけるよ！']);
  });
});

/** 船長に大物を見せ、行き先の画面を開いた所 */
function atSailMenu() {
  const [, offshore] = SAIL_STOPS;
  const shown: AreaId[] = AREA_ORDER.slice(0, AREA_ORDER.indexOf('offshore'));
  const g = play({ shown, caught: { [bigFishOf('offshore').id]: 1 }, player: offshore!.dock });
  g.tap(offshore!.dock, { x: offshore!.dock.x, y: offshore!.dock.y - 2 });
  g.talk(SHOW);
  g.wait(MIN_SHOW_TIME + 0.05);
  return g;
}


describe('右上のボタンの連打', () => {
  test('歩く画面が出た直後は、図鑑を開かない（図鑑の × の連打で、また開かないように）', () => {
    const g = play({ player: START_POS }, 0);
    g.zukan();
    g.wait(0.5);
    expect(g.go).not.toHaveBeenCalled();
    expect(g.tab.stored.player).toEqual(START_POS); // 歩きもしない
  });

  test('船の行き先を × で閉じた直後は、図鑑を開かない。0.4 秒後は開く', () => {
    const g = atSailMenu();
    g.zukan(); // ×
    g.zukan();
    expect(g.go).not.toHaveBeenCalled();
    g.wait(0.45);
    g.zukan();
    expect(g.go).toHaveBeenCalledWith('zukan');
  });
});
