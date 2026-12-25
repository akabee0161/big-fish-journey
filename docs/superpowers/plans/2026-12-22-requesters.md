# 頼む人の絵 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 6 か所の頼む人を、イラストで見た目を固めたうえで、32×32 のドット絵に替える。

**Architecture:** illust-asset-forge（Modal）で 1 人 8 枚の全身絵を作り、1 枚に絞って見本にする。forge の `unit` 型で正面 2 コマを部品から組み、1 人 1 枚の 64×32 に書き出す。`src/render/people-sprites.ts` が読み、`placeholder.ts` の `drawPerson` が描く。主人公との前後は純粋な関数で決める。

**Tech Stack:** Vite + TypeScript、Canvas2D、Vitest。絵は `pixel-asset-forge/`、イラストは `illust-asset-forge/`。

**Spec:** `docs/superpowers/specs/2026-12-22-requesters-design.md`

## Global Constraints

- ブランチは `feat/requesters`（作成済み。origin/develop の 4fad8c7 から）。push・PR・マージは依頼者が頼んだときだけ。PR の向き先は `develop`
- コミットの前に `git branch --show-current` が `feat/requesters`、`git config user.name` が `akabee0161` であることを確かめる。Conventional Commits と日本語。この計画のコミットと書き出し（`artgen.export`・`export.py`）は承認済み
- **依頼者に見せて止まるのは 2 回だけ**: Task 1 の終わり（イラスト）と Task 4 の終わり（ゲームに入れた 6 人）。forge の「描く手順」の CP0〜CP4 では止まらない。決めた点・迷った点は `.superpowers/sdd/2026-12-22-requesters/decisions.md`（git 管理外）に書き、見せるときに一覧にする
- Modal で作るのは全身絵 48 枚（1 人 8 枚）まで、30 円ほどの見込みで承認済み。**作り直しで枚数が増えるときは、先に枚数と金額の見込みを伝えて承認を受ける**
- 立つ場所・頼む魚・せりふ・ごほうび・話しかけ方は変えない。顔の絵・横と後ろ向き・新しい印は作らない
- 部品・設定の名前は ID（`requester_pond` など）。麦わら帽子・リュックは使わない
- 持ち物（網・つえ・かご）に、武器の種類（`blade`・`weapon`）の色を使わない
- 道具で落ちたら、例外で通さず絵やコードを直す。色を足す前に `probe_colors.py` で、立つ場所の地面（ぬま・かわ・けいりゅうは草、すなはまは砂、ひがたは泥、いそは岩場）に対して測る
- forge のテストは Python 3.14 で流す（`pixel-asset-forge/.venv` の 3.12 では、作業前から 13 件落ちる。3.14 は `illust-asset-forge/.venv/bin/python3.14` にある。足りないライブラリがあれば、共有の環境に足さず、作業フォルダに venv を作る）
- forge を直したら `pixel-asset-forge/UPSTREAM.md` の「forge に戻す候補」に 1 行足す
- 描画コードにはユニットテストを書かない。規則（純粋な関数）に書き、見た目はヘッドレスブラウザで確かめる
- `docs/fish-references.md` は git に入れない。秘密の値は読まない・出さない

## Review Focus

1. **主人公が頼む人の後ろに立つ**: 頼む人が手前に描かれる。真横なら主人公が手前（Task 3 のテスト）
2. **PNG が 1 枚読めない**: その人だけ仮の絵になり、ほかの 5 人とゲームは動く（Task 3 でブラウザで 1 枚外して確かめる）
3. **まだ開いていない場所の人**: 今と同じく描かれず、順番の計算にも入らない（Task 3 のテスト）
4. **長く遊んだときのコマ**: 時計が進み続けても 0 と 1 を繰り返す（Task 3 のテスト）
5. **頭を押して話しかける**: 絵の頭のあるマスを押しても話しかけられる（Task 3 でブラウザで確かめる）

