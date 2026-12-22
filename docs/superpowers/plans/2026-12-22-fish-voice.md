# 魚の名前の声 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 魚 49 種類の名前をずんだもんの声で作り、釣れたときと図鑑で鳴らす。

**Architecture:** `voice-asset-forge/` を写し、`voice-sets/fish.json` から `public/voice/<ID>.wav` を作る。ゲームは音の出口（`AudioContext`）を効果音と共有し、`voice.ts` が必要な声だけ読んで Web Audio で鳴らす。

**Tech Stack:** Vite + TypeScript、Web Audio、Vitest。声は `voice-asset-forge/`（Python）と VOICEVOX Engine 0.26.1。

**Spec:** `docs/superpowers/specs/2026-12-22-fish-voice-design.md`（2026-12-22 に依頼者が承認）

## Global Constraints

- 先に voice-asset-forge の `docs/superpowers/plans/2026-12-22-voicegen.md` を終えておく
- ブランチは `feat/fish-voice`（作成済み。origin/develop の 17e1eda から）。push・PR・マージは依頼者が頼んだときだけ。PR の向き先は `develop`
- コミットの前に `git branch --show-current` が `feat/fish-voice`、`git config user.name` が `akabee0161` であることを確かめる。Conventional Commits と日本語。この計画のコミットは承認済み
- **依頼者に見せて止まるのは Task 1 の終わり（49 種類の試聴ページ）。** 直しがあれば、直した声だけのページを見せてまた止まる。OK が出るまで声の WAV をコミットせず、Task 2 に進まない
- 話者は 3（ずんだもん・ノーマル）。直しは矢印（Engine の既定からの差。1 つ = 半音 4）
- 声が出るのは、釣れたときと、図鑑で名前を押したときだけ。会話では鳴らさない
- 効果音の中身・魚の表・釣りの規則・保存の形は変えない
- 声が無い・読めない・音が使えないときも、例外を出さず遊びを続ける
- 画面の文字に漢字を使わない。クレジットは「VOICEVOX:ずんだもん」
- 別のセッションが動かしている Engine は止めない。自分が起動したものだけを止める
- 道具を直したら `voice-asset-forge/UPSTREAM.md` の「forge に戻す候補」に 1 行足す
- `docs/fish-references.md` は git に入れない。`.superpowers/sdd/` は消さない。秘密の値は読まない・出さない

## Review Focus

1. **釣れた瞬間は画面に触れていない**: それでも声が鳴る（Task 2。ブラウザで自動再生を止めた設定で確かめ、iPhone は依頼者が確かめる）
2. **声の読み込みが遅く、鳴る前に画面を進めた**: 歩く画面で急に鳴らない（Task 2 のテスト）
3. **図鑑で続けて押す**: 声が重ならず、最後に押したものが最初から鳴る（Task 2 のテスト）
4. **電話などで音が止められた後**: 次に触れたときに、効果音も声も戻る（Task 2 のテスト）
5. **魚の表の名前を後で変えた**: 声の作り忘れをテストが見つける（Task 1 のテスト）

---

### Task 1: 49 種類の声を作り、聞いてもらう

**Files:**
- Modify: `HANDOVER.md`（`段階: 実装（3 タスク中 0）`。以後、各 Task の終わりに増やす）、`.gitignore`（`voice-asset-forge/.venv/`・`voice-asset-forge/local/`・`*.egg-info/`）、`vite.config.ts`（`test.exclude` に `voice-asset-forge/**`）
- Create: `voice-asset-forge/`（写し。`docs/` と `HANDOVER.md` は入れない）、`voice-asset-forge/UPSTREAM.md`（形は `illust-asset-forge/UPSTREAM.md`）、`voice-sets/fish.json`、`voice-sets/fish.manifest.json`、`public/voice/<ID>.wav`（49 個）
- Test: `src/audio/voice-files.test.ts`

- [ ] **Step 1: 写す** — `/home/ubuntu/workspace/voice-asset-forge` の `feat/voicegen` の先端のコミットから `git archive` で写す（作業ツリーからではなく、コミットから）。`UPSTREAM.md` にコミットと日付を書く。写した先に `.venv` を作り、写したテストが通ることを確かめる
- [ ] **Step 2: 道具の写しをコミットする** — `chore: 声を作る道具 voice-asset-forge を写す`
- [ ] **Step 3: 失敗するテストを書く** — `src/audio/voice-files.test.ts`。読み方は `src/render/fish-art.test.ts` に合わせる
  - `voice-sets/fish.json` の `id` と `text` の組が、`FISH` の ID と名前の組と同じ（過不足なし）
  - 49 種類の全部に `public/voice/<ID>.wav` があり、余分な WAV が無い
  - 記録の `files[<ID>].sha256` が WAV の中身と同じで、`spec.text` が魚の名前と同じ
  - 1 つの声の長さ（記録の `seconds`）が 0.3〜2.5 秒

  Run: `npx vitest run src/audio/voice-files.test.ts`　Expected: FAIL（ファイルが無い）
