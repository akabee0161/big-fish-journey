#!/usr/bin/env python3
"""魚の動画から、絵の動きの手本になる資料を作る（2026-12-23）。手順は types/fish/MOTION.md。

    tools/fish_motion.py search bluegill
    tools/fish_motion.py fetch raigyo swim https://commons.wikimedia.org/wiki/File:X.ogv --name ライギョ --species "Channa argus"
    tools/fish_motion.py frames raigyo swim [--start 秒] [--seconds 秒]
    tools/fish_motion.py sheet raigyo swim [--from 1 --to 500 --step 25 --cols 7 --width 280 --box 左,上,右,下]
    tools/fish_motion.py page raigyo

search Pixabay で動画を探し、縮小画像を並べた一覧を作る（キーが要る。同じ語の結果は 24 時間使い回す）
fetch  動画を保存し、出どころ・利用条件・ハッシュを記録に書く（Wikimedia Commons・Zenodo・Pixabay）。
       ハッシュは公開元のものと照らす。Pixabay は公開元が出していないので、初めに保存した中身のものを記録し、次から照らす
frames 動画を 1 コマずつの画像に分ける（ffmpeg が要る。環境変数 FFMPEG、PATH、imageio-ffmpeg の順に探す）
sheet  コマを並べた一覧を作る。左上の数字はコマの番号と秒
page   記録に書いた読み取りから、実際の速さで再生できる資料のページを作る

記録（コミットする）: motion/fish/<魚の ID>.json。動画・コマ・一覧・ページ（コミットしない）: build/motion/fish/<魚の ID>/。
終了コード: 0 できた、2 できない（理由を標準エラーに出す）。
"""
from __future__ import annotations

import argparse
import base64
import contextlib
import fcntl
import hashlib
import html
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import quote, unquote, urlencode, urlsplit

from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parent.parent
RECORDS = REPO_ROOT / "motion" / "fish"
WORK = REPO_ROOT / "build" / "motion" / "fish"
SEARCH = REPO_ROOT / "build" / "motion" / "search"
KEY_FILE = Path.home() / ".config" / "fish-motion" / "pixabay.key"

HOSTS = {"commons.wikimedia.org", "upload.wikimedia.org", "zenodo.org", "pixabay.com", "cdn.pixabay.com"}
CACHE_SECONDS = 24 * 60 * 60  # Pixabay の決まり: 検索の結果は 24 時間使い回す
MAX_BYTES = 200 * 1024 * 1024
MAX_FRAMES = 3000
SUFFIXES = {".webm", ".ogv", ".mp4", ".mov", ".mpg", ".mpeg", ".avi"}
PAGE_WIDTH = 560  # ページで再生する絵の幅
STILL_WIDTH = 300


class MotionError(Exception):
    """人に見せる理由の付いた失敗。"""


# --- 通信 ---

def shown(text: str) -> str:
    """人に見せる URL とエラー文。キーを伏せる。"""
    return re.sub(r"([?&]key=)[^&\s'\"]*", r"\1***", text)


def check_host(url: str) -> None:
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.hostname not in HOSTS:
        raise MotionError(f"知らない場所: {shown(url)}")