---

### Task 1: 6 人の全身イラスト

**Files:**
- Modify: `HANDOVER.md`（進捗の欄: `段階: 実装（4 タスク中 0）`。工程 3 は（完了）、工程 4 に ← 今ここ）
- Create: `illust-asset-forge/characters/requester_<場所>/`（6 人。`character.yaml`・`source/fullbody.png`・`fullbody.png`・`params.json`）

- [ ] **Step 1: `character.yaml` を 6 つ書く** — 形は `characters/player_boy/character.yaml` と同じ（`style` は書かない。`negative: [nsfw]`、`default_expression: normal`、表情は `normal: [smile, closed mouth]`）。タグは次

| ID | subject | appearance | outfit |
|---|---|---|---|
| `requester_pond` | 1boy, solo, old man | white hair, short hair, white beard, mustache | orange vest, long sleeves, white shirt, brown pants, rubber boots |
| `requester_brook` | 1girl, solo, female child | brown hair, twin braids, brown eyes | green dress, short sleeves, white socks, shoes, holding butterfly net |
| `requester_stream` | 1boy, solo, mature male | short hair, dark brown hair, stubble | bucket hat, blue jacket, zipped jacket, grey pants, hiking boots, holding walking stick |
| `requester_beach` | 1girl, solo, adult female | medium hair, light brown hair | sunglasses on head, yellow hoodie, long sleeves, blue long pants, sandals |
| `requester_tideflat` | 1girl, solo, old woman | grey hair, wrinkles | white headscarf, purple kappougi, long sleeves, dark pants, rubber boots, holding basket, seashells in basket |
| `requester_rocky` | 1boy, solo, mature male | short hair, black hair, tan, muscular | red hachimaki, white shirt, long sleeves, dark blue chest waders, rubber boots |

- [ ] **Step 2: 設定の検査** — Run: `cd illust-asset-forge && .venv/bin/pytest -q` / Expected: 全部 PASS

- [ ] **Step 3: 48 枚を作る** — `local/jobs/requesters_a.json`（ぬま・かわ・けいりゅう）と `requesters_b.json`（すなはま・ひがた・いそ）に分け、1 人 `{"char": "<ID>", "template": "fullbody", "n": 8}`。1 つずつ順に走らせる

```bash
.venv/bin/python -m artgen.cloud generate --jobs local/jobs/requesters_a.json --no-matte
```

絵は最後にまとめて返るので、**途中で打ち切られると費用だけかかって 1 枚も残らない**。バックグラウンドで、timeout を 7200000 にして動かす。失敗しても自動でやり直さず、かかった枚数を伝えてから決める

- [ ] **Step 4: 1 人 1 枚に絞る** — 設計書 3 章の「見た目」を項目ごとに ○×△ で全候補に付け、不一致がいちばん少ないものを選ぶ。同じ数なら、服の色と持ち物が合い、全身が切れていないものにする

- [ ] **Step 5: 依頼者に見せて止まる** — Artifact に、6 人の選んだ絵（大きく）と不一致の中身、その下に残りの候補を番号付きで小さく並べる。違う番号を選ぶこともできると書く。どの候補も表に合わない人がいれば、作り直しの枚数と金額の見込みを添えて聞く。**OK をもらうまで先に進まない**

- [ ] **Step 6: 採用して書き出す** — 6 人ぶん、`illust-asset-forge/README.md` の 10 章の流れ（`cloud adopt <回りの記録> <番号>` → `cloud install <ID>` → `python -m artgen.export <ID>`）を回す

- [ ] **Step 7: コミット** — `git status --short` で `local/`・`.venv/`・`docs/fish-references.md` が入っていないことを確かめ、`git commit -m "chore: 頼む人 6 人の見本のイラストを入れる"`

---

### Task 2: 6 人のドット絵

