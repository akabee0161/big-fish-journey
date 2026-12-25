# 釣りの場面（はじく操作） Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 釣る画面を、逃げる向きの反対へ指をはじいて引き合う操作に替え、魚を本物の絵で見せ、上手でもときどき逃げられるようにする。

**Architecture:** 規則（`src/game/reel.ts`）と指の読み取り（`src/game/flick.ts`）は描画を持たない純粋な関数。画面の揺れ・光・なめらかな動きは `src/scenes/reel-feel.ts` の純粋な関数で進め、`src/scenes/reel.ts` がつないで描く。

**Tech Stack:** TypeScript・Vite・Vitest・Canvas 2D

**Spec:** `docs/superpowers/specs/2026-12-25-reel-flick-design.md`

**見本のコード（参考）:** `.superpowers/reel-flick-proto/`（git 管理外）。`logic.ts` が規則、`main.ts` が描画（矢印・泡・糸）、`demo.ts` の `drawFinger` と `auto` が指の絵と動き、`pity.test.ts` が割合の試算。依頼者が「今の形で OK」と言ったのはこの見え方と手ざわり。見本は状態を書き換える作りなので、本番は下の Interfaces の形にする。数字が食い違ったら設計書が正しい。

## Global Constraints

- 作業場所は `/home/ubuntu/workspace/bfj-reel`、ブランチは `feat/reel-flick`（`origin/develop` の `4756ac7` から）。push・PR・マージは依頼者が頼んだときだけ。PR の向き先は `develop`
- 数字は設計書の表のとおり。釣れる割合のテストが落ちても、数字や範囲を変えずに、実装の違いを探す
- 画面の文字はひらがな・カタカナだけ。糸の張りに文字・数字・目盛りを出さない
- セーブの形と `version`（2）は変えない。続けて逃げられた回数はセーブしない
- アイテム、魚の抽選、投げる操作、釣れた画面、図鑑、会話、大物の範囲は変えない
- 途中で止まらず自律的に進める。迷ったら設計書に沿って決め、台帳に残し、最後にまとめて見せる
- テストは `npx vitest run --shard=1/3`〜`3/3` を同時に、`npm run build` も。重いものは `flock /home/ubuntu/.cache/bfj-heavy.lock` を付ける
- コミットの直前に `/verify pre-commit`（文書だけなら不要）。`node_modules` はほかの worktree へのリンクなので、`git add` に入れない・中身を変えない
- `docs/superpowers/` の古い設計書・計画は直さない

## Review Focus

1. **指を画面につけたまま何度も往復させる**: 1 回しか数えない。離して押し直すと数える（Task 1）
2. **始まりの動きの間から押していた指ではじく**: 数えない。離して押し直すと数える（Task 2）
3. **釣っている途中で別のアプリへ移って戻る**: 一気に進まず、続きから遊べる（Task 2）
4. **別のタブで釣った後に、このタブで釣る**: どちらの記録も残る（Task 2）
5. **岸ぎわ・沖の端・水面のすぐ下で魚が走る**: 体が画面の外・水の上・底の中に出ない（Task 3）

---

### Task 1: 指の動きの読み取り

**Files:**
- Create: `src/game/flick.ts`
- Test: `src/game/flick.test.ts`

**Interfaces:**
- Consumes: `PointerInput`（`src/scenes/scene.ts`）
- Produces:

```ts
export type FlickDir = 'left' | 'up' | 'down';
/** 見ている 1 本の指。used は、もう数えた（離すまで数えない） */
export type Finger = { id: number; x: number; y: number; used: boolean };
/** はじきと数える長さ（論理座標のドット） */
export const FLICK_LENGTH = 26;
export function readFlick(finger: Finger | null, e: PointerInput): { finger: Finger | null; dir: FlickDir | null };
```

- [ ] **Step 1: 落ちるテストを書く** — `(100, 300)` を `id: 1` で押してから動かす

