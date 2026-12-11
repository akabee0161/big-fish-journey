# big-fish-journey 引き継ぎ

## 進捗
作業: 釣りゲームの企画と初版
工程:
1. 設計（完了）
2. 仕組み（仮の魚と仮の絵） ← 今ここ
3. 魚の表
4. 本番の絵と声
5. 公開
段階: 実装（13 タスク中 12）
次にやること:
- 最終レビューの Minor（ISSUES 相当）は台帳 `.superpowers/sdd/` の `minor (deferred)` に記録。直す時期は依頼者に聞く
- Task 13（GitHub のリポジトリ・秘密の値・最初の PR・プレビュー）を、依頼者に確かめてから進める

## メモ

- 設計書: `docs/superpowers/specs/2026-12-09-big-fish-journey-design.md`（依頼者が承認済み、2026-12-09）
- 実装計画（仕組み）: `docs/superpowers/plans/2026-12-10-big-fish-journey-mechanics.md`
- 今の状態・操作・規則は README.md が正典。計画の Task 1〜12 は `feat/mechanics` ブランチ（未 push）に実装済み。`main` には Task 1（土台と最初の画面）だけ
- 台帳は `.superpowers/sdd/`（git 管理外）。Task 13 は外へ出る操作（GitHub・秘密の値・マージ）なので、依頼者の合図を待つ
- 仮の絵・仮の魚 26 種類・声なし。次の「魚の表」の工程で `src/data/fish.json` を差し替える（`AREAS` の頼む魚 `wantFishId` も合わせる）
- 糸の張りの数値（`src/game/reel.ts` の定数）は初期値。遊んで直す。魚の `reelSpeed` は 0.8 以上をテストで固定している。保証するのは「暴れていないとき、押し続けても張りが 1 に届く前に釣れる」まで。暴れている間も押し続けると切れる（コイは 0.8 でも切れうる）
- 設計書の工程の番号（0〜4）と、上の進捗の番号（1〜5）はずれている。名前で読む
