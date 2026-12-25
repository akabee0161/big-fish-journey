# 公開前の直し Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 橋を直した大工が次の橋まで歩いていくのが見え、公開前の小さな課題が片付いている。

**Architecture:** 大工の位置と道は、純粋な状態 `Mender`（`src/game/mender.ts`）が持ち、`walk.ts` は毎コマ進めて描くだけにする。歩く絵は今の `carpenter` のシートに 4 行足す。押した場所の解釈は `src/scenes/walk-tap.ts` の純粋な関数に出す。

**Tech Stack:** TypeScript・Vite・Vitest・Canvas 2D、pixel-asset-forge（Python）

**Spec:** `docs/superpowers/specs/2026-12-25-before-release-design.md`

## Global Constraints

- 作業場所は `/home/ubuntu/workspace/bfj-release`（`feat/before-release`）。ほかの worktree と `big-fish-journey` 本体は編集しない。`node_modules` は `bfj-field` へのリンクで、git に入れない
- 画面の文字は、ひらがな・カタカナだけ（数字は可）。せりふは設計書の文のまま
- セーブの欄を足さない。釣りの数字・地図・魚・立ち絵を変えない。Modal を使わない
- 大工の歩く速さは主人公と同じ 4 マス／秒（同じ定数を使う）
- テストは `npx vitest run --shard=1/3`〜`3/3` を同時に、続けて `npm run build`。forge は `pixel-asset-forge/` で `/home/ubuntu/workspace/illust-asset-forge/.venv/bin/python3.14 -m unittest discover -s tests -p "test_[a-f]*.py"`（ほかに `[g-o]`・`[p-z]`）。全体を流すときは `flock /home/ubuntu/.cache/bfj-heavy.lock` を付ける
- 道具やテストで落ちたら、条件をゆるめず絵・コードを直す
- `pixel-asset-forge/` を直したら `UPSTREAM.md` の「forge に戻す候補」に 1 行足す

## Review Focus

- 大工が歩く途中で釣りや図鑑へ移り、戻ったとき：次の橋にいて、話せる（Task 3）
- 大工が主人公の画面の中へ急に現れない：画面の外から着くのは、次の橋のマスも画面の外のときだけ（Task 1）
- 橋を直す会話の間に、別のタブで記録が消えた：大工は歩き出さず、止まりもしない（Task 3）
- 頼む人・大工が道の上にいて、すぐ横を歩きたい：横のマスのまん中を押すと歩く（Task 4）
- 「×」を出している間に歩く・投げる・話す：操作を止めない（Task 4）

---

### Task 1: 大工の動きとせりふの規則

**Files:**
- Create: `src/game/mender.ts`、`src/game/mender.test.ts`
- Modify: `src/game/journey.ts`、`src/game/journey.test.ts`

**Interfaces:**
- Consumes: `CARPENTER_SPOTS`・`carpenterBridge`（`journey.ts`）、`findPath`（`world/path.ts`）
- Produces:
  - `type Mender = { bridge: AreaId; pos: Vec2; path: Vec2[]; dir: 'down' | 'up' | 'left' | 'right' }`（`bridge` は今いる、または向かっている橋。`path` が空なら着いている）
  - `menderBridge(shown: readonly AreaId[]): AreaId` = `carpenterBridge(shown) ?? 'port'`
  - `startMender(shown): Mender`（橋のマスに立つ。`dir` は `'down'`）
  - `sendMender(m: Mender, map: WorldMap, shown): Mender`（`menderBridge(shown)` が `m.bridge` と同じならそのまま返す。違えば道を付ける。道が無ければ着いた状態）
  - `stepMender(m: Mender, dist: number, onScreen: (cell: Vec2) => boolean): Mender`（`dist` マス進める。進めた後、`pos` も `CARPENTER_SPOTS[bridge]` も `onScreen` が false なら着いた状態。着いたら `dir: 'down'`）
  - `leaveTalk(bridge: AreaId): Talk`（`who: 'carpenter'`、`end: 'none'`、`area: bridge`）
  - 元の値は書き換えない