class CheckedRedirect(urllib.request.HTTPRedirectHandler):
    """転送先へつなぐ前に、知っている場所かを確かめる。"""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_host(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


OPENER = urllib.request.build_opener(CheckedRedirect)


def get_bytes(url: str, limit: int = MAX_BYTES) -> bytes:
    check_host(url)
    request = urllib.request.Request(url, headers={"User-Agent": "fish-motion/1.0"})
    try:
        with OPENER.open(request, timeout=60) as response:
            body = response.read(limit + 1)
    except (urllib.error.URLError, TimeoutError) as error:
        raise MotionError(f"取れない: {shown(url)}（{shown(str(error))}）") from error
    if len(body) > limit:
        raise MotionError(f"大きすぎる（上限 {limit // 1024 // 1024}MB）: {shown(url)}")
    return body


def get_json(url: str) -> dict:
    try:
        data = json.loads(get_bytes(url, 5 * 1024 * 1024))
    except ValueError as error:
        raise MotionError(f"答えが JSON でない: {shown(url)}") from error
    if not isinstance(data, dict):
        raise MotionError(f"答えの形が思っていたものと違う: {shown(url)}")
    return data


# --- 出どころ ---

def plain(text: str) -> str:
    return html.unescape(re.sub(r"<[^>]*>", "", text)).strip()


def check_license(name: str, page: str) -> str:
    if not name or re.search(r"\b(nc|nd)\b", name, re.I):
        raise MotionError(f"利用条件が使えない（{name or '書かれていない'}）: {page}")
    return name


def pixabay_number(page: str) -> str | None:
    """Pixabay の動画のページなら、その番号。番号の前の言葉は、同じ動画でも違うことがある。"""
    parts = urlsplit(page)
    if parts.scheme != "https" or parts.hostname != "pixabay.com":
        return None
    found = re.fullmatch(r"/videos/(?:[^/]*-)?(\d+)/?", unquote(parts.path))
    return found[1] if found else None


def resolve(page: str) -> dict:
    """動画のページの URL から、ファイルの場所・ハッシュ・作者・利用条件を調べる。"""
    parts = urlsplit(page)
    path = unquote(parts.path)
    commons = re.fullmatch(r"/wiki/File:(.+)", path)
    zenodo = re.fullmatch(r"/records?/(\d+)/files/(.+)", path)
    if parts.scheme == "https" and parts.hostname == "commons.wikimedia.org" and commons:
        return _commons(page, commons[1].replace("_", " "))
    if parts.scheme == "https" and parts.hostname == "zenodo.org" and zenodo:
        return _zenodo(page, zenodo[1], zenodo[2])
    if number := pixabay_number(page):
        return _pixabay(page, number)
    raise MotionError("使えるのは https://commons.wikimedia.org/wiki/File:… と https://zenodo.org/records/<番号>/files/… と "
                      "https://pixabay.com/videos/…-<番号>/ だけ: " + page)


def _commons(page: str, title: str) -> dict:
    data = get_json("https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&prop=videoinfo"
                    "&viprop=url%7Csize%7Csha1%7Cextmetadata&titles=" + quote("File:" + title, safe=""))
    try:
        info = data["query"]["pages"][0]["videoinfo"][0]
        meta = info["extmetadata"]
        return {"page": page, "title": title, "author": plain(meta.get("Artist", {}).get("value", "")) or "不明",
                "license": check_license(plain(meta.get("LicenseShortName", {}).get("value", "")), page),
                "hash": "sha1:" + info["sha1"], "file": info["url"]}
    except (KeyError, IndexError) as error:
        raise MotionError(f"ファイルが見つからない: {page}") from error


def _zenodo(page: str, record: str, name: str) -> dict:
    data = get_json(f"https://zenodo.org/api/records/{record}")
    files = {f["key"]: f for f in data.get("files", [])}
    if name not in files:
        raise MotionError(f"そのファイルが無い: {name}。あるのは {', '.join(files) or '無し'}")
    meta = data["metadata"]
    return {"page": page, "title": f"{meta['title']}（{name}）",
            "author": " / ".join(c["name"] for c in meta.get("creators", [])) or "不明",
            "license": check_license((meta.get("license") or {}).get("id", ""), page),
            "hash": files[name]["checksum"], "file": files[name]["links"]["self"]}


def pixabay_api(**query) -> dict:
    key = os.environ.get("PIXABAY_KEY", "").strip()
    if not key and KEY_FILE.is_file():
        key = KEY_FILE.read_text(encoding="utf-8").strip()
    if not key:
        raise MotionError(f"Pixabay のキーが無い。{KEY_FILE} に書くか、環境変数 PIXABAY_KEY に入れる（types/fish/MOTION.md）")
    data = get_json("https://pixabay.com/api/videos/?" + urlencode({"key": key, **query}))
    if not isinstance(data.get("hits"), list):
        raise MotionError("Pixabay の答えに hits が無い")
    return data


def _pixabay(page: str, number: str) -> dict:
    hits = [h for h in pixabay_api(id=number)["hits"] if str(h["id"]) == number]
    if not hits:
        raise MotionError(f"動画が見つからない: {page}")
    return {"page": hits[0]["pageURL"], "title": hits[0]["tags"], "author": hits[0]["user"],
            "license": "Pixabay Content License", "file": hits[0]["videos"]["small"]["url"]}


# --- search ---

def search_hits(words: str) -> tuple[list[dict], Path]:
    """検索の結果。24 時間以内に同じ語で調べていれば、保存したものを使う。"""
    slug = re.sub(r"[^a-z0-9]+", "_", words.lower()).strip("_")[:40] + "_" + hashlib.sha256(words.encode()).hexdigest()[:8]
    path = SEARCH / f"{slug}.json"
    if path.exists() and time.time() - path.stat().st_mtime < CACHE_SECONDS:
        return json.loads(path.read_text(encoding="utf-8")), path
    data = pixabay_api(q=words, video_type="film", per_page=24)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data["hits"], ensure_ascii=False), encoding="utf-8")
    return data["hits"], path


