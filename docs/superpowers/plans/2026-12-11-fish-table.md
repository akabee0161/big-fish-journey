# 魚の表（工程 3）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 仮の魚 26 種類を、関東〜中部の本州で実際に釣れる魚の表（出どころ付き）に差し替える。

**Architecture:** 仕組みのコードは変えない。調べる（Task 1・2、依頼者が 2 回決める）→ データ化（Task 3）の順。表は `docs/fish-table.md` に出どころ付きで残し、`src/data/fish.json` と `src/data/areas.ts` に写す。

**Tech Stack:** TypeScript / Vitest（既存）。調べものは WebSearch と、Web ページを読むときの `web-content-extraction` skill。

**Spec:** `docs/superpowers/specs/2026-12-11-fish-table-design.md`（親: `2026-12-09-big-fish-journey-design.md` の 5 章）

## Global Constraints

- 地図が写す地方は**本州の中ほど（関東〜中部）**。この地方で実際に釣れる魚だけを入れる。現実に合わない魚・出どころの無い魚は 1 匹も入れない
- 珍しい魚（絶滅危惧種）は環境省レッドリストで確かめる。この地方にいる種から、全体で 1〜2 種類
- 1 か所に普通の魚 5〜6 種類＋大物 1 匹、全体で 40 種類ほど。同じ魚を複数の場所に出さない
- 魚の名前はカタカナ（長音符を含む）。画面の文字は漢字を使わない（ID はローマ字）
- 外来の魚は印を付けて見せ、入れるかは依頼者が決める
- 魚の `reelSpeed` は 0.8 以上（`fish.test.ts` で固定済み）。暴れ方の値は `Fight`（`src/core/types.ts`）の範囲に収める
- 頼む魚（`AREAS[...].requester.wantFishId`）は、頼む人がいる場所とは**別の場所**の魚
- 外へ出る操作（push・PR・マージ）は依頼されたものだけ。コミットの author は akabee0161
- 魚のドット絵・声・季節・cm の大きさ・他地域は範囲外

## Review Focus

1. 魚の重みが、その場所の地図に無い位置の種類にだけ付いている → 一度も釣れない魚になる（テストで防ぐ）
2. 場所の地図にある位置の種類のうち、重みの合計が 0 のものがある → `pickFish` が一様の抽選に落ち、「場所と投げる位置で釣れる魚が変わる」が崩れる（テストで防ぐ）
3. 普通の魚が 5〜6 種類になるので、大物のしきい値は 3（5 種類も 6 種類も切り上げで 3）。仮の表の「3 種類→2」を決め打ちしたテストが残ると落ちる
4. 頼む魚が大物・珍しい魚だと、子どもが頼まれごとを終えられない（普通の魚に限る）
5. 名前が長いと、釣った画面・図鑑の枠からはみ出る（長さをテストで制限し、目でも確かめる）。なお古いセーブの消えた魚 ID は `src/save/save.ts` が読み込み時に捨てるので、追加の対応は要らない

---

### Task 1: 珍しい魚の候補を調べて、依頼者に決めてもらう

**Files:**
- Create: `docs/fish-table.md`（見出し「珍しい魚の候補」から書き始める）

**Interfaces:**
- Produces: 候補ごとの 名前（カタカナ）・学名または和名の確認・レッドリストのカテゴリ（環境省）・関東〜中部のどの水辺にいるか・どの場所（`pond`/`brook`/`stream`/`beach`/`tideflat`/`rocky`）に当てるか・出どころ（URL と、見た日）

- [ ] **Step 1:** 環境省レッドリスト（汽水・淡水魚類と、海の魚類の該当部分）から、関東〜中部に分布し、釣り（竿と糸）で現実に釣れうる種を 5〜8 種類拾う。メダカ類のように「身近だがレッドリスト入り」の種も候補に含める。ページは `web-content-extraction` skill で本文を取ってから読む
- [ ] **Step 2:** 各候補を Interfaces の列で `docs/fish-table.md` に表にする。分布が関東〜中部から外れる種（イトウ・ムツゴロウなど）は入れない。確かめきれない項目は「未確認」と書き、推測で埋めない
- [ ] **Step 3:** 候補の中から、全体で 1〜2 種類にするための私の推薦と理由を 3 行で添える
- [ ] **Step 4:** コミットする（`docs: 珍しい魚の候補を調べる`）。**ここで止まる。** 依頼者に表を見せ、どれを珍しい魚にするか決めてもらう。決まるまで Task 2 へ進まない

### Task 2: 全体の表案を作って、依頼者に決めてもらう

**Files:**
- Modify: `docs/fish-table.md`（見出し「表案」を足す）

**Interfaces:**
- Consumes: Task 1 で依頼者が決めた珍しい魚（と、その場所）
- Produces: 場所ごと（6 か所）の表。1 匹の行に: ID（ローマ字）・名前・普通/大物/珍しい・外来の印・位置の種類ごとの重み・暴れ方（`strength`・`interval`・`duration`・`reelSpeed`）・仮の色・出どころ。表の下に、各場所の頼む魚の案（別の場所の普通の魚）

