// 旅の進み方: だれがどの順に言い、会話が終わると何が起きるか（純粋な関数）。せりふは lines.ts。描画と操作は scenes/walk.ts。
import type { AreaId, Fish, Vec2 } from '../core/types';
import { AREA_ORDER, AREAS } from '../data/areas';
import { LEGEND, fishById } from '../data/fish';
import type { Look, SaveData } from '../save/save';
import { doctorWaits } from './legend';
import { CARPENTER_LINES, DOCTOR_LINES, ENDING_LINES, INTRO_LINES, PLAYER_LINES, REQUESTER_LINES, SHOW_LINES } from './lines';
import { bigFishOf, bigsLeft, isAreaOpen, isLegendCaught, openedArea } from './progress';

/** 話す相手。頼む人は場所の ID、船長は port */
export type PersonName = AreaId | 'carpenter';

/** fish は会話の中に出す魚の絵。shadow は影で出すか。star は「ほしの魚の影」（正体を言わない）を出すか */
export type TalkStep = { speaker: 'other' | 'player'; lines: string[]; fish: Fish | null; shadow: boolean; star: boolean };

/** 会話 1 つ。end は、終わったときに起きること。area は end の対象の場所（open は開く場所） */
export type Talk = { who: PersonName; steps: TalkStep[]; end: 'none' | 'intro' | 'met' | 'hint' | 'open' | 'legend'; area: AreaId };

/** 大工の立つマス（こわれた橋の前）。開く場所ごと。無い場所へは船で行く */
export const CARPENTER_SPOTS: Partial<Record<AreaId, Vec2>> = {
  brook: { x: 20, y: 72 },
  stream: { x: 20, y: 38 },
  beach: { x: 25, y: 103 },
  tideflat: { x: 20, y: 112 },
  rocky: { x: 34, y: 113 },
  port: { x: 56, y: 112 },
};

export function prevArea(area: AreaId): AreaId | null {
  return AREA_ORDER[AREA_ORDER.indexOf(area) - 1] ?? null;
}

/** 開いていない最初の場所。全部開いていれば null */
export function nextClosed(shown: readonly AreaId[]): AreaId | null {
  return AREA_ORDER.find((area) => !isAreaOpen(area, shown)) ?? null;
}

/** 大工のいる橋。船の場所だけが残っていれば null */
export function carpenterBridge(shown: readonly AreaId[]): AreaId | null {
  const next = nextClosed(shown);
  return next && CARPENTER_SPOTS[next] ? next : null;
}

const has = (caught: Record<string, number>, fish: Fish) => (caught[fish.id] ?? 0) > 0;

/** 見せられる大物がいれば、見せると開く場所 */
export function readyToShow(save: Pick<SaveData, 'caught' | 'shown'>): AreaId | null {
  const next = nextClosed(save.shown);
  const prev = next && prevArea(next);
  return prev && has(save.caught, bigFishOf(prev)) ? next : null;
}

/** 釣れた画面で、見せに行く相手。大工・船長（port）・博士（deep）。はじめての大物でなければ null */
export function showTo(fish: Fish, firstTime: boolean): 'carpenter' | 'port' | 'deep' | null {
  const opened = openedArea(fish, firstTime);
  if (opened) return CARPENTER_SPOTS[opened] ? 'carpenter' : 'port';
  return firstTime && fish.id === bigFishOf('deep').id ? 'deep' : null;
}

function wantOf(area: AreaId): Fish {
  const id = AREAS[area].requester.wantFishId;
  const fish = fishById(id);
  if (!fish) throw new Error(`頼む魚 ${id} が魚の表に無い`);
  return fish;
}

const other = (lines: string[]): TalkStep => ({ speaker: 'other', lines, fish: null, shadow: false, star: false });
const star = (lines: string[]): TalkStep => ({ ...other(lines), star: true });
/** 相手が、魚の影を見せながら言う */
const hidden = (lines: string[], fish: Fish): TalkStep => ({ ...other(lines), fish, shadow: true });
const player = (lines: string[], fish: Fish | null = null): TalkStep => ({ speaker: 'player', lines, fish, shadow: false, star: false });
const SURE = player(PLAYER_LINES.sure);

