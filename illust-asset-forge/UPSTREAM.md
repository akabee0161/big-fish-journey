# UPSTREAM

このフォルダは illust-asset-forge のコピーで、このゲーム専用に自由に直してよい。

- コピー元: https://github.com/akabee0161/illust-asset-forge.git
- commit: b7779c8
- コピーした日: 2026-12-20

forge 本体も並行して開発が続く。forge の改善をこちらへ取り込む仕組みは無く、要るものはその都度手で持ってくる。

## forge に戻す候補

ここでエンジン・規約・道具を直したら、何を・なぜ直したかを1行足す。

（このゲームでは直していない、レビューで出た指摘。元のリポジトリで扱うかを、ゲームの開発が終わったあとに決める。2026-12-20）
- README の初期設定の直後の手順（`python -m artgen.export <id>` など）が、仮想環境を有効化せずに通常の Python で動かす書き方になっている。`.venv/bin/python -m ...` に揃えるか、有効化を前提に明記する（節 4・節 11・CLAUDE.md も同じ）
- Modal の取り込み（`cloud install`）が、Colab と共有する原画の版を確定時に照合しない。Colab の取り込みが先に完了していると、Modal の再開が古い全身絵ごと原画を置き換えうる
- Modal の取り込みで、原画の確定と `local/installed` の更新が別々で、間で止まると再試行が古い採用を未処理と判定する。確定済みの取り込みを識別して再開できるようにする
- 切り出しの承認ページ（`cutout_review`）が、入力の記録だけを照合し、表示する成果物そのものの鮮度を確かめない。書き出しと承認で同じ確定済みの成果物一式を参照する

## このゲームだけの変更

コピーしたあとにこのゲームのために直したこと。forge 本体には戻さない。

- `src/artgen/modal_app.py`: Modal のアプリ名とボリューム名を `big-fish-journey-illust`・`big-fish-journey-illust-models` にした
- `notebooks/run.ipynb`: 準備のセルの 4 つの変数を、このゲームの値にした（`REPO_URL` = big-fish-journey、`REPO_BRANCH` = `develop`、`SUBDIR` = `illust-asset-forge`、`DRIVE_DIR` = `/content/drive/MyDrive/big-fish-journey-illust`）
- `tests/test_notebook.py`: 既定値のテストを、このゲームの値に合わせた
- `tests/test_repo_configs.py`: 見本 4 人だけを前提にしたテスト 1 件を、見本 4 人が含まれることだけを見る形にした（`characters/` に `player_boy`・`player_girl` が増えたため）
- `characters/player_boy/`・`characters/player_girl/`: 主人公の設定と、採用した顔・全身絵（ドット絵の見本）
- `cutouts` に `restore`（マスクが落とした所を戻す多角形）を足した（`config.py`・`cutout.py`・`export.py`・README 11 章）。白い虫とり網の袋と細い杖が背景として落ちたため

## ゲームの開発が終わったら

上の候補と、このフォルダを足したコミットからの差分を材料に、forge の issue を出す。