- [ ] **Step 1:** 場所ごとに、その場所の水辺（池・小川・渓流・砂浜・干潟・磯）で実際に釣れる魚を調べる。普通の魚は 5〜6 種類、大物は 1 匹（その場所でいちばん大きく、子どもが知っている魚を優先）。珍しい魚は Task 1 で決まったものを該当の場所に入れる（普通の魚の数には数えない）
- [ ] **Step 2:** 重みの付け方: 各場所の地図にある位置の種類は `pond`＝shore/weed/deep、`brook`＝shore/current/weed、`stream`＝current/rock/deep、`beach`＝shore/current/deep、`tideflat`＝shore/weed/current、`rocky`＝rock/weed/deep（`src/data/world.json` から数えた）。この範囲の種類にだけ、魚の習性（底にいる・流れにいる・草や岩のそば）に合わせて重みを付ける。どの位置の種類も、重みの合計が 0 にならないようにする。大物の重みは `{}`
- [ ] **Step 3:** 暴れ方の値を、魚の大きさと習性から案にする（小さい魚は `strength` 0.2 前後、大物は 0.8 前後。仮の表の値を目安にしてよい）。`reelSpeed` は 0.8 以上
- [ ] **Step 4:** 頼む魚の案を、場所ごとに 1 つ付ける。別の場所の普通の魚にし、開く順（pond→brook→stream→beach→tideflat→rocky）で行きやすい魚かどうかを一言添える
- [ ] **Step 5:** 表を読み返し、(a) 同じ魚が 2 回出ていない (b) すべての行に出どころがある (c) 外来の魚に印がある (d) 関東〜中部に分布しない魚が無い、を確かめる。直したらコミットする（`docs: 魚の表案を作る`）。**ここで止まる。** 依頼者に表案を見せ、直しと外来の可否を聞いて決めてもらう。決まるまで Task 3 へ進まない

### Task 3: 決まった表をデータにする

**Files:**
- Modify: `src/data/fish.json`、`src/data/areas.ts`（各場所の `wantFishId` のみ）、`src/data/fish.test.ts`、`src/game/pick.test.ts`、`src/game/progress.test.ts`、`README.md`（魚の表の説明の行）、`HANDOVER.md`（`## 進捗` と「メモ」）
- Check: 件数に依存したテスト（`src/scenes/zukan-layout.test.ts` など）。全体のテストを流して、落ちたものを確認する

**Interfaces:**
- Consumes: Task 2 で依頼者が決めた表（`docs/fish-table.md`）
- Produces: `FISH`（`Fish[]`）が新しい表になる。型・`validateFish`・`fishById` は変えない

- [ ] **Step 1: 失敗するテストを先に書く** — `src/data/fish.test.ts` の「仮の魚」の describe を、新しい規則に書き換える。テスト名と主張:
  - `魚は 36〜44 種類で、ID と名前は重ならない`
  - `場所ごとに大物はちょうど 1 匹、普通の魚は 5〜6 種類`
  - `珍しい魚は全体で 1〜2 種類`
  - `大物でない魚の重みの位置の種類は、その場所の地図にあるものだけ` — 場所ごとの位置の種類の集合は、`src/data/world.json` の `terrain` と `areas`（`src/world/map.ts` の既存の読み込みを使う）から数える
  - `地図にある位置の種類は、どれも重みの合計が 0 より大きい`（普通の魚だけで数える）
  - `大物でない魚は、どれか 1 つの位置の重みが 0 より大きい`（既存のテストは残す）
  - `名前はカタカナと長音符だけで、7 文字以内`
  - `頼む魚は、頼む場所とは別の場所の普通の魚`
  - 既存の「暴れ方の値が範囲に収まっている」「reelSpeed は 0.8 以上」「fishById」「頼む人が頼む魚は存在する」は残す
- [ ] **Step 2:** `npx vitest run src/data/fish.test.ts` が、今の仮の表で落ちること（件数・頼む魚の場所など）を確かめる
- [ ] **Step 3:** `src/data/fish.json` を表のとおりに書き直し、`src/data/areas.ts` の 6 つの `wantFishId` を直す。`bigSpot`・`requester` の座標は変えない。色は `#rrggbb`
- [ ] **Step 4:** `src/game/pick.test.ts` の `'namazu'`・`'funa'` の決め打ち（pond の重み 3:1 の抽選、shore で選ばれない魚）を、新しい pond の表から、`deep` に重みを持つ 2 種類（重み比が 3:1 になる組、無ければ新しい比に合わせて ±5% の判定を直す）と、`shore` に重みを持たない魚に書き換える。`src/game/progress.test.ts` の「普通の魚 3 種類…しきい値は 2」を、新しい pond の普通の魚の数（5 または 6）とそのしきい値 3 に直し、1 種類・2 種類では出ず 3 種類で出ることを確かめるテストにする。ほかに落ちたテストも、決め打ちをデータから導く形に直す
- [ ] **Step 5:** `npm test` と `npm run build` が通ること。通らなければ原因を直す（仕組みのコードは変えない。変えたくなったら止めて報告する）
- [ ] **Step 6: 目で確かめる** — `npm run dev` を起動し、ヘッドレスブラウザで、(a) 図鑑に全部の魚が並び、横スワイプ・枠の押しが効くこと (b) 最も長い名前の魚を釣った画面（セーブに入れて表示）で名前が枠に収まること、を画面に撮って見る。はみ出すなら名前を直すのではなく、止めて依頼者に聞く（名前は依頼者が決めた表の一部）
- [ ] **Step 7:** `README.md` の「魚は 26 種類の仮の表…」の説明を、新しい表（件数・関東〜中部・出どころは `docs/fish-table.md`）に直す。`HANDOVER.md` の「メモ」の「仮の魚 26 種類」の行も直す
- [ ] **Step 8:** 変更を確認して、feat/fish-table にコミットする（`feat: 魚の表を関東〜中部の実在の魚に差し替える`）。push と PR は、依頼者が指示したときだけ行う
- [ ] **Step 9:** 進捗の欄（`HANDOVER.md` の `## 進捗`）は、工程 3 を `（完了）`、工程 4 を `← 今ここ`、`段階: 設計の相談` に直し、`作業:` と工程の行は変えない。この欄だけの直しは、**PR を作らず main へ直接コミットして push する**（グローバルの決まり。Task 3 の他の変更は feat/fish-table に残す）。依頼者の確認を取ってから行う
