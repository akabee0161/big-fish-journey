import { describe, expect, test } from 'vitest';
import type { AreaId, Fish } from '../core/types';
import { AREA_ORDER, AREAS } from '../data/areas';
import { LEGEND, fishById } from '../data/fish';
import { emptySave, type SaveData } from '../save/save';
import {
  CARPENTER_SPOTS, applyTalk, nextStep, boatTalks, carpenterBridge, carpenterTalks, introTalk, leaveTalk, needsIntro, nextClosed, prevArea, readyToShow, requesterTalks, showTo,
  type Talk, type TalkStep,
} from './journey';
import { REQUESTER_LINES, SHOW_LINES } from './lines';
import { bigFishOf, bigThreshold, regularFishOf } from './progress';

const wantOf = (area: AreaId): Fish => fishById(AREAS[area].requester.wantFishId)!;
const caughtOf = (...fish: Fish[]) => Object.fromEntries(fish.map((f) => [f.id, 1]));
/** 大物が出るだけの種類数の、普通の魚 */
const enough = (area: AreaId) => regularFishOf(area).slice(0, bigThreshold(area));
const saveOf = (part: Partial<SaveData>): SaveData => ({ ...emptySave(), ...part });
const before = (area: AreaId) => AREA_ORDER.slice(0, AREA_ORDER.indexOf(area));

const other = (lines: string[], fish: Fish | null = null, shadow = false): TalkStep => ({ speaker: 'other', lines, fish, shadow, star: false });
/** 「ほしの魚の影」を出す段 */
const star = (lines: string[]): TalkStep => ({ ...other(lines), star: true });
const player = (lines: string[], fish: Fish | null = null): TalkStep => ({ speaker: 'player', lines, fish, shadow: false, star: false });

const namazu = wantOf('pond');
const ask = (area: AreaId) => other(REQUESTER_LINES[area].ask, wantOf(area), true);
const sure = player(['うん！ まかせて！']);
const thanks = (area: AreaId) => other(REQUESTER_LINES[area].thanks);
const hint = (area: AreaId) => other(REQUESTER_LINES[area].hint);
const more = (n: number) => other([`あと ${n} しゅるい`, 'さかなを つると', 'おおものが でてくるよ']);

describe('頼む人の会話', () => {
  test('はじめて・まだ釣っていない', () => {
    expect(requesterTalks('pond', emptySave())).toEqual([{ who: 'pond', steps: [ask('pond'), sure], end: 'met', area: 'pond' }]);
  });

  test('はじめて・もう釣っている', () => {
    const save = saveOf({ caught: caughtOf(...enough('pond'), namazu) });
    expect(requesterTalks('pond', save)).toEqual([
      { who: 'pond', steps: [ask('pond'), player(['もう つったよ！ みて！'], namazu), thanks('pond')], end: 'hint', area: 'pond' },
    ]);
  });

  test('2 回目・釣ってきた', () => {
    const save = saveOf({ met: ['pond'], caught: caughtOf(...enough('pond'), namazu) });
    expect(requesterTalks('pond', save)).toEqual([
      { who: 'pond', steps: [player(['つって きたよ！ みて！'], namazu), thanks('pond')], end: 'hint', area: 'pond' },
    ]);
  });

  test('2 回目・まだ', () => {
    expect(requesterTalks('pond', saveOf({ met: ['pond'] }))).toEqual([{ who: 'pond', steps: [ask('pond'), sure], end: 'none', area: 'pond' }]);
  });

  test('お礼の後、大物の前・後', () => {
    const done = saveOf({ met: ['pond'], requestsDone: ['pond'], caught: caughtOf(...enough('pond')) });
    expect(requesterTalks('pond', done)).toEqual([
      { who: 'pond', steps: [hint('pond')], end: 'none', area: 'pond' },
    ]);
    const caught = { ...done.caught, ...caughtOf(bigFishOf('pond')) };
    expect(requesterTalks('pond', { ...done, caught })).toEqual([
      { who: 'pond', steps: [other(REQUESTER_LINES.pond.after)], end: 'none', area: 'pond' },
    ]);
  });

  test('種類が足りないとき、お礼の次の会話と、「きいろい わ」の後の段で「あと N しゅるい」と言う', () => {
    const left = bigThreshold('pond') - 1; // ナマズの 1 種類だけ
    const save = saveOf({ met: ['pond'], caught: caughtOf(namazu) });
    const talks = requesterTalks('pond', save);
    expect(talks.map((t) => t.end)).toEqual(['hint', 'none']);
    expect(talks[1]).toEqual({ who: 'pond', steps: [more(left)], end: 'none', area: 'pond' });
    expect(requesterTalks('pond', { ...save, requestsDone: ['pond'] })).toEqual([
      { who: 'pond', steps: [hint('pond'), more(left)], end: 'none', area: 'pond' },
    ]);
  });
});

