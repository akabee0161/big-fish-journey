# CLAUDE.md

big-fish-journey（オオモノ釣りの旅）で作業する際の指針。ゲームの説明・操作は docs/development.md を参照。

## コミットメッセージ

- Conventional Commits（`feat:` / `fix:` / `refactor:` / `test:` / `docs:` / `chore:`）+ 日本語の要約
- author は akabee0161（最初のコミットの前に `git config user.name` を確かめる）

## 開発コマンド

```bash
npm install
npm run dev     # 開発サーバ
npm test        # ユニットテスト (Vitest)
npm run story:page -- --out <html> # 会話を通して読むページ（1 つの HTML）を書く
npm run build   # 型チェック + 本番ビルド (out/play/big-fish-journey/)
```

`package-lock.json` を作り直すときは、CI と同じ npm 10 で、`node_modules` の無い場所で作る（`npx npm@10 install --package-lock-only`）。

## テスト方針

描画コード（Canvas2D）にはユニットテストを書かない。テストは規則（抽選・糸の張り・大物の条件・道探し・セーブ）の純粋な関数に書き、見た目はヘッドレスブラウザで目で確かめる。

## セーブ

- 版の違うゲームの間での、セーブデータの互換性には対応しない（依頼者が決めた）。たとえば、魚や場所を足した新しい版のセーブを、開いたままの古い版や、前の版に戻したゲームが読んで保存すると、古い版が知らない魚の記録は消える。これは直さない。レビューで指摘されても見送る
- 今ある引き継ぎ（`version` 1 → 2。docs/development.md「セーブ」）と、壊れたデータでも起動することは、そのまま保つ

## 画面の文字

- 画面の文字は、ひらがなとカタカナだけ（漢字を使わない）。魚の名前はカタカナ。題「オオモノ釣りの旅」だけ漢字を使ってよい
- せりふを書く・直すときは、先に `docs/story/story.md`（筋・人物の口調・守ること）を読む。文は `src/game/lines.ts` に集めてある
- 糸の張りに文字や数字を出さない
- 説明は言葉でなくアイコンで見せる。新しい画面やボタンもまずアイコンで作る（docs/development.md「画面の言葉とアイコン」）

## ドキュメントの扱い

- `docs/superpowers/`（specs / plans）は作成時点のログ。後から変わっても遡って更新しない
- 最新の状態を表す正典は README.md・docs/development.md とこのファイル

## ブランチとプレビュー

- 機能ブランチ → `develop` → `main` の流れ。`develop` にマージすると、Cloudflare Access の受付の後ろに確認用のプレビューが上がる（`.github/workflows/preview.yml`）
- 本番に出すときは `develop` から `main` への PR をマージする（`deploy.yml`）
- `develop` ができるまでの最初の PR だけは `main` に向ける
- PR は依頼者の指示があったときだけ作る

## 声と音

- 声は依頼者の耳で決める。試聴ページ（`voicegen review`）を Artifact で見せ、承認を受けた声だけをコミットする。直した声も同じ
- 魚の名前を変えたり魚を足したりしたら、声も作り直す（食い違いは `src/audio/voice-files.test.ts` が見る）。作り方は docs/development.md「魚の名前の声」
- 音は `src/audio/context.ts` の出口を使う。`new Audio()` は使わない（触れていない瞬間の再生が iPhone で止められることがあるため）
- `voice-asset-forge/` は forge の写し。直したら `UPSTREAM.md` の「forge に戻す候補」に 1 行足す

## 絵

- `pixel-asset-forge/` は forge の写し（`UPSTREAM.md` に写した commit がある）。直したら `UPSTREAM.md` の「forge に戻す候補」に 1 行足す
- 場所を足すときは、`src/render/area-marks.ts` にも印を足す
- 歩く画面は本番の絵。どの絵を使うかは、マスに敷く絵が `src/render/tile-art.ts`、木・葦・家などマスからはみ出す物が `src/render/stand-art.ts`（どちらも、まわりのマスで決まる純粋な関数）。描くのは `src/render/placeholder.ts` の `groundPainter`・`drawStand`。PNG が読めないマスは仮の色で描く。作り方は docs/development.md「タイルの絵」
- 木や家の後ろに立った人は透かさない（依頼者が決めた）。家を置く・動かすときは、`src/data/world.json` の `H` を 4×2 マスの四角にする（みなと・さんごのうみ の船の `B` は 3×4、おき と しんかい の船は `B` で 4×8 の `d` を囲む 6×10）
- 主人公は本番の絵（男の子・女の子の 2 種）。どのコマを使うかは `src/render/player-frame.ts`、描くのは `placeholder.ts` の `drawPlayer`・`drawPlayerReel`（PNG が無ければ仮の絵）。作り方は docs/development.md「主人公の絵」。見本のイラストと生成の道具の写しは `illust-asset-forge/`（`UPSTREAM.md` に写した commit がある）
- 釣る画面の背景は `src/render/reel-bg.ts` が描く。地形は `src/data/shores.ts` の数字で、直したら `src/world/shore.test.ts` を通す。置く部品は `src/data/shore-decor.ts`。作り方は docs/development.md「釣る画面の背景」
- 頼む人（10 人、正面の 2 コマ）と橋の大工（木づちを振る 2 コマと、歩く 4 向き × 4 コマも）は本番の絵。描くのは `placeholder.ts` の `drawPerson`（PNG が無ければ仮の絵）。主人公・木・家との描く順は `src/render/person-frame.ts`。作り方は docs/development.md「頼む人の絵」
- 会話の立ち絵は `assets/illust/`（`illust-asset-forge` の書き出しのコピー）。文字の層に描くのはドット絵の層だと荒れるためで、文字の層は手前に貼られるので吹き出しの上端で切る（`src/render/talk-view.ts` の `drawPortraits`）。作り方は docs/development.md「会話の立ち絵」
- 魚も 92 種とも本番の絵。描くのは `placeholder.ts` の `drawFish`（PNG が無ければ仮の絵。魚を足したときも、絵ができるまで仮の絵で出る）。モクズガニは図鑑だけ正面の絵（`assets/fish-zukan/`）。作り方は docs/development.md「魚の絵」