- [ ] **Step 1: 落ちるテストを書く**（地図は本物の `world.json`）
  - `menderBridge`：`[]` → `brook`、6 つの橋が全部開いた記録 → `port`、全部の場所を見せた記録 → `port`
  - `sendMender`：かわ〜いそ の 5 つの橋で、直した直後に次の橋へ向かい、`path` の最後が次の橋のマスで、長さが 50・102・14・15・31。`port` では変わらない
  - `sendMender`：歩いている途中（`pos` が小数）で呼び直しても、同じ橋なら同じ状態。向かう橋が変わったら、いちばん近い歩けるマスから道を付け直す（通れないマスを横切らない）
  - `stepMender`：全部 `onScreen` が true なら、道の長さを歩き切るまで着かない。1 回の `dist` が 1 マスより長くても、曲がり角で道を外れない
  - `stepMender`：自分は外・次の橋は画面の中なら、着かずに歩き続ける。両方とも外なら着く
  - `dir`：北へ歩けば `up`、東へ歩けば `right`、着いたら `down`
  - `leaveTalk('brook')` は `['つぎの はしを', 'なおしに いくよ！']`、`leaveTalk('port')` は `['これで はしは', 'ぜんぶ なおったよ！']`
  - `carpenterTalks(橋, 直した後の記録)`：今の「〇〇へ いけるよ／きを つけてね！」を `[leaveTalk(橋)]` に替える。今のテストも直し、せりふの長さのテストに `leaveTalk` の 6 橋分を足す
- [ ] **Step 2:** `npx vitest run src/game/mender.test.ts src/game/journey.test.ts` → FAIL（関数が無い）
- [ ] **Step 3:** 実装する。`leaveTalk` は `journey.ts` に置く
- [ ] **Step 4:** 同じコマンド → PASS
- [ ] **Step 5:** `feat: 直した大工が次の橋へ歩く規則と、そのせりふを足す` でコミット

### Task 2: 大工の歩く絵

**Files:**
- Modify: `pixel-asset-forge/tools/sheet.py`、`tests/test_sheet.py`、`types/unit/SPEC.md`、`UPSTREAM.md`、`sheets/carpenter.txt`、`compose/carpenter.json`、`checks/carpenter.json`、`assets/people/carpenter.png`（書き出し）
- Create: `pixel-asset-forge/assets/part/*/carpenter/` と `assets/unit/carpenter/` の新しいコマ
- Modify: `src/render/person-frame.ts`・`person-frame.test.ts`、`src/render/placeholder.ts`（`drawPerson`）、`src/render/people-sprites.ts`（冒頭の説明）

**Interfaces:**
- Produces:
  - `type PersonAct = { kind: 'stand' } | { kind: 'hammer' } | { kind: 'walk'; dir: 'down' | 'up' | 'left' | 'right' }`
  - `personFrame(timeMs: number, act?: PersonAct): { row: number; col: number }`（省けば `stand`）
  - `drawPerson(ctx, name, x, y, timeMs, act?: PersonAct)`
  - シート `carpenter.png` は 128×160。0 行目は今の 4 コマ、1〜4 行目が歩き（下・上・左・右）

- [ ] **Step 1: `sheet.py` のテストを書く** — `# frames: idle=4 walk=4`（`attack` 無し）は 5 行（正面の 1 行 + 歩き 4 行）を受け付ける。4 行・6 行は落ちる。歩きの列が欠けると、状態と向きを書いて落ちる。`idle` だけ・3 状態の今の形は変わらない
- [ ] **Step 2:** `python3.14 -m unittest tests.test_sheet` → FAIL → `sheet.py` を直す → PASS
- [ ] **Step 3: 絵を描く** — 部品を単品で完全に描いてから組む。芯は `down_walk_a`・`down_walk_b`、`up`・`left`・`right` の `base`・`walk_a`・`walk_b`（歩きは脚と、その上を閉じる輪郭だけを動かす。`player_boy` の芯の脚の動きが手本）。髪・ヒゲ・ヘルメット・道具袋・木づち・手は、向きごとに `base` を 1 つ描く。上向きはヒゲと顔が見えず、左右は木づちが手前の手にあるか奥の手にあるかを `SPEC.md` の持ち手の決まりで決める。`checks/carpenter.json` から `front_only` を外し、`orders`・`eyes` に向きを足す。道具が `up`・`left`・`right` の `idle2` を求めて落ちたら、`base` と同じ画素で足す
- [ ] **Step 4:** `tools/unit_rules.py checks/carpenter.json` と `validate.py`・`check_colors.py` が通る。組んだ絵を 8 倍にして自分の目で見る：4 向きで同じ人に見える、足もとが揺れない、木づちが切れていない、背丈がそろう
- [ ] **Step 5:** `tools/export.py ../person-sprites.json ../assets/people` で書き出す。1 行目が今の PNG と画素で同じことと、ほかの人の PNG が変わらないことを確かめる
- [ ] **Step 6: `personFrame` のテストを書いて実装する** — `stand` は 500ms ごとに (0,0)・(0,1)、`hammer` は 220ms ごとに (0,2)・(0,3)、`walk` は 150ms（`WALK_FRAME_MS`）ごとに 0〜3 列で、行は 下 1・上 2・左 3・右 4。呼ぶ側（`walk.ts`）は、今の動きのまま新しい引数にする
- [ ] **Step 7:** `npx vitest run src/render` と forge のテスト 3 つ → PASS。`feat: 大工の歩く絵を足す` でコミット