- [ ] **Step 4: セットを書く** — `speaker: 3`、`out: "../public/voice"`、49 項目を魚の表の順に。割れて読まれる 3 つには `accent` を付ける: アブラハヤ 3・タカハヤ 2・ナヌカザメ 3
- [ ] **Step 5: 声を作る** — `voice-asset-forge/` で `.venv/bin/python -m voicegen build ../voice-sets/fish.json`。読みの検査で止まらないこと（2026-12-22 に 49 種類とも読み間違い 0 を確かめてある）。記録に `split: true` が残っていないこと
  Run: `npx vitest run src/audio/voice-files.test.ts`　Expected: PASS
- [ ] **Step 6: 試聴ページを見せて止まる** — `review` で作った HTML を Artifact で公開し、リンクを渡す。あわせて伝えること: 直しの書き方（欄の矢印を直し、下のまとめを写して返す。直す所が無ければ「OK」だけでよい）、つなげた 3 つはどれか。**ここで止まり、返事を待つ**
- [ ] **Step 7: 直す** — 返ってきた矢印を `pitch` に書いて `build` し直し、`review --only` で直した魚だけのページを見せて止まる。OK が出るまで繰り返す
- [ ] **Step 8: Commit** — OK の後に `feat: 魚の名前の声 49 種類を作る`

---

### Task 2: ゲームで鳴らす

**Files:**
- Create: `src/audio/context.ts`
- Modify: `src/audio/sfx.ts`・`src/audio/voice.ts`・`src/main.ts:64`・`src/scenes/reel.ts`・`src/scenes/caught.ts`・`src/scenes/zukan.ts`・`src/scenes/title.ts`
- Test: `src/audio/context.test.ts`・`src/audio/voice.test.ts`・`src/audio/sfx.test.ts`

**Interfaces:**

```ts
// context.ts（効果音と声で共有する音の出口）
/** 触れたときに呼ぶ。無ければ作り、running でなければ（suspended・iOS の interrupted）動かし直す。例外は出さない */
export function unlockAudio(): void;
/** 作ってあれば返す（動いているとは限らない） */
export function audioContext(): AudioContext | null;

// sfx.ts
export function playSfx(name: SfxName): void;      // 今のまま
/** 効果音の長さ（秒）。SOUNDS の長さの合計 */
export function sfxSeconds(name: SfxName): number;

// voice.ts
export type VoicePlayer = {
  preload(fishId: string): void;
  /** delay 秒後に鳴らす。前の声は止める */
  play(fishId: string, delay?: number): void;
  /** まだ鳴り始めていない声だけを取り消す */
  cancelPending(): void;
};
export function createVoicePlayer(deps: { context: () => AudioContext | null; fetchFn: typeof fetch; baseUrl: string }): VoicePlayer;
export const preloadVoice: VoicePlayer['preload'];
export const playVoice: VoicePlayer['play'];
export const cancelPendingVoice: VoicePlayer['cancelPending'];
```

- [ ] **Step 1: 失敗するテストを書く** — 偽の `AudioContext`（`state`・`currentTime`・`resume`・`decodeAudioData`・`createBufferSource`）と偽の `fetch` を渡す。作り方は `../draw-and-move/src/common/audio.test.ts` を参考にする
  - `sfxSeconds('caught')` は 0.6（`toBeCloseTo`）
  - `unlockAudio`: `suspended` でも `interrupted` でも `resume` を呼ぶ。`running` なら呼ばない。`resume` が失敗しても例外が外に出ない。`AudioContext` が無いブラウザでも例外が出ない
  - `play(id, 0.6)`: 読み込み済みなら `start(頼んだ時刻 + 0.6)`。読み込みに 0.2 秒かかっても同じ時刻。1.0 秒かかったら、読めた時点ですぐ
  - 続けて `play` → 前の source は `stop`。前の読み込みが後から終わっても鳴らない
  - 鳴り始める前の `cancelPending` → 鳴らない（読み込み中でも、`start` を予約した後でも）。鳴り始めた後の `cancelPending` → 止めない
  - `preload` の後の `play` は `fetch` を 1 回しか呼ばない。404・通信の失敗は例外を出さず、次の `play` でやり直す
  - 出口が無い（まだ触れていない）→ 何もしない。`running` でない → `resume` を待ってから鳴らし、待つ間に取り消されたら鳴らさない

  Run: `npx vitest run src/audio`　Expected: FAIL
