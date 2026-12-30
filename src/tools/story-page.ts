// 会話を通して読むページ（1 つの HTML）を書く。使い方: npm run story:page -- --out <html>（docs/development.md「会話の文」）
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AreaId } from '../core/types';
import { AREA_ORDER, AREAS } from '../data/areas';
import { FISH, LEGEND } from '../data/fish';
import {
  CARPENTER_SPOTS, boatTalks, carpenterTalks, homeSteps, introTalk, leaveTalk, prevArea, releaseSteps, requesterTalks,
  type PersonName, type Talk, type TalkStep,
} from '../game/journey';
import { bigFishOf, bigThreshold, regularFishOf } from '../game/progress';
import { emptySave, type Look, type SaveData } from '../save/save';

export type StoryStep = { who: PersonName | 'player'; lines: string[]; note: string };
export type StoryScene = { title: string; steps: StoryStep[] };

const once = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, 1]));

function noteOf(step: TalkStep): string {
  if (step.star) return 'ほしの魚の影';
  return step.fish ? `${step.fish.name}の${step.shadow ? '影' : '絵'}` : '';
}

function stepsOf(talks: Talk[]): StoryStep[] {
  return talks.flatMap((t) => t.steps.map((s) => ({ who: s.speaker === 'player' ? 'player' : t.who, lines: s.lines, note: noteOf(s) })));
}

/** 遊ぶ順の場面。本番と同じ関数で会話を作るので、せりふを直すとそのまま変わる */
export function storyScenes(look: Look): StoryScene[] {
  const scenes: StoryScene[] = [{ title: '始まり', steps: stepsOf([introTalk(look)]) }];
  AREA_ORDER.forEach((area, i) => {
    const { name, requester } = AREAS[area];
    const big = bigFishOf(area);
    const base: SaveData = { ...emptySave(), look, introSeen: true, shown: AREA_ORDER.slice(0, i) };
    // 「あと N しゅるい」が出ないよう、普通の魚は足りている
    const enough = once(requester.wantFishId, ...regularFishOf(area).slice(0, bigThreshold(area)).map((f) => f.id));
    const met = { ...base, met: [area] };
    const done = { ...met, requestsDone: [area], caught: enough };
    const after = { ...done, shown: [...base.shown, area], caught: { ...enough, ...once(big.id) } };
    scenes.push(
      { title: `${name}: 頼まれる`, steps: stepsOf(requesterTalks(area, base)) },
      { title: `${name}: 釣って見せる`, steps: stepsOf(requesterTalks(area, { ...met, caught: enough })) },
      { title: `${name}: もう一度話す（大物の前）`, steps: stepsOf(requesterTalks(area, done)) },
    );
    const next: AreaId | undefined = AREA_ORDER[i + 1];
    if (next) {
      const showing = { ...done, caught: after.caught };
      const bridge = CARPENTER_SPOTS[next] !== undefined;
      if (bridge && prevArea(next) === 'pond') scenes.push({ title: '大工にはじめて会う', steps: stepsOf(carpenterTalks(next, base)) });
      scenes.push({
        title: `${name}: ${big.name}を${bridge ? '大工' : '船長'}に見せる`,
        steps: stepsOf(bridge ? [...carpenterTalks(next, showing), leaveTalk(next)] : boatTalks(showing, true)),
      });
    } else {
      scenes.push({ title: `${name}: ${big.name}を博士に見せる`, steps: stepsOf(requesterTalks(area, { ...done, caught: after.caught })) });
    }
    scenes.push({ title: `${name}: もう一度話す（大物のあと）`, steps: stepsOf(requesterTalks(area, after)) });
  });
  const caught = Object.fromEntries(FISH.map((f) => [f.id, 1]));
  const ended = { ...emptySave(), look, shown: AREA_ORDER, met: AREA_ORDER, requestsDone: AREA_ORDER, caught, legendSeen: true };
  scenes.push(
    { title: `結び: ${LEGEND.name}を海へ帰す`, steps: stepsOf([{ who: 'pond', steps: releaseSteps(), end: 'none', area: 'pond' }]) },
    { title: '結び: おじいさんに話す', steps: stepsOf([{ who: 'pond', steps: homeSteps(), end: 'none', area: 'pond' }]) },
    { title: '結びの後、おじいさんに話す', steps: stepsOf(requesterTalks('pond', ended)) },
    { title: '結びの後、博士に話す', steps: stepsOf(requesterTalks('deep', ended)) },
  );
  return scenes;
}

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const CSS = `
:root{--bg:#eaf4f8;--fg:#1f2f3a;--card:#fff;--sub:#546773;--me:#fff0bf;--line:#c4d9e3;color-scheme:light}
@media(prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#12222c;--fg:#e8f1f5;--card:#1d323e;--sub:#a5bac5;--me:#4b4020;--line:#34505e;color-scheme:dark}}
:root[data-theme=dark]{--bg:#12222c;--fg:#e8f1f5;--card:#1d323e;--sub:#a5bac5;--me:#4b4020;--line:#34505e;color-scheme:dark}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.6 system-ui,sans-serif}
main{max-width:640px;margin:auto;padding:24px 16px 64px}h1{font-size:24px;line-height:1.35}h2{font-size:18px;margin:0 0 4px}
section{border-top:1px solid var(--line);padding:24px 0}.n{color:var(--sub);font-size:14px;margin-top:2px}
.row{display:flex;gap:10px;margin:10px 0;align-items:flex-start}.me{flex-direction:row-reverse}
.b{background:var(--card);border-radius:10px;padding:10px 14px;font-weight:700}.me .b{background:var(--me)}.me .n{text-align:right}
.face{width:64px;height:64px;flex:none;background-size:auto 240%;background-repeat:no-repeat;background-position:top center}`;

