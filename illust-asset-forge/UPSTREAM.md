# UPSTREAM

このフォルダは illust-asset-forge のコピーで、このゲーム専用に自由に直してよい。

- コピー元: https://github.com/akabee0161/illust-asset-forge.git
- commit: b7779c8
- コピーした日: 2026-12-20

forge 本体も並行して開発が続く。forge の改善をこちらへ取り込む仕組みは無く、要るものはその都度手で持ってくる。

## forge に戻す候補

ここでエンジン・規約・道具を直したら、何を・なぜ直したかを1行足す。

（まだ無い）

## このゲームだけの変更

コピーしたあとにこのゲームのために直したこと。forge 本体には戻さない。

- `src/artgen/modal_app.py`: Modal のアプリ名とボリューム名を `big-fish-journey-illust`・`big-fish-journey-illust-models` にした
- `notebooks/run.ipynb`: 準備のセルの 4 つの変数を、このゲームの値にした（`REPO_URL` = big-fish-journey、`REPO_BRANCH` = `develop`、`SUBDIR` = `illust-asset-forge`、`DRIVE_DIR` = `/content/drive/MyDrive/big-fish-journey-illust`）
- `tests/test_notebook.py`: 既定値のテストを、このゲームの値に合わせた
- `tests/test_repo_configs.py`: 見本 4 人だけを前提にしたテスト 1 件を、見本 4 人が含まれることだけを見る形にした（`characters/` に `player_boy`・`player_girl` が増えたため）
- `characters/player_boy/`・`characters/player_girl/`: 主人公の設定と、採用した顔・全身絵（ドット絵の見本）

## ゲームの開発が終わったら

上の候補と、このフォルダを足したコミットからの差分を材料に、forge の issue を出す。