| テスト名 | 確かめること |
|---|---|
| 26 ドット動いた時点で 1 回と数える | x −25 で `null`、−26 で `'left'` |
| 縦と横の大きい方を向きにする | (−20, −30) で `'up'`、(−30, 20) で `'left'`、(0, 26) で `'down'` |
| 右へはじいても向きは出ず、その指はもう数えない | x +30 で `null`、続けて x −40 でも `null` |
| 離すまで 1 回だけ | `'left'` の後、同じ指が (100, 300) へ戻って再び左へ動いても `null`。`up` → `down` → 左で `'left'` |
| 先に触れた 1 本だけを見る | `id: 2` の `down`・`move`・`up` で `finger` が変わらず `dir` は `null` |
| cancel でも離したことになる | `cancel` の後 `finger` が `null` |
| 押していない指の move は無視 | `finger: null` に `move` で `{ finger: null, dir: null }` |

- [ ] **Step 2: 落ちることを見る** — `npx vitest run src/game/flick.test.ts` → FAIL（`./flick` が無い）
- [ ] **Step 3: `readFlick` を書く** — 引数を書き換えず、新しい `finger` を返す
- [ ] **Step 4: 通ることを見る** — 同じコマンドで PASS
- [ ] **Step 5: コミット** — `feat: 指をはじいた向きを読み取る`

---

### Task 2: 引き合いの規則と、画面へのつなぎ込み

**Files:**
- Modify: `src/game/reel.ts`（全部置き換え）、`src/game/reel.test.ts`（全部置き換え）
- Create: `src/game/reel-odds.test.ts`
- Modify: `src/core/types.ts`（`Fight` は `strength` だけ）、`src/data/fish.ts`（`interval`・`duration`・`reelSpeed` の検査と、使わなくなる `isRange` を消す。返す `fight` は `{ strength }`）、`src/data/fish.json`（同じ 3 つの欄を 91 種から消す）、`src/data/fish.test.ts`（3 つの欄を見る検査と「reelSpeed は 0.8 以上」を消す）
- Modify: `src/scenes/context.ts`、`src/main.ts`、`src/scenes/reel.ts`、`src/scenes/reel.test.ts`

**Interfaces:**
- Consumes: Task 1 の `readFlick`・`Finger`・`FlickDir`
- Produces（`src/game/reel.ts`）:

```ts
/** かかった 1 匹の強さ。かかったときに 1 度だけ決める */
export type Foe = {
  pull: number;               // 引く力 × 運 × その魚の強さ × 弱まり
  slip: number;               // 1 回走るごとに針が外れる割合（引く力は掛けない）
  interval: [number, number]; // 次に走るまで（秒）
  window: number;             // 走る長さ（秒）
};
/** 走っている間。need ははじく向き（逃げる向きの反対） */
export type Run = { need: FlickDir; left: number; total: number };
export type ReelResult = 'playing' | 'caught' | 'snapped' | 'away' | 'slipped';
export type ReelState = {
  depth: number;    // 1 が始まり、0 で釣れる、1.25 で逃げ切られる
  tension: number;  // 1 で切れる
  run: Run | null;
  nextRun: number;  // 次に走るまで（秒）
  cool: number;     // 次のはじきを数えるまで（秒）
  result: ReelResult;
};
export const MAX_STEP = 0.05;
export function rollLuck(rng: Rng): number;                                   // 0.75 + rng() * 0.6
export function weaken(escapes: number): number;                              // max(0.6, 0.85 ** escapes)
export function foeOf(fish: Fish, luck: number, escapes: number): Foe;
export function startReel(rng: Rng): ReelState;                               // nextRun = 1.2 + rng()
export function stepReel(s: ReelState, dt: number, foe: Foe, rng: Rng): ReelState;
/** hit: 'good' 正しい向き、'wrong' 違う向き、'calm' 落ち着いている間に寄せた、null 数えなかった */
export function flickReel(s: ReelState, dir: FlickDir, foe: Foe, rng: Rng): { state: ReelState; hit: 'good' | 'wrong' | 'calm' | null };
```

- Produces（`GameContext`）: `escapes: number`（続けて逃げられた回数。メモリの中だけ。`main.ts` で 0 から）

その魚の強さの倍率は `0.85 + 0.3 × clamp((strength − 0.2) / 0.5, 0, 1)`、大物は 1。種類は `big` → 大物、`rare` → 珍しい、ほかは普通。