/** 旅の始まりの会話を出すか */
export function needsIntro(save: Pick<SaveData, 'introSeen' | 'caught'>): boolean {
  return !save.introSeen && Object.keys(save.caught).length === 0;
}

/** 旅の始まり。おじいさんが、昔見た「ほしの魚」の話をする */
export function introTalk(look: Look | null): Talk {
  const { story, star: seen, doubt, vow, start } = INTRO_LINES;
  return { who: 'pond', steps: [other(story), star(seen), other(doubt), player(vow(look)), other(start)], end: 'intro', area: 'pond' };
}

/** 結びの前半。釣ったジンベエザメを海へ帰す */
export function releaseSteps(): TalkStep[] {
  return [player(ENDING_LINES.caught, LEGEND), player(ENDING_LINES.bye)];
}

/** 結びの後半。ぬま のおじいさんに話す */
export function homeSteps(): TalkStep[] {
  const { grandpa, real, thanks, again } = ENDING_LINES;
  return [player(grandpa, LEGEND), other(real), other(thanks), player(again)];
}

/** 大物が出るまでに足りない種類数を言う段。足りていれば無い */
function moreSteps(area: AreaId, save: SaveData): TalkStep[] {
  const left = bigsLeft(area, save.caught);
  return left > 0 ? [other([`あと ${left} しゅるい`, 'さかなを つると', 'おおものが でてくるよ'])] : [];
}

/** まだ済んでいない頼みごと */
function askTalks(area: AreaId, save: SaveData): Talk[] {
  const want = wantOf(area);
  const first = !save.met.includes(area);
  const ask = hidden(REQUESTER_LINES[area].ask, want);
  if (!has(save.caught, want)) return [{ who: area, steps: [ask, SURE], end: first ? 'met' : 'none', area }];

  const thanks = other(REQUESTER_LINES[area].thanks);
  const steps = first
    ? [ask, player(PLAYER_LINES.alreadyHave, want), thanks]
    : [player(PLAYER_LINES.showWant, want), thanks];
  const more = moreSteps(area, save);
  // 「あと N しゅるい」は、お礼の後に大物の場所を映してから言うので、別の会話にする
  return [{ who: area, steps, end: 'hint', area }, ...(more.length > 0 ? [{ who: area, steps: more, end: 'none', area } as const] : [])];
}

/** 大物を見せる会話の段。from は大物の場所、words は主人公の言葉、after は相手の最後の行 */
function showSteps(from: AreaId, words: string[], after: string[] = []): TalkStep[] {
  if (from === 'deep') throw new Error('しんかい の大物で開く場所は無い');
  const { praise, clue, close } = SHOW_LINES[from];
  return [
    player(words, bigFishOf(from)),
    other(praise),
    from === 'coral' ? hidden(clue, bigFishOf('deep')) : star(clue),
    other([...close, ...after]),
  ];
}

/** 船長に大物を見せる会話。area は開く場所 */
function captainTalk(area: AreaId, words: string[], after: string[] = []): Talk {
  return { who: 'port', steps: showSteps(prevArea(area)!, words, after), end: 'open', area };
}

/** 博士にダイオウイカを見せる会話。終わると、おき に「ほしの魚の影」が出る */
function doctorTalk(): Talk {
  const { caught, noStar, what, upper, offshore, go } = DOCTOR_LINES;
  const steps = [player(caught, bigFishOf('deep')), other(noStar), player(what), other(upper), star(offshore), player(go)];
  return { who: 'deep', steps, end: 'legend', area: 'deep' };
}

/** 大物を見せる会話の前にする、頼みごとの会話。話したことがあり、お題の魚がまだなら、くり返さない */
function asksBeforeShow(area: AreaId, save: SaveData): Talk[] {
  if (save.requestsDone.includes(area)) return [];
  return !save.met.includes(area) || has(save.caught, wantOf(area)) ? askTalks(area, save) : [];
}