def cmd_search(args) -> None:
    words = " ".join(args.words)
    if not words.strip() or len(words) > 100:
        raise MotionError("検索の語は 1〜100 文字")
    hits, path = search_hits(words)
    if not hits:
        print(f"Pixabay に「{words}」の動画は無い")
        return
    out = path.with_suffix(".png")
    if not out.exists() or out.stat().st_mtime < path.stat().st_mtime:
        images = []
        for i, hit in enumerate(hits, 1):
            with Image.open(io.BytesIO(get_bytes(hit["videos"]["tiny"]["thumbnail"], 5 * 1024 * 1024))) as opened:
                image = opened.convert("RGB")
            image.thumbnail((320, 180))
            ImageDraw.Draw(image).text((4, 2), str(i), fill="yellow", stroke_width=2, stroke_fill="black", font_size=22)
            images.append(image)
        tile(images, 6, 320, 180).save(out)
    for i, hit in enumerate(hits, 1):
        print(f"{i}. {hit['duration']}秒 {hit['pageURL']} | {hit['tags']} | {hit['user']}")
    print(f"{out}（{len(hits)} 本、Pixabay）")


# --- 記録 ---

def safe_name(text: str) -> str:
    if not re.fullmatch(r"[a-z0-9_]+", text):
        raise MotionError(f"ID と動画の名前は英小文字・数字・_ だけ: {text}")
    return text


def load_record(fid: str) -> dict | None:
    path = RECORDS / f"{fid}.json"
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except ValueError as error:
        raise MotionError(f"記録が JSON として読めない: {path}（{error}）") from error
    if not isinstance(data, dict):
        raise MotionError(f"記録の形が違う: {path}")
    return data


@contextlib.contextmanager
def record_lock(fid: str):
    """記録を読み直して書くまで、同じ魚のほかの処理を待たせる。"""
    folder = WORK / fid
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / ".lock").open("w") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        yield


def save_record(fid: str, data: dict) -> None:
    path = RECORDS / f"{fid}.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, indent=2)
    # 数字だけの並び（loop・box）と [番号, 説明] は 1 行にする
    text = re.sub(r"\[\s+(-?\d+(?:,\s+-?\d+)*)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m[1]) + "]", text)
    text = re.sub(r'\[\s+(\d+),\s+("(?:[^"\\]|\\.)*")\s+\]', r"[\1, \2]", text)
    # 書いている途中で失敗しても、手で書いた読み取りを失わないように、書き終えてから置き換える
    fresh = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    try:
        fresh.write_text(text + "\n", encoding="utf-8")
        os.replace(fresh, path)
    finally:
        fresh.unlink(missing_ok=True)


def record_and_video(fid: str, name: str) -> tuple[dict, dict]:
    data = load_record(fid)
    if data is None or name not in data.get("videos", {}):
        raise MotionError(f"先に fetch する: {fid} {name}")
    return data, data["videos"][name]


# --- fetch ---

def record_for_fetch(args) -> dict:
    data = load_record(args.id)
    if data is None:
        if not args.name:
            raise MotionError("初めての魚は --name（魚の名前）が要る")
        data = {"id": args.id, "name": args.name, "note": "", "videos": {}, "parts": [], "unread": []}
    return data