/** image は、立ち絵の名前から data URI */
export function storyHtml(scenes: StoryScene[], image: (name: string) => string, look: Look = 'boy'): string {
  const face = (who: StoryStep['who']) => (who === 'player' ? `player_${look}` : who);
  const names = [...new Set(scenes.flatMap((s) => s.steps.map((step) => face(step.who))))];
  const faces = names.map((n) => `.f-${n}{background-image:url(${image(n)})}`).join('\n');
  const row = (s: StoryStep) => `<div class="row${s.who === 'player' ? ' me' : ''}"><div class="face f-${face(s.who)}"></div><div><div class="b">${
    s.lines.map(escape).join('<br>')}</div>${s.note ? `<div class="n">${escape(s.note)}</div>` : ''}</div></div>`;
  const body = scenes.map((s) => `<section><h2>${escape(s.title)}</h2>${s.steps.map(row).join('')}</section>`).join('\n');
  return `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>オオモノ釣りの旅 会話の通し読み</title><meta name="claude:search" content="子供向け釣りゲームの会話を、立ち絵付きの吹き出しで、遊ぶ順に通して読むページ。">
<style>${CSS}\n${faces}</style></head><body><main><h1>オオモノ釣りの旅 会話の通し読み</h1>
${body}</main></body></html>\n`;
}

/** 直接実行したときだけ書き出す（テストから読み込んだときは何もしない） */
if (process.argv[1]?.includes('vite-node') && !process.env.VITEST) {
  const at = process.argv.indexOf('--out');
  const out = at < 0 ? undefined : process.argv[at + 1];
  if (!out) throw new Error('書き出す先が無い: npm run story:page -- --out <html>');
  const image = (name: string) =>
    `data:image/png;base64,${readFileSync(join(import.meta.dirname, '..', '..', 'assets', 'illust', `${name}.png`)).toString('base64')}`;
  writeFileSync(out, storyHtml(storyScenes('boy'), image));
  console.log(out);
}