### Task 3: 歩く画面につなぐ

**Files:**
- Modify: `src/scenes/walk.ts`・`walk.test.ts`、`src/scenes/journey-view.ts`・`journey-view.test.ts`

**Interfaces:**
- Consumes: Task 1 の 5 つの関数、Task 2 の `drawPerson`
- Produces: `spriteOnScreen(cell: Vec2, cam: Vec2): boolean`（`journey-view.ts`。人の絵 32×32 が画面に 1 画素でも映るか）。`workingBridge` と `LEAVE_RANGE` は消す

- [ ] **Step 1: 落ちるテストを書く**（`walk.test.ts` の `play` を使う）
  - 大工に見せて橋が直ると、続けて「つぎの はしを」の会話が出る。閉じると主人公は自由に動け、図鑑も開ける
  - 会話を閉じてから、すなはま の橋で主人公が止まったまま 5 秒待つと、大工は ひがた の橋のマスにいる（そこを押すと話が始まる）。直後にはまだいない
  - かわ の橋で、主人公が止まったまま待っても、けいりゅう の橋に着く。図鑑へ移って開き直しても着いている
  - みなと の橋では「これで はしは」の会話が出て、大工はその場に残る。開き直しても残る
  - 直した帯「かわへ いけるよ！」は、会話を閉じた後にも見える
  - 会話の間に別のタブで「はじめから」にされたら、大工は かわ の橋のまま
  - `spriteOnScreen`：画面のまん中は true、端に 1 画素かかれば true、完全に外なら false（4 辺とも）
  - 今の「直した後の橋の前では、大工の隣のマスを押すと歩き…」のテストは、みなと の橋に替える。`workingBridge` のテストは消す（Task 1 のテストが代わり）
- [ ] **Step 2:** `npx vitest run src/scenes/walk.test.ts src/scenes/journey-view.test.ts` → FAIL
- [ ] **Step 3: 実装する** — `bridge` を `mender` に替える。橋を直し終えたら（`mendAt(...).done`）`leaveTalk` を会話の続きに入れる。会話・行き先の画面・映す動き・直す動き・船の移動が無い間だけ、`sendMender` → `stepMender` を毎コマ呼ぶ（ウキを待つ間も）。`showSpot` には、着いているときだけ橋を渡す。描く順は `mender.pos`、絵は歩いていれば `walk`。帯の残り時間は、会話の間は減らさない
- [ ] **Step 4:** 同じコマンドと `npx vitest run src/game src/render` → PASS
- [ ] **Step 5:** `feat: 橋を直した大工が、次の橋へ歩いていく` でコミット

### Task 4: 細かい直し

**Files:**
- Create: `src/scenes/walk-tap.ts`・`walk-tap.test.ts`
- Modify: `src/scenes/walk.ts`・`walk.test.ts`、`src/scenes/zukan.ts`、`src/scenes/zukan-layout.ts`・`zukan-layout.test.ts`、`src/main.ts`
- Create: `src/data/areas.test.ts`