def check_same(old: dict | None, source: dict, name: str) -> None:
    if old and (old["page"] != source["page"] or old["hash"] != source.get("hash", old["hash"])):
        raise MotionError(f"記録にある動画と違う（別の動画なら、別の名前で fetch する）: {name}")


def cmd_fetch(args) -> None:
    folder = WORK / args.id / args.video
    old = record_for_fetch(args)["videos"].get(args.video)
    if old and "file" in old and pixabay_number(old["page"]) == pixabay_number(args.page):
        source = {k: old[k] for k in ("page", "title", "author", "license", "hash", "file")}  # Pixabay の 2 回目から。キーは要らない
    else:
        source = resolve(args.page)
    check_same(old, source, args.video)
    named = args.page if "hash" in source and "file" not in (old or {}) else source["file"]
    suffix = Path(unquote(urlsplit(named).path)).suffix.lower()
    if suffix not in SUFFIXES:
        raise MotionError(f"動画のファイルでない: {suffix or args.page}")
    body = get_bytes(source["file"])
    if "hash" not in source:
        source["hash"] = old["hash"] if old else "sha256:" + hashlib.sha256(body).hexdigest()
    if not source["hash"].startswith("sha256:"):
        del source["file"]  # ページから毎回調べられるので、記録に残さない
    kind, _, digest = source["hash"].partition(":")
    if kind not in ("sha1", "md5", "sha256") or hashlib.new(kind, body).hexdigest() != digest:
        raise MotionError("保存した中身が、ハッシュと合わない")
    if args.species:
        source["species"] = args.species
    if args.slow:
        source["slow"] = True
    path = folder / f"video{suffix}"
    with record_lock(args.id):
        data = record_for_fetch(args)  # 保存している間に、ほかの動画や読み取りが書き足されていることがある
        old = data["videos"].get(args.video)
        check_same(old, source, args.video)
        folder.mkdir(parents=True, exist_ok=True)
        for stale in folder.glob("video.*"):
            stale.unlink()
        path.write_bytes(body)
        data["videos"][args.video] = {**(old or {}), **source}
        save_record(args.id, data)
    print(f"{path}（{len(body) / 1024 / 1024:.1f}MB、{source['license']}、{source['author']}）")


# --- frames ---

def find_ffmpeg() -> Path:
    named = os.environ.get("FFMPEG")
    if named:
        if not Path(named).is_file():
            raise MotionError(f"FFMPEG の場所にファイルが無い: {named}")
        return Path(named).absolute()  # ./ffmpeg のままだと、PATH にある別の ffmpeg が動く
    found = shutil.which("ffmpeg")
    if found:
        return Path(found).absolute()
    try:
        import imageio_ffmpeg
    except ImportError:
        raise MotionError("ffmpeg が無い。環境変数 FFMPEG で場所を渡すか、imageio-ffmpeg を入れる（types/fish/MOTION.md）") from None
    return Path(imageio_ffmpeg.get_ffmpeg_exe())


def ffmpeg_env(exe: Path) -> dict[str, str]:
    """共有ライブラリが隣にある ffmpeg（Remotion に付いているもの）は、隣を見るようにする。"""
    env = dict(os.environ)
    if (exe.parent / "libavcodec.so").exists():
        env["LD_LIBRARY_PATH"] = str(exe.parent)
    return env


def fps_of(report: str) -> float:
    for line in report.splitlines():
        if "Video:" in line and (m := re.search(r"([\d.]+) fps", line) or re.search(r"([\d.]+) tbr", line)):
            value = float(m[1])
            return int(value) if value.is_integer() else value
    raise MotionError("動画の 1 秒あたりのコマ数が読めない")