`stepReel` の 1 回の順番: 時間を上限で切る → `cool` を減らす → 走っていれば距離と張りを足し `left` を減らす、いなければ張りを減らし `nextRun` を減らして 0 以下なら走り始める（向きは `rng()` が 0.36 未満で左、0.68 未満で上、ほかは下）→ 走る時間が過ぎたら走り終える → 終わりの判定。走り終えるときは `nextRun` を `interval` から引き、距離が 0.05 より大きく `rng() < slip` なら `slipped`。終わりの判定は、まだ `playing` のときだけ、切れる → 釣れる → 遠くへ、の順。`flickReel` も同じ「走り終える」と「終わりの判定」を使う。正しくはじいて距離が 0 以下になったら、針が外れるかを決めずに釣れる。

- [ ] **Step 1: 規則の落ちるテストを書く**（`reel.test.ts`）

| テスト名 | 確かめること |
|---|---|
| 種類ごとの強さは表のとおり | 運 1・逃げ 0 で、`strength` 0.2 の普通の魚は `pull` 0.8 × 0.85、`slip` 0.0108 × 0.85、`interval` [1.6, 2.8]、`window` 1.8。大物は `pull` 1.35・`slip` 0.045・[1.1, 1.9]・1.3。珍しい魚（`strength` 0.7）は `pull` 1.15 × 1.15・`slip` 0.0315 × 1.15・[1.3, 2.3]・1.5 |
| 運は 0.75〜1.35 | `rng` 0 で 0.75、0.5 で 1.05 |
| 続けて逃げられるほど弱く、0.6 で止まる | `weaken(0)` 1、`(1)` 0.85、`(2)` 0.7225、`(4)` 0.6、`(20)` 0.6 |
| 落ち着いている間に左へはじくと寄る | `depth` 1 → 0.962、`tension` 0 → 0.05、`hit` `'calm'` |
| 落ち着いている間に上・下へはじいても変わらない | `depth`・`tension` は同じ、`hit` は `null` |
| 正しくはじくと大きく寄り、走るのをやめる | `depth` 0.5・`tension` 0.5 → 0.405・0.38、`run` `null`、`hit` `'good'` |
| 違う向きは張るだけ | `tension` +0.22 × `pull`、`depth` と `run` は同じ、`hit` `'wrong'` |
| はじいた後 0.22 秒は数えない | 直後は `hit` `null` で状態が同じ。0.05 秒を 5 回進めた後は数える |
| はじかずにいると張り、沖へ離れる | 走っている間 0.05 秒で `depth` +0.045 × `pull` × 0.05、`tension` +0.3 × `pull` × 0.05 |
| 張りが 1 で `snapped`、距離 1.25 で `away`、0 で `caught` | それぞれ手前の状態から 1 回で |
| 走り終えたとき、運で針が外れる | `slip` 1 で、正しくはじいたときも時間が過ぎたときも `slipped`。`slip` 0 なら `playing` |
| 岸のすぐそば（0.05 以下）では外れない | 走っている間に `depth` 0.14 で正しくはじき、`slip` 1 でも `playing` |
| 終わった後は、進めてもはじいても変わらない | 4 つの終わり方すべて |
| 大きな dt でも 0.05 秒ぶんしか進まない | 10 と 0.05 で同じ結果 |

- [ ] **Step 2: 割合の落ちるテストを書く**（`reel-odds.test.ts`）— `.superpowers/reel-flick-proto/pity.test.ts` の遊び方（反応の遅れと間違える割合が、上手 0.3 秒・2%、ふつう 0.55 秒・15%、苦手 0.85 秒・35%。0.02 秒ずつ進める）を新しい関数で書く。乱数は同じ `seed = seed * 16807 % 2147483647`。1 つの組み合わせで 1,500 匹を続けて釣り、逃げられた回数を数えて `foeOf` に渡し、釣れたら 0 に戻す

| 魚 | 上手 | ふつう | 苦手 |
|---|---|---|---|
| 普通の魚（`strength` 0.2・0.35・0.7） | 0.92〜0.98 | 0.87〜0.98 | 0.56〜0.90 |
| 珍しい魚（0.2・0.7） | 0.81〜0.93 | 0.64〜0.89 | 0.30〜0.56 |
| 大物 | 0.77〜0.86 | 0.57〜0.68 | 0.23〜0.34 |

  ほかに、苦手な人の大物で、続けて逃げられる回数の最長が 12 以下。