describe('船長（みなと の頼む人）に、大物を見せる', () => {
  const big = bigFishOf('port');
  const kasago = wantOf('port');
  const atPort = (part: Partial<SaveData>) => saveOf({ shown: before('port'), ...part });
  const { praise, clue, close } = SHOW_LINES.port;
  const show = (words: string): Talk => ({ who: 'port', steps: [player([words], big), other(praise), star(clue), other([...close, 'ふねを さわってね'])], end: 'open', area: 'offshore' });

  test('大物とはじめての頼みごとが重なれば、頼みごと → 見せる の順', () => {
    expect(requesterTalks('port', atPort({ caught: caughtOf(big) }))).toEqual([
      { who: 'port', steps: [ask('port'), sure], end: 'met', area: 'port' },
      show('それから これも みて！'),
    ]);
  });

  test('お題の魚も釣っていれば、お礼（足りなければ しゅるい）まで済ませてから見せる', () => {
    const first: Talk = { who: 'port', steps: [ask('port'), player(['もう つったよ！ みて！'], kasago), thanks('port')], end: 'hint', area: 'port' };
    const full = atPort({ caught: caughtOf(big, kasago, ...enough('port')) });
    expect(requesterTalks('port', full)).toEqual([first, show('それから これも みて！')]);
    const few = requesterTalks('port', atPort({ caught: caughtOf(big, kasago) }));
    expect(few).toHaveLength(3);
    expect(few[1]!.steps[0]!.lines[0]).toMatch(/^あと \d+ しゅるい$/);
    expect(few[2]).toEqual(show('それから これも みて！'));
  });

  test('話したことがあって、お題がまだ・もう済んだ なら、見せるだけ', () => {
    expect(requesterTalks('port', atPort({ met: ['port'], caught: caughtOf(big) }))).toEqual([show('みて！ おおものだよ！')]);
    const done = atPort({ met: ['port'], requestsDone: ['port'], caught: caughtOf(big, kasago) });
    expect(requesterTalks('port', done)).toEqual([show('みて！ おおものだよ！')]);
  });

  test('見せた後は、ほかの頼む人と同じ', () => {
    const after = atPort({ shown: [...before('port'), 'port'], met: ['port'], caught: caughtOf(big) });
    expect(requesterTalks('port', after)).toEqual([{ who: 'port', steps: [ask('port'), sure], end: 'none', area: 'port' }]);
  });
});

describe('大工の会話', () => {
  test('まだ大物を釣っていない', () => {
    expect(carpenterTalks('brook', emptySave())).toEqual([{
      who: 'carpenter',
      steps: [
        other(['ぼくは だいく！', 'はしが こわれて', 'とおれないんだ']),
        other(['ぬまの おおものを', 'みせて くれたら', 'げんきに なおすよ！']),
        sure,
      ],
      end: 'none',
      area: 'brook',
    }]);
  });

  test('大物を見せる', () => {
    expect(carpenterTalks('brook', saveOf({ caught: caughtOf(bigFishOf('pond')) }))).toEqual([{
      who: 'carpenter',
      steps: [
        player(['みて！ おおものだよ！'], bigFishOf('pond')),
        other(['すごい おおものだ！', 'でも せなかに', 'ほしは ないなあ']),
        star(['ほしの さかなは', 'うみに いるらしいよ']),
        other(['げんきが でた！', 'はしを なおすよ！']),
      ],
      end: 'open',
      area: 'brook',
    }]);
  });

  test('直した後', () => {
    const save = saveOf({ caught: caughtOf(bigFishOf('pond')), shown: ['pond'] });
    expect(carpenterTalks('brook', save)).toEqual([leaveTalk('brook')]);
  });

  test('直した大工は、次の橋へ行くと言う。最後の橋では、全部直ったと言う', () => {
    const says = (area: AreaId, lines: string[]) =>
      expect(leaveTalk(area)).toEqual({ who: 'carpenter', steps: [other(lines)], end: 'none', area });
    says('brook', ['つぎの はしを', 'なおしに いくよ！']);
    says('port', ['これで はしは', 'ぜんぶ なおったよ！']);
  });
});