**Files:**
- Create: `pixel-asset-forge/compose/requester_<場所>.json`、`checks/requester_<場所>.json`、`assets/part/{body,hair,head,cloth,fist}/` の中の部品、`assets/unit/requester_<場所>/{down_base,down_idle2}.txt`
- Modify: `pixel-asset-forge/palette/uses/unit.json`（要れば `swatches.json`）、`pixel-asset-forge/UPSTREAM.md`、`pixel-asset-forge/types/unit/SPEC.md`

- [ ] **Step 1: 正面だけのユニットが道具に通るか確かめる** — ぬま の人を、素体と拳だけで `down_base`・`down_idle2` に組み、`checks/requester_pond.json`（`orders`・`eyes` は `down` だけ、`weapon_check` は `null`）で `tools/unit_rules.py` を走らせる。今の道具は、設定の向きをコマの名前から読むので通る見込み。向きが無いことを理由に落ちる道具があれば、その道具を TDD で直す

- [ ] **Step 2: ぬま の人を仕上げる** — `types/unit/SPEC.md` の「部品で組む規約」と「色の決まり」に従う。`idle2` の動きは `assets/part/body/player_boy/core_down_idle2.txt` に合わせる。主人公 2 人と並べて（`contact_sheet.py`）、大きさ・細かさ・色の調子を合わせる

- [ ] **Step 3: 残り 5 人を描く** — 1 人ずつ、イラストと見比べて直す。大人の背丈は 24〜26、`requester_brook` は 20〜22（背丈の検査が大人の値を求めるなら、子供の背丈を設定に書けるようにする。TDD）

- [ ] **Step 4: 検査** — 6 つの `checks/requester_*.json` それぞれに `tools/unit_rules.py`、続けて `tools/validate.py`・`tools/check_colors.py`・テスト全部。Expected: 失敗 0、例外（`exceptions`）は空

- [ ] **Step 5: 自分で見比べて直す** — 6 人と主人公 2 人を、それぞれの立つ場所の地面の上に等倍・2 倍・4 倍で並べて見る。設計書 3 章の「見た目」の項目が 1 つずつ読み取れるか、`requester_beach` の黄色が砂に紛れないか、色を抜いた影だけでも互いに見分けられるかを確かめ、合わない点を直す

- [ ] **Step 6: 決まりを書いてコミット** — SPEC に「正面だけのユニット」の節（コマ・設定の書き方・子供の背丈）を足し、`git commit -m "feat: 頼む人 6 人のドット絵を部品で組む"`

---

### Task 3: ゲームに入れる

**Files:**
- Create: `person-sprites.json`、`assets/people/{pond,brook,stream,beach,tideflat,rocky}.png`、`src/render/people-sprites.ts`、`src/render/person-frame.ts`
- Modify: `src/render/placeholder.ts`（`drawPerson`）、`src/scenes/walk.ts`、`src/main.ts`、`.coderabbit.yaml`（`!assets/people/**`）、書き出しの道具
- Test: `src/render/person-frame.test.ts`

**Interfaces:**
- Produces:

```ts
// src/render/person-frame.ts
export function personFrame(timeMs: number): 0 | 1;           // STAND_FRAME_MS ごとに入れ替わる
export type Standing = { kind: 'player' } | { kind: 'person'; area: AreaId };
/** 奥から順。足もとの y（マスの単位、小数可）が小さい順で、同じなら主人公が最後 */
export function standingOrder(playerY: number, openAreas: AreaId[]): Standing[];
// src/render/people-sprites.ts
export function personSheet(area: AreaId): CanvasImageSource | null;
export async function loadPeopleSprites(): Promise<void>;     // player-sprites.ts と同じ形
// src/render/placeholder.ts
export function drawPerson(ctx: CanvasRenderingContext2D, area: AreaId, x: number, y: number, timeMs: number): void;
```

- [ ] **Step 1: 失敗するテストを書く**