**Interfaces:**
- Produces:
  - `hitsPerson(tap: Vec2, cell: Vec2, marked: boolean): boolean`（`tap` は地図の画素、`cell` は人のマス。足もとは、マスの下端の中央。左右 14px・下 8px・上 34px、`marked` なら上 50px）
  - `type TapTarget = { kind: 'board'; stop: SailStop; ship: Vec2 } | { kind: 'carpenter' } | { kind: 'talk'; area: AreaId } | { kind: 'water'; cell: Vec2 } | { kind: 'ground'; cell: Vec2 } | null`
  - `tapTarget(map: WorldMap, tap: Vec2, people: { carpenter: Vec2 | null; open: readonly AreaId[]; marked: Vec2 | null }): TapTarget`（順は、船 → 大工 → 頼む人 → 水 → 地面。`carpenter` は着いているときだけ渡す。`marked` は「!」のあるマス）
  - `cellAt(sections: ZukanSection[], x: number, y: number, scroll: number): Fish | null`（`zukan-layout.ts`。`y` は画面の座標）

- [ ] **Step 1: 落ちるテストを書く**
  - `hitsPerson`：絵の頭・胴・足は true。左右のとなりのマスのまん中、1 つ下のマスのまん中は false。`marked` のときだけ「!」の位置（マスの中心から上 42px）が true
  - `tapTarget`：10 人の頼む人すべてで、体を押すと `talk`、となりの歩けるマスのまん中を押すと `ground`。体と重なる水を押しても人が先。閉じた場所の人は出ない。地図の外は null
  - 歩く画面：頼む人の隣のマスを押すと、話さずにそのマスへ歩く
  - 歩く画面：届かない水を押すと「×」が 0.8 秒出て消える。届く水では出ない。「×」の間も、別の所を押せば動く。（`×` は `walk-tap.ts` の `MISS_TIME = 0.8` と、純粋な関数 `missMark(plan: CastPlan | null): boolean` で確かめる。`plan` が `cast` 以外で true）
  - `cellAt`：1 匹目・最後の魚・スクロールした後の魚・マスとマスの間（null）・見える範囲の外（null）
  - `areas.test.ts`：10 か所の名前が `/^[ぁ-んァ-ヶー]+$/` に合う（このテストだけは最初から通る。名前を漢字に変えると落ちることを一度確かめる）
- [ ] **Step 2:** `npx vitest run src/scenes src/data/areas.test.ts` → FAIL
- [ ] **Step 3: 実装する** — `handleTap` は `tapTarget` の結果で分けるだけにする。人へ道が無いときは、今と同じく地面・水として扱う。「×」は、押したマスの中心に 12px の赤い × と白いふちをドット絵の層に描く。`main.ts` の `default` を消し、`SceneName` の漏れは型の検査（`const never: never = to`）で見つける
- [ ] **Step 4:** 同じコマンドと `npm run build` → PASS
- [ ] **Step 5:** `fix: 人のそばを押しても歩けるようにし、届かない水に × を出す` でコミット（`main.ts` と図鑑の整理は `refactor:` で別のコミット）

### Task 5: 画面での確認・文書・見直し

- [ ] **Step 1:** 全テスト（3 分割を同時に）・`npm run build`・forge のテスト
- [ ] **Step 2:** ヘッドレスブラウザで、5 つの橋の移動と みなと の最後を見る（1 本 1 分以内）。見る点：木や家の後ろの描く順、向きの変わり目、主人公の画面に急に現れないこと、「×」と「!」、ページのエラーなし
- [ ] **Step 3:** README.md の「大工」「話しかけ方」「頼む人の絵（大工）」「コードの場所」を今の動きに直す。HANDOVER.md の M1〜M11 の行と、大工の 20 マス・立ち絵の仮の選択のメモを消し、進捗の欄を直す（工程 3 完了、工程 4 が今）。依頼者だけが確かめられるもの（iPhone で声が鳴るか、ログインしていないブラウザでプレビューの URL が受付の画面になるか）は残す
- [ ] **Step 4:** 最後の見直しを、新しいサブエージェント 1 つに頼む。Minor も直す
- [ ] **Step 5:** 遊べる見本（橋を直す直前の記録から始まる）と、大工の歩く 4 向きの再生ページを Artifact で作る