describe('博士に、ダイオウイカを見せる', () => {
  const squid = bigFishOf('deep');
  const save = (part: Partial<SaveData>) => saveOf({ shown: before('deep'), caught: caughtOf(squid), ...part });
  const shown = {
    who: 'deep', end: 'legend', area: 'deep',
    steps: [
      player(['ついに つったよ！', 'ぬしだ！'], squid),
      other(['すごい！ でも まって', 'せなかに ほしが ないわ']),
      player(['ええーっ！？']),
      other(['ほしの さかなは', 'うみの うえの ほうを', 'およぐはずよ']),
      star(['ひろくて あたたかい…', 'そう！ おきだわ！']),
      player(['おきに いって みる！']),
    ],
  };

  test('はじめて話し、お題がまだなら、頼む会話のあとに見せる', () => {
    expect(requesterTalks('deep', save({}))).toEqual([{ who: 'deep', steps: [ask('deep'), sure], end: 'met', area: 'deep' }, shown]);
  });
  test('2 度目でお題がまだ・もう済んだ なら、見せるだけ', () => {
    expect(requesterTalks('deep', save({ met: ['deep'] }))).toEqual([shown]);
    expect(requesterTalks('deep', save({ met: ['deep'], requestsDone: ['deep'] }))).toEqual([shown]);
  });
  test('お題の魚も釣っていれば、お礼まで済ませてから見せる', () => {
    const talks = requesterTalks('deep', save({ met: ['deep'], caught: caughtOf(squid, wantOf('deep'), ...enough('deep')) }));
    expect(talks.map((t) => t.end)).toEqual(['hint', 'legend']);
  });
  test('見せると しんかい が shown に入り、もう見せない。開く場所は増えない', () => {
    const after = applyTalk(save({}), shown as Talk);
    expect(after.shown).toEqual(AREA_ORDER);
    expect(nextClosed(after.shown)).toBeNull();
    expect(requesterTalks('deep', { ...after, requestsDone: ['deep'] }).map((t) => t.end)).toEqual(['none']);
  });
  test('会話の間にダイオウイカの記録が消えていたら、見せたことにしない', () => {
    expect(applyTalk(emptySave(), shown as Talk)).toEqual(emptySave());
  });
});

describe('結びの後の、おじいさん', () => {
  const save = { shown: AREA_ORDER, caught: caughtOf(LEGEND, bigFishOf('pond'), ...enough('pond')), legendSeen: true };
  test('頼まれごとが済んでいれば、ゆめが かなった と言う', () => {
    expect(requesterTalks('pond', saveOf({ ...save, requestsDone: ['pond'] })).map((t) => t.steps)).toEqual([[other(['ゆめが かなったわい', 'つぎは なにを つろうかの'])]]);
  });
  test('済んでいなければ、頼む会話が先', () => {
    expect(requesterTalks('pond', saveOf(save))[0]!.steps[0]).toEqual(ask('pond'));
  });
  test('博士は、ジンベエザメを釣った後、見つかったことを喜ぶ', () => {
    const deep = saveOf({ shown: AREA_ORDER, requestsDone: ['deep'], caught: caughtOf(bigFishOf('deep')) });
    expect(requesterTalks('deep', deep)[0]!.steps).toEqual([other(REQUESTER_LINES.deep.after)]);
    expect(requesterTalks('deep', { ...deep, caught: { ...deep.caught, [LEGEND.id]: 1 } })[0]!.steps).toEqual([other(['ほしの さかな いたのね！', 'だいはっけんだわ！'])]);
  });
  test('ほかの人の言葉は変わらない', () => {
    expect(requesterTalks('port', saveOf({ ...save, caught: caughtOf(bigFishOf('port')), requestsDone: ['port'] }))[0]!.steps).toEqual([other(REQUESTER_LINES.port.after)]);
  });
});