def cmd_frames(args) -> None:
    _, video = record_and_video(args.id, args.video)
    folder = WORK / args.id / args.video
    movies = sorted(folder.glob("video.*"))
    if not movies:
        raise MotionError(f"動画が手元に無い。もう一度 fetch する: {video['page']}")
    exe = find_ffmpeg()
    env = ffmpeg_env(exe)
    fps = fps_of(subprocess.run([str(exe), "-hide_banner", "-i", str(movies[0])], env=env, capture_output=True,
                                text=True, errors="replace", timeout=60).stderr)
    # 何も指定しなければ、記録にある範囲をもう一度作る（番号が記録と合うように）
    start = args.start if args.start is not None else video.get("start", 0)
    seconds = args.seconds if args.seconds is not None else (None if args.start is not None else video.get("seconds"))
    # 失敗したときに、新しいコマと古い記録が組にならないように、別の場所で作り終えてから入れ替える
    with tempfile.TemporaryDirectory(dir=folder, prefix="new-") as work:
        fresh = Path(work) / "frames"
        fresh.mkdir()
        count = extract(exe, env, movies[0], fresh, fps, start, seconds)
        with record_lock(args.id):
            data, latest = record_and_video(args.id, args.video)
            if latest["hash"] != video["hash"]:
                raise MotionError(f"コマに分けている間に、記録の動画が変わった: {args.video}")
            latest.update(fps=fps, start=start, frames=count)
            latest.pop("seconds", None)
            if seconds is not None:
                latest["seconds"] = seconds
            out, old = folder / "frames", Path(work) / "old"
            if out.exists():
                out.rename(old)
            fresh.rename(out)
            try:
                save_record(args.id, data)
            except BaseException:
                out.rename(fresh)
                if old.exists():
                    old.rename(out)
                raise
    print(f"{out}（{count} コマ、1 秒 {fps} コマ）")


def extract(exe: Path, env: dict[str, str], movie: Path, out: Path, fps: float, start: float, seconds: float | None) -> int:
    """動画の範囲を out の下の 00001.jpg〜 に分け、枚数を返す。"""
    command = [str(exe), "-hide_banner", "-v", "error", "-ss", str(start), "-i", str(movie)]
    if seconds is not None:
        command += ["-t", str(seconds)]
    command += ["-an", "-r", str(fps), "-frames:v", str(MAX_FRAMES + 1), "-q:v", "2", str(out / "%05d.jpg")]
    done = subprocess.run(command, env=env, capture_output=True, text=True, errors="replace", timeout=600)
    count = len(list(out.glob("*.jpg")))
    if done.returncode or not count:
        raise MotionError(f"コマに分けられない: {done.stderr.strip()[-500:]}")
    if count > MAX_FRAMES:
        raise MotionError(f"コマが {MAX_FRAMES} を超える。--start と --seconds で範囲を決める")
    return count


# --- sheet ---

def frame(fid: str, video: str, number: int, box, width: int) -> Image.Image:
    path = WORK / fid / video / "frames" / f"{number:05d}.jpg"
    if not path.exists():
        raise MotionError(f"コマが無い: {path}")
    with Image.open(path) as opened:
        image = opened.convert("RGB")
    if box is not None:
        left, top, right, bottom = box
        if not (0 <= left < right <= image.width and 0 <= top < bottom <= image.height):
            raise MotionError(f"切り抜き {list(box)} が絵（{image.width}x{image.height}）からはみ出す")
        image = image.crop((left, top, right, bottom))
    return image.resize((width, max(1, round(image.height * width / image.width))), Image.Resampling.LANCZOS)


