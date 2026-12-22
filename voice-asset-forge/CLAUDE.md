# voice-asset-forge

使い方と書式は `README.md`。ここは Claude の決まり。

## 声

- 声は人の耳で決める。Claude は試聴ページ（`review`）を Artifact で見せ、依頼者の承認を受けてから使う。直した声も同じ
- 直しは矢印（Engine の既定からの差）で受ける。受けた矢印は `pitch` に書き、ほかの方法で高さを変えない
- 読みの検査で止まったら、検査をゆるめず `reading` を書く

## 入れないもの

- forge（このリポジトリ）には、どのゲームの名前・文も入れない（`docs/` と `HANDOVER.md` は除く）。見本は、どのゲームのものでもない単語にする
- WAV はコミットしない

## Engine

- 先に `http://127.0.0.1:50021/version` を確かめる。別のセッションが動かしていれば、それを使い、止めない。止めてよいのは自分が起動したものだけ

## 開発

- テスト: `.venv/bin/pytest -q`（Engine が無くても通る）
- 実行時の依存は標準ライブラリだけ
- コミットは Conventional Commits と日本語
- `docs/superpowers/` は作成時点のログ。今の状態の正典は `README.md` と `CLAUDE.md`