test('釣れた画面で見せに行く相手', () => {
  expect(showTo(bigFishOf('pond'), true)).toBe('carpenter');
  expect(showTo(bigFishOf('rocky'), true)).toBe('carpenter');
  for (const area of ['port', 'offshore', 'coral'] as const) expect(showTo(bigFishOf(area), true)).toBe('port');
  expect(showTo(bigFishOf('deep'), true)).toBe('deep');
  for (const fish of [bigFishOf('deep'), bigFishOf('pond')]) expect(showTo(fish, false)).toBeNull();
  for (const fish of [LEGEND, fishById('funa')!]) expect(showTo(fish, true)).toBeNull();
});

describe('船の会話', () => {
  test.each(['offshore', 'coral'] as const)('見せる大物があれば、船長に見せて %s へ行けるようになる', (area) => {
    const from = prevArea(area) as 'port' | 'offshore';
    const big = bigFishOf(from);
    const { praise, clue, close } = SHOW_LINES[from];
    const save = saveOf({ shown: before(prevArea(area)!), caught: caughtOf(big) });
    for (const anyOpen of [true, false]) {
      expect(boatTalks(save, anyOpen)).toEqual([{
        who: 'port',
        steps: [player(['みて！ おおものだよ！'], big), other(praise), star(clue), other(close)],
        end: 'open',
        area,
      }]);
    }
  });

  test('さんごのうみ の大物を見せると、わざと違う方へ思わせる（ほしの影でなく、ダイオウイカの影）', () => {
    const save = saveOf({ shown: before('coral'), caught: caughtOf(bigFishOf('coral')) });
    const [talk] = boatTalks(save, true);
    expect(talk!.area).toBe('deep');
    expect(talk!.steps[2]).toEqual(other(['くらい うみの そこに', 'ぬしが いるんですって！'], bigFishOf('deep'), true));
  });

  test('見せる大物が無いとき、行き先があれば話さず、無ければ まだ乗れない', () => {
    const save = saveOf({ shown: before('port') });
    expect(boatTalks(save, true)).toEqual([]);
    expect(boatTalks(save, false)).toEqual([
      { who: 'port', steps: [other(['まだ のれないよ', 'ここの おおものを', 'みせて くれたら のせるね'])], end: 'none', area: 'port' },
    ]);
  });
});

test('せりふは、吹き出しに入る長さ（1 行に空白を除いて 12 文字、3 行まで。魚の絵があれば 2 行まで）', () => {
  const talks: Talk[] = [introTalk('boy'), introTalk('girl'), ...(Object.keys(CARPENTER_SPOTS) as AreaId[]).map(leaveTalk)];
  AREA_ORDER.forEach((area, i) => {
    const shown = AREA_ORDER.slice(0, i);
    const want = wantOf(area);
    for (const caught of [{}, caughtOf(want), caughtOf(bigFishOf(area)), caughtOf(want, bigFishOf(area))]) {
      for (const met of [[], [area]]) {
        for (const requestsDone of [[], [area]]) talks.push(...requesterTalks(area, saveOf({ shown, caught, met, requestsDone })));
      }
      talks.push(...boatTalks(saveOf({ shown, caught }), false));
      const next = AREA_ORDER[i + 1];
      if (next && CARPENTER_SPOTS[next]) {
        talks.push(...carpenterTalks(next, saveOf({ shown, caught })), ...carpenterTalks(next, saveOf({ shown: [...shown, area], caught })));
      }
    }
  });
  expect(talks.length).toBeGreaterThan(100);
  for (const step of talks.flatMap((t) => t.steps)) {
    expect(step.lines.length, step.lines.join('／')).toBeLessThanOrEqual(step.fish || step.star ? 2 : 3);
    for (const line of step.lines) {
      expect(line.replaceAll(' ', '').length, line).toBeLessThanOrEqual(12);
      expect(line, '画面の文字は、ひらがな・カタカナだけ').toMatch(/^[ぁ-んァ-ヶー0-9 ！？。、…]+$/);
    }
  }
});