- [ ] **Step 3: 落ちることを見る** — `npx vitest run src/game/reel.test.ts src/game/reel-odds.test.ts` → FAIL（`foeOf` などが無い）
- [ ] **Step 4: `src/game/reel.ts` を書き、魚の表から 3 つの欄を消す** — `fish.json` は一時のスクリプトで `fight` だけを直し、今の字下げ（1 つの空白）と並びを保つ。差分が `fight` の欄だけなのを `git diff` で見る
- [ ] **Step 5: 通ることを見る** — 同じコマンドと `npx vitest run src/data` で PASS
- [ ] **Step 6: 画面の落ちるテストを書く**（`src/scenes/reel.test.ts` の「始まりの動き」を置き換える。`lineColor` のテストは残す）。`ctx` は今の `setup` に `latestSave` と `escapes: 0` を足し、`rng` は 0.5 で固定。はじくのは `down` → 左へ 30 の `move` → `up`

| テスト名 | 確かめること |
|---|---|
| 始まりの 1 秒は、はじいても釣りが進まない | 始まりの間に 40 回はじいても、始まりの後に触らなければ `caught` へ行かない |
| 始まりの間から押していた指は、離すまで数えない | 始まりの間に `down`、終わってから、その指を左へ動かす・元へ戻すを 40 回（1 回ごとに 0.3 秒進める）しても `caught` へ行かない |
| 正しくはじき続けると釣れた画面へ進む | 走っていない間は左、走っている間は `need` の向き。`need` は、同じ `rng` で `startReel`・`stepReel`・`flickReel` を並べて進めて知る（`rng` 0.5 なら必ず `'up'`） |
| 釣れたときは最新のセーブに足す | `ctx.save` に無く `latestSave()` にだけある別の魚の記録が、`persist` に渡る値に残る。`firstTime` も最新のセーブで決まる |
| 逃げられると `escapes` が 1 増え、1.5 秒で歩く画面へ | 何もせずに待って逃げられる。セーブは書かれない |
| 釣れると `escapes` が 0 に戻る | 3 から始めて 0 |
| 長く止まってから戻っても一気に進まない | 始まりの後に `update(30)` を 1 回しても `go` は呼ばれない |

- [ ] **Step 7: 落ちることを見る** — `npx vitest run src/scenes/reel.test.ts` → FAIL
- [ ] **Step 8: 画面をつなぐ** — `pressed`・巻く音の間隔・押し続けの処理を消し、`onPointer` で `readFlick` → `flickReel`。始まりの間と終わった後は `flickReel` を呼ばず、始まりの間に押された指は `used: true` にする。運と `Foe` は画面を作るときに 1 度だけ決める。逃げた 3 つの終わり方は、今の「切れた」と同じく魚が沖へ逃げる動きと `snap` の音にして、`SNAP_TIME` を 1.5 秒の `LOST_TIME` に替える。文字は `snapped` いとが きれた…／`away` とおくへ にげた…／`slipped` はりが はずれた…（28px が 270 ドットの幅に入らなければ小さくする）。走り始めは `bite`、`'good'` は `reel` の音。暴れの揺れは、この Task では走っている間の揺れとして残す
- [ ] **Step 9: 全体を通す** — 3 つの shard と `npm run build` が PASS。`grep -rn "reelSpeed\|isThrashing\|thrash" src` が 0 件（揺れの変数名も改める）
- [ ] **Step 10: コミット** — `feat: 釣りを、逃げる向きの反対へはじく引き合いにする`

---

### Task 3: 走る魚と画面の位置

**Files:**
- Modify: `src/world/shore.ts`
- Test: `src/world/shore.test.ts`

見本では、普通の魚が沖へ走ると尾が画面の右へ少し切れた。魚が右の端まで来たら、その分だけ画面も沖へ動かす。

**Interfaces:**
- Produces:

```ts
/** 走って dart だけずれた魚の中心。水面より上・底の中・世界の右端の外に出ない。tail は中心から尾まで */
export function dartPos(area: AreaId, spot: SpotKind, base: Vec2, dart: Vec2, half: number, tail: number, shape?: number): Vec2;
/** 魚の尾が右に切れない画面の左端。2 の倍数。baseX は走る前の魚の x */
export function chaseX(area: AreaId, baseX: number, fishX: number, tail: number, big?: boolean): number;
```

`dartPos` は x を `min(base.x + dart.x, SHORES[area].width − tail)`、y を `max(min(surfaceY + half, base.y), base.y + dart.y)` にしてから `restY` を通す（釣れる手前の岸ぎわで、走っていない魚を押し下げないため、`base.y` とも比べる）。`chaseX` は `cameraX(area, baseX, big)` に、尾が `LOGICAL_W` を超える分を足し、2 の倍数へ切り上げ、世界の右端で止める。