/** 頼む人に話しかけたとき。みなと の頼む人（船長）は おき を開く大物も、しんかい の頼む人（博士）はダイオウイカも見る */
export function requesterTalks(area: AreaId, save: SaveData): Talk[] {
  const done = save.requestsDone.includes(area);
  if (area === 'port' && readyToShow(save) === 'offshore') {
    const asks = asksBeforeShow(area, save);
    return [...asks, captainTalk('offshore', asks.length > 0 ? PLAYER_LINES.showBigToo : PLAYER_LINES.showBig, ['ふねを さわってね'])];
  }
  if (area === 'deep' && doctorWaits(save)) return [...asksBeforeShow(area, save), doctorTalk()];
  if (!done) return askTalks(area, save);
  if (area === 'deep' && isLegendCaught(save.caught)) return [{ who: area, steps: [other(DOCTOR_LINES.found)], end: 'none', area }];
  if (area === 'pond' && save.legendSeen) return [{ who: area, steps: [other(ENDING_LINES.dream)], end: 'none', area }];
  const steps = has(save.caught, bigFishOf(area))
    ? [other(REQUESTER_LINES[area].after)]
    : [other(REQUESTER_LINES[area].hint), ...moreSteps(area, save)];
  return [{ who: area, steps, end: 'none', area }];
}

/** 橋を直した大工の言葉。bridge は、直した橋の先の場所。みなと が最後の橋 */
export function leaveTalk(bridge: AreaId): Talk {
  const lines = bridge === 'port' ? ['これで はしは', 'ぜんぶ なおったよ！'] : ['つぎの はしを', 'なおしに いくよ！'];
  return { who: 'carpenter', steps: [other(lines)], end: 'none', area: bridge };
}

/** 大工に話しかけたとき。bridge は、大工のいる橋の先の場所 */
export function carpenterTalks(bridge: AreaId, save: SaveData): Talk[] {
  const prev = prevArea(bridge);
  if (!prev) throw new Error(`場所 ${bridge} の前には橋が無い`);
  const talk = (steps: TalkStep[], end: Talk['end']): Talk[] => [{ who: 'carpenter', steps, end, area: bridge }];
  if (save.shown.includes(prev)) return [leaveTalk(bridge)];
  if (has(save.caught, bigFishOf(prev))) {
    return talk(showSteps(prev, PLAYER_LINES.showBig), 'open');
  }
  return talk([other(CARPENTER_LINES.hello), other(CARPENTER_LINES.ask(AREAS[prev].name)), SURE], 'none');
}

/** 船を押したとき。anyOpen は、いま選べる行き先があるか。話すことが無ければ空 */
export function boatTalks(save: SaveData, anyOpen: boolean): Talk[] {
  const area = readyToShow(save);
  if (area && !CARPENTER_SPOTS[area]) return [captainTalk(area, PLAYER_LINES.showBig)];
  if (anyOpen) return [];
  return [{ who: 'port', steps: [other(['まだ のれないよ', 'ここの おおものを', 'みせて くれたら のせるね'])], end: 'none', area: 'port' }];
}

/** 会話の次の段の番号。もう無ければ null（会話が終わる） */
export function nextStep(steps: readonly TalkStep[], index: number): number | null {
  return index + 1 < steps.length ? index + 1 : null;
}

const withArea = (list: AreaId[], area: AreaId) => (list.includes(area) ? list : [...list, area]);

/**
 * 会話が終わったときのセーブ。元は書き換えない。latest は保存済みの最新。
 * 会話の間に別のタブで魚の記録が消えていたら、見せたこと・頼みごとが済んだことにしない
 */
export function applyTalk(latest: SaveData, talk: Talk): SaveData {
  switch (talk.end) {
    case 'none':
      return latest;
    case 'intro':
      return { ...latest, introSeen: true };
    case 'met':
      return { ...latest, met: withArea(latest.met, talk.area) };
    case 'hint': {
      const requestsDone = has(latest.caught, wantOf(talk.area)) ? withArea(latest.requestsDone, talk.area) : latest.requestsDone;
      return { ...latest, met: withArea(latest.met, talk.area), requestsDone };
    }
    case 'open': {
      const prev = prevArea(talk.area);
      if (!prev || !has(latest.caught, bigFishOf(prev))) return latest;
      return { ...latest, shown: withArea(latest.shown, prev) };
    }
    case 'legend':
      return has(latest.caught, bigFishOf('deep')) ? { ...latest, shown: withArea(latest.shown, 'deep') } : latest;
  }
}