describe('始まりの会話', () => {
  test('まだ何も釣っておらず、始まりを見ていないときだけ出す', () => {
    expect(needsIntro(emptySave())).toBe(true);
    expect(needsIntro(saveOf({ caught: { funa: 1 } }))).toBe(false);
    expect(needsIntro(saveOf({ introSeen: true }))).toBe(false);
  });

  test('おじいさんと 5 段話し、2 段目で ほしの魚の影を見せる', () => {
    const talk = introTalk('boy');
    expect(talk.who).toBe('pond');
    expect(talk.steps.map((s) => s.speaker)).toEqual(['other', 'other', 'other', 'player', 'other']);
    expect(talk.steps.map((s) => s.star)).toEqual([false, true, false, false, false]);
  });

  test('主人公は、女の子なら わたし、ほかは ぼく', () => {
    expect(introTalk('girl').steps[3]!.lines).toEqual(['わたしは しんじるよ！', 'ぜったい みつける！']);
    for (const look of ['boy', null] as const) expect(introTalk(look).steps[3]!.lines[0]).toBe('ぼくは しんじるよ！');
  });

  test('終わると、見たことにする', () => {
    expect(applyTalk(emptySave(), introTalk('boy'))).toEqual({ ...emptySave(), introSeen: true });
  });
});

describe('会話が終わったときの記録', () => {
  const talk = (end: Talk['end'], area: AreaId): Talk => ({ who: area, steps: [], end, area });

  test('終わりごとに決まった所へ足し、2 回足しても増えない。元の値は変わらない', () => {
    const save = saveOf({ caught: caughtOf(namazu, bigFishOf('pond')) });
    const copy = structuredClone(save);
    const twice = (t: Talk) => applyTalk(applyTalk(save, t), t);
    expect(twice(talk('none', 'pond'))).toEqual(save);
    expect(twice(talk('met', 'pond'))).toEqual({ ...save, met: ['pond'] });
    expect(twice(talk('hint', 'pond'))).toEqual({ ...save, met: ['pond'], requestsDone: ['pond'] });
    expect(twice(talk('open', 'brook'))).toEqual({ ...save, shown: ['pond'] });
    expect(save).toEqual(copy);
  });

  test('大物の記録が消えていたら見せたことにしない', () => {
    const save = emptySave();
    expect(applyTalk(save, talk('open', 'brook'))).toBe(save);
  });

  test('頼まれた魚の記録が消えていたら、済んだことにしない', () => {
    expect(applyTalk(emptySave(), talk('hint', 'pond'))).toEqual({ ...emptySave(), met: ['pond'] });
  });
});

test('会話の段は、最後の次が無い', () => {
  const [talk] = requesterTalks('pond', emptySave());
  expect(nextStep(talk!.steps, 0)).toBe(1);
  expect(nextStep(talk!.steps, 1)).toBeNull();
});

describe('頼む魚のデータ', () => {
  test("every request is catchable before the requester's big fish", () => {
    AREA_ORDER.forEach((area, i) => {
      const fish = fishById(AREAS[area].requester.wantFishId);
      expect(fish, area).toBeDefined();
      const reachable = i === 0 ? ['pond'] : AREA_ORDER.slice(0, i);
      expect(reachable, `${area} の頼む魚 ${fish!.id}（${fish!.area}）`).toContain(fish!.area);
    });
  });

  test('wantFishId は大物でない', () => {
    for (const a of AREA_ORDER) expect(fishById(AREAS[a].requester.wantFishId)!.big, a).toBe(false);
  });
});

describe('旅の順番', () => {
  test('ぬま から しんかい まで、大物を釣って見せるたびに 1 つずつ開く', () => {
    let save = emptySave();
    AREA_ORDER.slice(0, -1).forEach((area, i) => {
      const next = AREA_ORDER[i + 1]!;
      expect(nextClosed(save.shown)).toBe(next);
      expect(readyToShow(save)).toBeNull();
      save = { ...save, caught: { ...save.caught, [bigFishOf(area).id]: 1 } };
      expect(readyToShow(save)).toBe(next);
      const bridge = carpenterBridge(save.shown);
      const talks = bridge ? carpenterTalks(bridge, save) : boatTalks(save, false);
      save = talks.reduce(applyTalk, save);
    });
    expect(nextClosed(save.shown)).toBeNull();
    save = { ...save, caught: { ...save.caught, [bigFishOf('deep').id]: 1 } };
    expect(readyToShow(save)).toBeNull();
  });

  test('大工は、まだ開いていない最初の橋にいて、船の場所だけが残るといない', () => {
    expect(carpenterBridge([])).toBe('brook');
    expect(carpenterBridge(before('port').slice(0, -1))).toBe('port');
    expect(carpenterBridge(before('port'))).toBeNull();
    expect(Object.keys(CARPENTER_SPOTS)).toEqual(['brook', 'stream', 'beach', 'tideflat', 'rocky', 'port']);
  });
});
