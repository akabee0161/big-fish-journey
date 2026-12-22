"""命令: python -m voicegen <speakers|build|review> [セット]"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .build import build
from .engine import Engine
from .errors import VoiceError
from .review import review_html
from .voiceset import load_voice_set


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m voicegen", description="声のセットから VOICEVOX の声を作る")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("speakers", help="話者の一覧を出す")
    commands.add_parser("build", help="声を作る").add_argument("set", type=Path)
    review = commands.add_parser("review", help="試聴ページを作る")
    review.add_argument("set", type=Path)
    review.add_argument("--out", type=Path, help="既定は local/<セットの名前>-review.html")
    review.add_argument("--only", help="この id だけ（カンマ区切り）")
    args = parser.parse_args(argv)
    try:
        if args.command == "speakers":
            for speaker in Engine.from_env().speakers():
                styles = ", ".join(f"{style['name']}={style['id']}" for style in speaker["styles"])
                print(f"{speaker['name']}: {styles}")
        elif args.command == "review":
            only = [i.strip() for i in args.only.split(",") if i.strip()] if args.only else None
            html = review_html(load_voice_set(args.set), only)
            out = args.out or Path("local") / f"{args.set.stem}-review.html"
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(html, encoding="utf-8")
            print(f"作った: {out}")
        else:
            result = build(load_voice_set(args.set), Engine.from_env())
            for path in result.written:
                print(f"作った: {path}")
            for path in result.removed:
                print(f"消した: {path}")
            print(f"作った {len(result.written)} 個、作り直さなかった {result.kept} 個、消した {len(result.removed)} 個")
    except (VoiceError, OSError) as e:
        print(f"止まった: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