```ts
test('コマは 500 ミリ秒ごとに 0 と 1 を繰り返す', () => {
  expect([0, 499, 500, 999, 1000, 3_600_500].map(personFrame)).toEqual([0, 0, 1, 1, 0, 1]);
});
const y = AREAS.pond.requester.y;
const names = (playerY: number, open: AreaId[]) =>
  standingOrder(playerY, open).map((s) => (s.kind === 'player' ? 'player' : s.area));
test('主人公が後ろなら頼む人が手前', () => expect(names(y - 1, ['pond'])).toEqual(['player', 'pond']));
test('歩いている途中の位置でも同じ', () => expect(names(y - 0.1, ['pond'])).toEqual(['player', 'pond']));
test('主人公が前か真横なら主人公が手前', () => {
  expect(names(y + 1, ['pond'])).toEqual(['pond', 'player']);
  expect(names(y, ['pond'])).toEqual(['pond', 'player']);
});
test('開いていない場所の人は入らない', () => expect(names(y, [])).toEqual(['player']));
```

- [ ] **Step 2: 落ちることを確かめる** — Run: `npx vitest run src/render/person-frame.test.ts` / Expected: FAIL（ファイルが無い）

- [ ] **Step 3: 実装する**
  - 書き出し: 2 コマを横に並べた 64×32 を forge で作り、`tools/export.py ../person-sprites.json ../assets/people` で出す。`tools/sheet.py` は 12 行だけを受け付けるので、1 行のシートも書けるように広げる（`.txt` の `frames:` に `idle` だけを書いた形。TDD。今の 3 つのシートの出力は変えない）
  - `drawPerson` は、シートがあれば足もと（コマの中の x=16・y=30。`FOOT_X`・`FOOT_Y`）を `x`・`y` に合わせて等倍で描く。無ければ今の仮の絵
  - `walk.ts` は `standingOrder` の順に主人公と頼む人を描く。ウキは水面にあるので、全員より先に描く（主人公との前後は今と同じ）
  - `main.ts` の読み込みに `loadPeopleSprites()` を足す

- [ ] **Step 4: 確かめる** — Run: `npm test && npm run build` / Expected: 全部 PASS

- [ ] **Step 5: ブラウザで見る** — 6 か所を全部開いたセーブで、頼む人ごとに、主人公が上・下・左・右に立った画面を撮る。頭のマスを押して話しかけられること、頼まれる・お礼の吹き出しが今と同じこと、PNG を 1 枚外したらその人だけ仮の絵になることを確かめ、PNG を戻す。ブラウザの動かし方は `docs/superpowers/plans/2026-12-21-fishing-background.md` の Task 2 Step 5 と同じ

- [ ] **Step 6: コミット** — `git commit -m "feat: 頼む人を本番のドット絵で描く"`

---

### Task 4: 正典を直し、レビューして見せる

**Files:** Modify: `README.md`、`CLAUDE.md`、`HANDOVER.md`

- [ ] **Step 1: 文書を直す** — README.md は「今の状態」（頼む人も本番の絵）、新しい節「頼む人の絵」（部品・書き出し・見本のイラスト）、「構成」の表。CLAUDE.md の「絵」は、仮の絵が残るのは魚だけ、に直す。HANDOVER.md は進捗の欄を今の状態にする。`git commit -m "docs: 頼む人の絵を正典に書く"`

- [ ] **Step 2: ブランチ全体をレビューし、指摘を直す** — レビュー用のエージェントを 1 つ起動してよい。小さい指摘も直す（絵が変わるものは除き、報告に書く）。直したら `npm test && npm run build` と forge の検査・テストを通す

- [ ] **Step 3: 依頼者に見せて止まる** — Artifact に、6 人の動く絵（等倍と 4 倍、イラストと並べる）と、ゲームの画面（それぞれの場所で主人公と並んだところ）を載せる。報告は、決めた点・迷った点・保留にした点の一覧。push と PR は依頼者の指示を待つ