def tile(images: list[Image.Image], cols: int, width: int, height: int, gap: int = 4) -> Image.Image:
    out = Image.new("RGB", (cols * (width + gap), -(-len(images) // cols) * (height + gap)), "white")
    for i, image in enumerate(images):
        out.paste(image, (i % cols * (width + gap), i // cols * (height + gap)))
    return out


def seconds_at(video: dict, number: int) -> float:
    return video.get("start", 0) + (number - 1) / video["fps"]


def cmd_sheet(args) -> None:
    _, video = record_and_video(args.id, args.video)
    if "fps" not in video:
        raise MotionError(f"先に frames を走らせる: {args.id} {args.video}")
    step = args.step or max(1, round(video["fps"]))
    numbers = range(args.first, min(args.last or video["frames"], video["frames"]) + 1, step)
    if not numbers:
        raise MotionError(f"その範囲にコマが無い（1〜{video['frames']}）")
    images = []
    for number in numbers:
        image = frame(args.id, args.video, number, args.box, args.width)
        ImageDraw.Draw(image).text((4, 2), f"{number} ({seconds_at(video, number):.2f}s)", fill="yellow",
                                   stroke_width=2, stroke_fill="black")
        images.append(image)
    sheet = tile(images, args.cols, args.width, images[0].height)
    out = args.out or WORK / args.id / args.video / "sheet.png"
    sheet.save(out)
    print(f"{out}（{len(images)} コマ、{sheet.width}x{sheet.height}）")


# --- page ---

STYLE = """:root{color-scheme:light dark;--bg:#f6f7f4;--fg:#1e2622;--sub:#58645d;--line:#cfd6d0}
@media(prefers-color-scheme:dark){:root{--bg:#151a18;--fg:#e4eae6;--sub:#9daaa2;--line:#35403a}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.7 system-ui,sans-serif}main{max-width:960px;margin:auto;padding:24px 16px 48px}
h1{font-size:1.5rem;margin:0 0 8px}h2{font-size:1.15rem;margin:36px 0 6px;border-top:1px solid var(--line);padding-top:20px}
p{margin:6px 0 12px;max-width:44em;overflow-wrap:anywhere}.sub{color:var(--sub);font-size:.9rem}img{max-width:100%;display:block;border-radius:4px}
.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:14px}figure{margin:0}figcaption{font-size:.88rem;margin-top:4px}
button{font:inherit;padding:6px 14px;margin:8px 8px 0 0;border:1px solid var(--line);border-radius:4px;background:transparent;color:inherit;cursor:pointer}"""

SCRIPT = """let t=0,last=performance.now(),on=true,rate=1;
const play=document.getElementById('play'),slow=document.getElementById('slow');
function tick(now){if(on)t+=(now-last)*rate;last=now;LOOPS.forEach((l,k)=>{const e=document.getElementById('loop'+k),i=Math.floor(t/l.ms)%l.frames.length;
if(e.dataset.i!=i){e.dataset.i=i;e.src=l.frames[i]}});requestAnimationFrame(tick)}
requestAnimationFrame(tick);
play.onclick=()=>{on=!on;play.textContent=on?'止める':'動かす'};
slow.onclick=()=>{rate=rate===1?.25:1;slow.textContent=rate===1?'4分の1の速さにする':'元の速さに戻す'};"""


def jpeg_uri(image: Image.Image) -> str:
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=80)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")


def build_page(data: dict) -> str:
    esc = lambda text: html.escape(str(text))  # noqa: E731
    fid, videos = data["id"], data["videos"]
    if not data["parts"] and not data["unread"]:
        raise MotionError("記録の parts と unread が空。読み取ったことを書いてから作る（types/fish/MOTION.md）")
    loops, sections, used = [], [], []
    for part in data["parts"]:
        name = part["video"]
        video = videos[name]
        if name not in used:
            used.append(name)
        first, last, step = part["loop"]
        frames = [jpeg_uri(frame(fid, name, n, part["box"], PAGE_WIDTH)) for n in range(first, last + 1, step)]
        if not frames:
            raise MotionError(f"loop にコマが無い: {part['name']} {part['loop']}")
        ms = step / video["fps"] * 1000
        slow = video.get("slow", False)
        if not isinstance(slow, bool):
            raise MotionError(f"slow は true か false: {name}")
        period = "1往復（スロー再生のため秒数は不明）" if slow else f"約{len(frames) * ms / 1000:.1f}秒で1往復"
        stills = "".join(
            f'<figure><img alt="{esc(text)}" src="{jpeg_uri(frame(fid, name, n, part.get("still_box", part["box"]), STILL_WIDTH))}">'
            f"<figcaption><b>{f'コマ {n}' if slow else f'{seconds_at(video, n):.2f}秒'}</b> {esc(text)}</figcaption></figure>" for n, text in part["stills"])
        sections.append(f"<h2>{esc(part['name'])}：{period}</h2><p>{esc(part['summary'])}</p>"
                        f'<img id="loop{len(loops)}" alt="{esc(data["name"])}の{esc(part["name"])}の動き" src="{frames[0]}">'
                        f'<div class="row">{stills}</div>')
        loops.append({"ms": ms, "frames": frames})
    sections += [f"<h2>{esc(u['name'])}：読めなかった</h2><p>{esc(u['reason'])}</p>" for u in data["unread"]]
    credits = "".join(
        f'<p class="sub">出典：“{esc(v["title"])}” {esc(v["author"])}（{esc(v["license"])}）。写っている種類：{esc(v.get("species", "不明"))}。'
        f"コマの切り出しと縮小をしている。<br>{esc(v['page'])}</p>" for v in (videos[n] for n in used))
    buttons = '<button id="play">止める</button><button id="slow">4分の1の速さにする</button>' if loops else ""
    script = f"<script>const LOOPS={json.dumps(loops)};\n{SCRIPT}</script>" if loops else ""
    return (f'<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f"<title>{esc(data['name'])}の動きの資料</title><style>{STYLE}</style></head><body><main>"
            f"<h1>{esc(data['name'])}の動きの資料</h1><p>{esc(data['note'])}</p>{buttons}{''.join(sections)}{credits}</main>{script}</body></html>\n")


def cmd_page(args) -> None:
    data = load_record(args.id)
    if data is None:
        raise MotionError(f"記録が無い: {RECORDS / (args.id + '.json')}")
    try:
        text = build_page(data)
    except KeyError as error:
        raise MotionError(f"記録に {error} が無い（書き方は types/fish/MOTION.md）") from error
    except (TypeError, ValueError) as error:
        raise MotionError(f"記録の形が違う: {error}（書き方は types/fish/MOTION.md）") from error
    out = WORK / args.id / "index.html"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(text, encoding="utf-8")
    print(f"{out}（{len(text) / 1024 / 1024:.1f}MB）")


# --- 入口 ---

def box_of(text: str) -> tuple[int, ...]:
    values = tuple(int(n) for n in text.split(","))
    if len(values) != 4:
        raise argparse.ArgumentTypeError("左,上,右,下 の 4 つの数")
    return values


def positive(text: str) -> int:
    if int(text) < 1:
        raise argparse.ArgumentTypeError("1 以上の数")
    return int(text)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest="command", required=True)

    def add(name, run, with_video=True):
        sub = commands.add_parser(name)
        sub.add_argument("id", help="魚の ID（src/data/fish.json の id）")
        if with_video:
            sub.add_argument("video", help="動画の名前（swim・mouth など）")
        sub.set_defaults(run=run)
        return sub

    search = commands.add_parser("search")
    search.add_argument("words", nargs="+", help="検索の語（英語の一般名か学名）")
    search.set_defaults(run=cmd_search)
    fetch = add("fetch", cmd_fetch)
    fetch.add_argument("page", help="動画のページの URL")
    fetch.add_argument("--name", help="魚の名前（初めての魚だけ）")
    fetch.add_argument("--species", help="動画に写っている種類の学名")
    fetch.add_argument("--slow", action="store_true", help="スロー再生の動画（ページに秒数を出さない）")
    frames = add("frames", cmd_frames)
    frames.add_argument("--start", type=float)
    frames.add_argument("--seconds", type=float)
    sheet = add("sheet", cmd_sheet)
    sheet.add_argument("--from", dest="first", type=positive, default=1)
    sheet.add_argument("--to", dest="last", type=positive)
    sheet.add_argument("--step", type=positive, help="何コマおきか（既定は 1 秒おき）")
    sheet.add_argument("--cols", type=positive, default=7)
    sheet.add_argument("--width", type=positive, default=280)
    sheet.add_argument("--box", type=box_of, help="切り抜き 左,上,右,下")
    sheet.add_argument("--out", type=Path)
    add("page", cmd_page, with_video=False)

    args = parser.parse_args(argv)
    try:
        if hasattr(args, "id"):
            safe_name(args.id)
        if hasattr(args, "video"):
            safe_name(args.video)
        args.run(args)
    except (MotionError, OSError, subprocess.TimeoutExpired) as error:
        print(error, file=sys.stderr)
        return 2
    except (AttributeError, KeyError, IndexError, TypeError, ValueError) as error:
        print(f"公開元の答えか記録の形が、思っていたものと違う: {type(error).__name__} {shown(str(error))}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
