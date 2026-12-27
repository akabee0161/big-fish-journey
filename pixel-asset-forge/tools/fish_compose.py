#!/usr/bin/env python3
"""魚の部品を重ねて、fish のコマ（4 コマか 12 コマ × 口 2 通り）を組む。

    tools/fish_compose.py compose/fish/koi.json             # assets/fish/koi/koi_{c,o}{1-4}.txt に書く
    tools/fish_compose.py compose/fish/koi.json --check     # 書いてあるコマが部品から組んだものと同じか（違えば終了 1）
    tools/fish_compose.py compose/fish/koi.json --out /tmp/koi

部品は assets/part/fish/<魚の ID>/<部品>.txt。どれも魚と同じ大きさ（32x16・24x24・48x24・80x40 のどれか）の fish グリッドで、
単品として完全に描く（types/fish/SPEC.md の「部品から魚を作る手順」）。組んだコマは道具が書き、手で直さない。

設定（compose/fish/<魚の ID>.json）の形:

    {"fish": "koi",
     "order": ["body", "dorsal", "anal", "pectoral", "tail", "eye", "mouth"],
     "frames": {"1": {"tail": "tail_A", "pectoral": "pectoral_mid"}, ...},
     "mouth": "mouth"}

- order は奥→手前の欄の並び。先頭は body。欄の名前がそのまま部品の名前になる（body → body.txt）
- frames はコマの番号（"1"〜"4" か "1"〜"12" の過不足ない組）ごとに、変わる欄の部品の名前。どのコマも同じ欄を書く
- mouth は口の部品。口を閉じるコマ c<番号> には重ねず、伸ばすコマ o<番号> には order の位置に重ねる
- 口を開くと頭の輪郭まで変わる魚は、mouth を「コマの番号: 口を開いた体の部品の名前」にする（重ねる方法では、体の画素を
  透明に戻せないため）。書いたコマの o<番号> は body をその部品に差し替え、書いていないコマは口を閉じたまま。
  このとき order に mouth は書かない:  "mouth": {"6": "body_small", "7": "body_max"}
  口を開くと目など、ほかの部品も動く魚は、部品の名前の代わりに「欄: 部品の名前」を書く（body は必ず書く）:
  "mouth": {"7": {"body": "body_max", "eye": "eye_up"}}
- 口を動かさない魚は "mouth": null（order に mouth は書かない）。o<番号> は c<番号> と同じ絵になる

重ねる計算は tools/compose.py の compose_frame（体の上に、すべて手前へ重ねる）。
設定の誤り・無い部品は、1 枚も書かずに終了 2 で止まる。
書き出し先に残った、設定に無い番号のコマ（12 コマから 4 コマに減らしたときの 5 コマ目からなど）は、書くときに消す。
--check では「余り」として終了 1。残すと、シート（tools/fish_sheet.py）が古いコマも並べるため。
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from compose import ComposeError, Layer, compose_frame, render_text  # noqa: E402
from gridfile import REPO_ROOT, GridError, parse  # noqa: E402

CONFIG_KEYS = {"fish", "order", "frames", "mouth"}
BODY = "body"
MOUTH_SLOT = "mouth"
MOUTHS = ("c", "o")  # 口を閉じる・伸ばす
# types/fish/SPEC.md「コマの表」。シート（tools/fish_sheet.py）の列の数と同じ
FRAME_SETS = tuple(tuple(str(n) for n in range(1, count + 1)) for count in (4, 12))


@dataclass(frozen=True)
class FishConfig:
    fish: str
    order: tuple[str, ...]
    frames: dict[str, dict[str, str]]
    mouth: str | None  # 重ねる口の部品（体を差し替える魚・口を動かさない魚は None）
    open_parts: dict[str, dict[str, str]]  # コマの番号 → 口を開くときに差し替える「欄: 部品」（口を重ねる魚は空）
    parts_dir: Path
    name: str  # 設定ファイルの名前（コマの注記に書く）


def load_config(path: Path, root: Path = REPO_ROOT) -> FishConfig:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise ComposeError(f"{path}: 読めない: {exc}") from None
    if not isinstance(data, dict):
        raise ComposeError(f"{path.name}: オブジェクトである必要があります")
    if set(data) != CONFIG_KEYS:
        missing, extra = CONFIG_KEYS - set(data), set(data) - CONFIG_KEYS
        raise ComposeError(f"{path.name}: キーが違う（無い: {sorted(missing)}、知らない: {sorted(extra)}）")

    fish, order, frames, mouth = data["fish"], data["order"], data["frames"], data["mouth"]
    if not isinstance(fish, str) or not fish:
        raise ComposeError(f"{path.name}: fish は魚の ID（空でない文字列）")
    if not isinstance(order, list) or not all(isinstance(s, str) and s for s in order) or len(set(order)) != len(order):
        raise ComposeError(f"{path.name}: order は重ならない欄の名前の並び")
    if not order or order[0] != BODY:
        raise ComposeError(f"{path.name}: order の先頭は {BODY}")
    if mouth is None:
        if MOUTH_SLOT in order:
            raise ComposeError(f"{path.name}: 口を動かさない魚（mouth が null）は、order に {MOUTH_SLOT} を書かない")
    elif isinstance(mouth, dict):
        mouth = {number: {BODY: value} if isinstance(value, str) else value for number, value in mouth.items()}
        if not mouth or not all(isinstance(slots, dict) and BODY in slots and all(isinstance(v, str) and v for v in slots.values())
                                for slots in mouth.values()):
            raise ComposeError(f"{path.name}: mouth は「コマの番号: 口を開いた体の部品の名前」か「コマの番号: 欄と部品の名前（{BODY} は必ず）」で 1 つ以上")
        if MOUTH_SLOT in order:
            raise ComposeError(f"{path.name}: 体を差し替える魚は、order に {MOUTH_SLOT} を書かない")
        unknown = {slot for slots in mouth.values() for slot in slots} - set(order)
        if unknown:
            raise ComposeError(f"{path.name}: mouth の欄 {sorted(unknown)} が order に無い")
    elif not isinstance(mouth, str) or not mouth:
        raise ComposeError(f"{path.name}: mouth は口の部品の名前か、コマごとの体の部品の名前か、null（口を動かさない）")
    elif MOUTH_SLOT not in order:
        raise ComposeError(f"{path.name}: order に {MOUTH_SLOT} が無い（口を重ねる位置が決まらない）")
    if not isinstance(frames, dict) or not frames:
        raise ComposeError(f"{path.name}: frames はコマの番号をキーにしたオブジェクト")
    if set(frames) not in [set(numbers) for numbers in FRAME_SETS]:
        ranges = " か ".join(f"1〜{len(numbers)}" for numbers in FRAME_SETS)
        raise ComposeError(f"{path.name}: frames のコマの番号は {ranges} の過不足ない組（今は {'・'.join(sorted(frames))}）")
    if isinstance(mouth, dict) and not set(mouth) <= set(frames):
        raise ComposeError(f"{path.name}: mouth に無いコマの番号がある: {'・'.join(sorted(set(mouth) - set(frames)))}")

    varying: set[str] | None = None
    for number, slots in frames.items():
        if not isinstance(slots, dict) or not all(isinstance(v, str) and v for v in slots.values()):
            raise ComposeError(f"{path.name}: コマ {number} は「欄: 部品の名前」のオブジェクト")
        unknown = set(slots) - set(order)
        if unknown or BODY in slots or MOUTH_SLOT in slots:
            raise ComposeError(f"{path.name}: コマ {number} の欄 {sorted(unknown | ({BODY, MOUTH_SLOT} & set(slots)))} は変えられない欄か、order に無い")
        if varying is None:
            varying = set(slots)
        elif set(slots) != varying:
            raise ComposeError(f"{path.name}: コマ {number} の欄 {sorted(slots)} がほかのコマ {sorted(varying)} と違う")

    return FishConfig(fish, tuple(order), {str(k): dict(v) for k, v in frames.items()},
                      None if isinstance(mouth, dict) else mouth, {k: dict(v) for k, v in mouth.items()} if isinstance(mouth, dict) else {},
                      root / "assets" / "part" / "fish" / fish, path.name)


def _part_names(config: FishConfig, number: str, with_mouth: bool) -> list[str]:
    names = []
    opened = config.open_parts.get(number, {}) if with_mouth else {}
    for slot in config.order:
        if slot == MOUTH_SLOT:
            if with_mouth:
                names.append(config.mouth)
        elif slot in opened:
            names.append(opened[slot])
        else:
            names.append(config.frames[number].get(slot, slot))
    return names


def compose(config: FishConfig) -> dict[str, str]:
    """コマの名前（c1〜・o1〜）→ グリッドの文字列。無い部品があれば 1 枚も組まずに ComposeError。"""
    wanted = {name for number in config.frames for with_mouth in (False, True)
              for name in _part_names(config, number, with_mouth)}
    missing = sorted(name for name in wanted if not (config.parts_dir / f"{name}.txt").exists())
    if missing:
        raise ComposeError(f"{config.name}: 部品が無い: {', '.join(missing)}（{config.parts_dir}）")
    grids = {name: parse(config.parts_dir / f"{name}.txt") for name in wanted}

    frames: dict[str, str] = {}
    for mouth in MOUTHS:
        for number in config.frames:
            body, *rest = _part_names(config, number, mouth == "o")
            layers = [(grids[name], Layer(grids[name].path, "front")) for name in rest]
            rows, groups = compose_frame(grids[body], layers)
            note = f"{config.name} のコマ {mouth}{number} を fish_compose.py で組んだ（手で直さない）"
            frames[f"{mouth}{number}"] = render_text(grids[body], rows, groups, note)
    return frames


def leftovers(out: Path, fish: str, frames: dict[str, str]) -> list[Path]:
    """書き出し先にある、この設定が作らないコマ（<魚の ID>_c5.txt など）。"""
    pattern = re.compile(rf"{re.escape(fish)}_([{''.join(MOUTHS)}]\d+)\.txt")
    found = [(pattern.fullmatch(path.name), path) for path in sorted(out.glob("*.txt"))]
    return [path for match, path in found if match and match[1] not in frames]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("config", type=Path, help="compose/fish/<魚の ID>.json")
    parser.add_argument("--out", type=Path, help="書き出し先（省略時は assets/fish/<魚の ID>/）")
    parser.add_argument("--check", action="store_true", help="書かずに、書いてあるコマと同じかだけ確かめる")
    parser.add_argument("--root", type=Path, default=REPO_ROOT, help=argparse.SUPPRESS)  # テスト用
    args = parser.parse_args(argv)

    try:
        config = load_config(args.config, args.root)
        frames = compose(config)
    except (ComposeError, GridError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2

    out = args.out or args.root / "assets" / "fish" / config.fish
    differ = 0
    for name, text in frames.items():
        target = out / f"{config.fish}_{name}.txt"
        if args.check:
            current = target.read_text(encoding="utf-8") if target.exists() else None
            if current != text:
                print(f"差あり {target.stem}（{target}）")
                differ += 1
        else:
            out.mkdir(parents=True, exist_ok=True)
            target.write_text(text, encoding="utf-8")
            print(f"書いた {target}")
    for path in leftovers(out, config.fish, frames):
        if args.check:
            print(f"余り {path.stem}（{path}）")
            differ += 1
        else:
            path.unlink()
            print(f"消した {path}")
    return 1 if differ else 0


if __name__ == "__main__":
    raise SystemExit(main())