- [ ] **Step 1: 落ちるテストを書く** — `ALL`（場所 × 位置 × 形）と `DEPTHS`（0〜1.25）を使い、`dart` は左へはじく走り `(40, 0)`・上 `(8, 62)`・下 `(8, -72)`、途中の大きさとして 0.5 倍も。左右の揺れ ±4 を足す

| テスト名 | 確かめること |
|---|---|
| 走っても体が底にめり込まない | 今の「魚の体は、頭から尾まで底にめり込まない」と同じ見方（浅すぎる所は同じく除く） |
| 走っても水の上へ出ない | 水面の下に体が入る所では、中心 ≧ `surfaceY + half` か、走る前の y 以上 |
| 走っても頭と尾が画面の中 | `0 ≦ x − head − cam`、`x + tail − cam ≦ LOGICAL_W`。小さい魚と大物の両方 |
| 走らなければ今と同じ | `dart` 0 で `dartPos` は `base`、`chaseX` は `cameraX` と同じ |

- [ ] **Step 2: 落ちることを見る** — `npx vitest run src/world/shore.test.ts` → FAIL（`dartPos` が無い）
- [ ] **Step 3: 2 つの関数を書く** — 頭が左に切れるときは、`chaseX` より頭を優先する（大物は体が 96 で画面が 270 なので、両方入る）
- [ ] **Step 4: 通ることを見る** — 同じコマンドで PASS
- [ ] **Step 5: コミット** — `feat: 走る魚が画面・水面・底からはみ出さない位置を決める`

---

### Task 4: 手ざわりと見た目

**Files:**
- Create: `src/scenes/reel-feel.ts`、`src/render/reel-hints.ts`
- Test: `src/scenes/reel-feel.test.ts`
- Modify: `src/scenes/reel.ts`

**Interfaces:**
- Consumes: Task 2 の `ReelState`・`flickReel` の `hit`、Task 3 の `dartPos`・`chaseX`
- Produces（`reel-feel.ts`、純粋）:

```ts
export type Feel = {
  shown: number;                                   // 目に見える距離。depth を追う
  dart: Vec2;                                      // 走るずれ
  shake: number;                                   // 画面の揺れの残り（秒）
  flash: { good: boolean; left: number } | null;
  sinceFlash: number;                              // 最後に光り始めてから（秒）
};
export const FLASH_GAP = 0.4;
export function startFeel(): Feel;
export function stepFeel(f: Feel, s: ReelState, dt: number): Feel;
export function hitFeel(f: Feel, hit: 'good' | 'wrong' | 'pull'): Feel;       // pull は走り始め
/** 手本の指。x・y は論理座標 */
export function fingerPose(t: number, dir: FlickDir): { x: number; y: number; down: boolean };
```

- Produces（`reel-hints.ts`、描画）: `drawFlickArrow(ctx, x, y, dir, size, fill, edge)`、`drawFinger(ctx, x, y, down)`、`drawBubbles(ctx, x, y, need, time)`

見た目の数字（見本と同じ）: `shown` と `dart` は `1 − e^(−9 dt)` の割合で目標へ寄る。`dart` の目標は 左 `(40, 0)`・上 `(8, 62)`・下 `(8, -72)`、走っていなければ 0。揺れは `pull` 0.18 秒・`wrong` 0.2 秒、幅 3 ドット。光は `good` 0.18 秒で薄い黄、`wrong` 0.2 秒で赤。大きい矢印は (135, 72)・大きさ 34・`#ff7a2f` に白いふち、小さい矢印は大きさ 17 の白で左へ流れる。指は (150, 330) から 78 ドットを 0.3 秒ではじき、離して 0.5 秒待つ、の繰り返し。

- [ ] **Step 1: 落ちるテストを書く**