- [ ] **Step 2: 実装する** — `context.ts` に `sfx.ts` の `unlockAudio` を移す。声の通信は 10 秒で打ち切る（`AbortSignal.timeout` が無いブラウザのために `AbortController` と `setTimeout`）。時刻は `context.currentTime` で数える
- [ ] **Step 3: 画面をつなぐ**
  - `main.ts`: `unlockAudio` を `pointerdown` に加えて `pointerup` でも呼ぶ。iPhone は指で触れた瞬間の処理では音を許さず、離したときの処理で許すことがあるため（理由をコメントに書く）
  - `reel.ts`: 画面を作るときに `preloadVoice(fish.id)`
  - `caught.ts`: `playVoice(fish.id, sfxSeconds('caught'))`。次へ進むとき、`ctx.go` の前に `cancelPendingVoice()`
  - `zukan.ts`: 詳しい画面を開くときに `preloadVoice`。名前を押したら `playVoice(detail.id)`
  - `title.ts`: 下の端（`LOGICAL_H - 16`）に 11px で「VOICEVOX:ずんだもん」。確かめの枠を出している間は、ほかの文字と同じく出さない
- [ ] **Step 4: 通ることを確かめる** — Run: `npm test`　Expected: 失敗 0。Run: `npm run build`　Expected: 成功し、`out/` に WAV が 49 個入る（記録は入らない）
- [ ] **Step 5: ブラウザで確かめる** — やり方は `docs/superpowers/plans/2026-12-22-talk-portraits.md` の Task 2 Step 8。`AudioBufferSourceNode.prototype.start` を記録する形に差し替えて、鳴った時刻を見る
  - 起動の引数に `--autoplay-policy=user-gesture-required` を付け、はじめる → 釣る → 釣れた で、効果音の始まりから 0.6 秒後（±0.1 秒）に声が 1 回だけ始まる
  - 図鑑で名前を押すと鳴る。3 回続けて押すと、前の声が止まる
  - WAV を 1 つ 404 にしても、釣れた画面から先へ進める。コンソールに捕まえていない例外が出ない
  - タイトルを撮り、クレジットが読めて、ボタンに重ならない
- [ ] **Step 6: Commit** — `feat: 魚の名前の声を釣れたときと図鑑で鳴らす`

---

### Task 3: 文書とレビュー

**Files:**
- Modify: `README.md`・`CLAUDE.md`・`HANDOVER.md`

- [ ] **Step 1: 正典を直す**
  - README「今の状態」: 「名前の声は無い」を今の状態に直す
  - README「魚の名前の声」（「会話の立ち絵」の次）: いつ鳴るか・セットの場所・作り方の命令・直し方（矢印）・魚を足したときの手順・クレジットと規約の場所・iPhone を消音にすると鳴らないこと
  - README「構成」: `src/audio/`・`voice-asset-forge/`・`voice-sets/`・`public/voice/`
  - CLAUDE.md: 声の節を足す。声は依頼者の耳で決める（試聴ページで承認を受けてから入れる）／魚の名前を変えたら声も作り直す（`voice-files.test.ts` が見る）／音は `context.ts` の出口を使い、`new Audio()` を使わない（iPhone で止められることがあるため）
  - HANDOVER.md: 進捗を `段階: 実装（3 タスク中 3）` に。`次にやること:` は「develop への PR を作る」「プレビューを iPhone で開き、釣れたときに声が鳴るか確かめる」「develop のプレビューで、頼む人の絵・会話の立ち絵・6 か所の釣る画面を実機のスマホで確かめる」。メモの「iOS の声は声の工程」を、直したことと実機の確認待ちに直す
- [ ] **Step 2: Commit** — `docs: 魚の名前の声を正典に書く`
- [ ] **Step 3: ブランチ全体のレビュー** — 新しいレビュー担当を 1 回走らせ（写した `voice-asset-forge/` は対象の外）、指摘は Minor も直してコミットする。直した後に `npm test` と `npm run build` を流し直す
- [ ] **Step 4: 報告して止まる** — できたこと・確かめたこと・iPhone は未確認であること・決めた点と迷った点を短く伝える。両方のリポジトリの PR は、依頼者に頼まれてから作る