| テスト名 | 確かめること |
|---|---|
| 光る間隔は 0.4 秒以上 | `wrong` の 0.25 秒後の `wrong`・`good` では光り直さない。0.4 秒たてば光る。揺れは毎回起きる |
| 最初の 1 回はすぐ光る | `startFeel()` に `good` で `flash` が入る |
| 走り終えると、ずれは 0 へ戻る | 走っていない状態で 1 秒進めて、`dart` が 1 ドット未満 |
| 上へ逃げるとき（`need` が `down`）は上へずれる | 0.5 秒後の `dart.y` が −60 より小さい。`up` は 50 より大きい。`left` は `dart.x` が 30 より大きい |
| `shown` は `depth` に追いつく | 1 → 0.9 で、1 秒後の差が 0.001 未満 |
| 指は向きのとおりに動く | `down` が true の間、`left` は x だけ減り、`up` は y だけ減り、`down` は y だけ増える |

- [ ] **Step 2: 落ちることを見る** — `npx vitest run src/scenes/reel-feel.test.ts` → FAIL
- [ ] **Step 3: `reel-feel.ts` を書き、通ることを見る** — 同じコマンドで PASS
- [ ] **Step 4: 描画を直す** — `drawFish` の `silhouette` を `false` に。位置は `shown` から `fishPos` → `dartPos` → `chaseX`。落ち着いている間の揺れは幅 4、走っている間は絵の時間を 2.4 倍で進め、逃げる向きの反対側に泡。矢印と指は文字の層（`ui`）に描き、線がなめらかに見えるようにする。画面の揺れで、文字の層と端の外を動かさない。指の手本は、画面を作ったときに `latestSave().caught` が空のときだけ、終わるまで出す。糸・竿・`lineColor`（0.5・0.8）は今のまま
- [ ] **Step 5: 全体を通す** — 3 つの shard と `npm run build` が PASS
- [ ] **Step 6: コミット** — `feat: 釣る画面の魚を本物の絵で出し、はじく向きの矢印と手本の指を見せる`

---

### Task 5: 画面で確かめ、文書を直す

**Files:**
- Modify: `README.md`、`HANDOVER.md`、`docs/fish-table.md`（消した 3 つの欄を今の値として書いている所があれば）

- [ ] **Step 1: ヘッドレスブラウザで動かす** — `npm run build` の出力を開き、実際の指の動き（`down` → `move` → `up`）で確かめる。幅 390×844 と、タブレットの 820×1180。乱数は、ページを読む前に `Math.random` を決まった列に差し替えて選ぶ。スクリプトは `.superpowers/` に置き、1 回 1 分以内に分けて流す
  - 投げる → 始まりの動き → 3 つの向きの走り → 釣れた画面 → 歩く画面。`localStorage` に記録が残る
  - 3 つの逃げ方の文字が、画面の幅に入る
  - 手本の指は、1 匹も釣っていないときだけ出る
  - ページのエラーが 0 件
- [ ] **Step 2: 10 か所の絵を見る** — 普通の魚と大物が、落ち着いているときと 3 つの向きに走っているときの絵を撮って見る。とくに しんかい（暗い水の中で魚と糸が見分けられるか）、浅い すなはま・ひがた、リュウグウノツカイ・マンボウ・トビウオ・カニ。矢印・指が魚を隠していないか。見つけた不具合は、テストで書けるものは落ちるテストを足してから直す
- [ ] **Step 3: README を直す** — 「釣り上げる」を新しい操作・3 つの逃げ方・強さの決まり方に。「魚と画面の位置」に `depth` 1.25 と `dartPos`・`chaseX`。「影の中の光」は図鑑の影だけに。`src/` の表に新しいファイル
- [ ] **Step 4: HANDOVER を直す** — メモのうち、済んだもの・合わなくなったもの（`reelSpeed` の決まり、「`depth` を 1 で止めている」、押しっぱなしの課題 M2・M7、釣れたときの保存）を消すか直す。**進捗の欄は、`origin/main` の今の欄に合わせてから**、この工程を完了にする
- [ ] **Step 5: コミット** — `docs: 釣りの新しい操作を README と HANDOVER に書く`
- [ ] **Step 6: 最後の見直し** — superpowers:requesting-code-review で、いちばん賢いモデルのサブエージェント 1 つに枝全体を見てもらう（依頼者が承認済みの計画に含める）。Minor も直す。直したら 3 つの shard と build をもう一度
- [ ] **Step 7: 依頼者に見せる** — 新しい釣る画面を指で遊べる Artifact（本番のコードで作り、普通・珍しい・大物を選べる）と、自分で決めた点の一覧。push と `develop` への PR をしてよいか、最後の段落で聞いて待つ
