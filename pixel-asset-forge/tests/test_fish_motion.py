"""Checks for tools/fish_motion.py (魚の動画から動きの資料を作る)。通信も ffmpeg も使わない。"""
from __future__ import annotations

import contextlib
import hashlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "tools"))

import fish_motion as fm  # noqa: E402

PAGE = "https://commons.wikimedia.org/wiki/File:Test_fish.webm"
BODY = b"movie-bytes"


def commons(license_name="CC BY-SA 4.0", body=BODY, width=640):
    return {"query": {"pages": [{"title": "File:Test fish.webm", "videoinfo": [{
        "url": "https://upload.wikimedia.org/a/Test_fish.webm", "size": len(body), "width": width,
        "sha1": hashlib.sha1(body).hexdigest(), "mime": "video/webm",
        "extmetadata": {"LicenseShortName": {"value": license_name}, "Artist": {"value": '<a href="x">Some &amp; One</a>'}},
    }]}]}}


def zenodo(license_id="cc-by-4.0"):
    return {"metadata": {"title": "Loach", "license": {"id": license_id}, "creators": [{"name": "A, B"}, {"name": "C, D"}]},
            "files": [{"key": "one two.mov", "size": len(BODY), "checksum": "md5:" + hashlib.md5(BODY).hexdigest(),
                       "links": {"self": "https://zenodo.org/api/records/12/files/one%20two.mov/content"}}]}


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        for name, value in (("RECORDS", self.root / "motion"), ("WORK", self.root / "build"),
                            ("SEARCH", self.root / "search"), ("KEY_FILE", self.root / "pixabay.key")):
            patch = mock.patch.object(fm, name, value)
            patch.start()
            self.addCleanup(patch.stop)

    def run_main(self, *argv):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = fm.main([str(a) for a in argv])
        return code, out.getvalue(), err.getvalue()

    def record(self, fid="aaa"):
        return json.loads((self.root / "motion" / f"{fid}.json").read_text(encoding="utf-8"))

    def write_record(self, data, fid="aaa"):
        path = self.root / "motion" / f"{fid}.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


class SourceTest(Base):
    def test_commons_page_gives_file_hash_licence_and_plain_author(self):
        with mock.patch.object(fm, "get_json", return_value=commons()) as get:
            source = fm.resolve(PAGE)
        self.assertIn("File%3ATest%20fish.webm", get.call_args[0][0])
        self.assertEqual(source["author"], "Some & One")
        self.assertEqual(source["license"], "CC BY-SA 4.0")
        self.assertEqual(source["hash"], "sha1:" + hashlib.sha1(BODY).hexdigest())

    def test_zenodo_file_page_gives_the_named_file(self):
        with mock.patch.object(fm, "get_json", return_value=zenodo()):
            source = fm.resolve("https://zenodo.org/records/12/files/one%20two.mov")
        self.assertEqual(source["author"], "A, B / C, D")
        self.assertTrue(source["hash"].startswith("md5:"))
        self.assertTrue(source["file"].endswith("/content"))

    def test_zenodo_file_that_is_not_there_is_refused(self):
        with mock.patch.object(fm, "get_json", return_value=zenodo()), self.assertRaisesRegex(fm.MotionError, "one two.mov"):
            fm.resolve("https://zenodo.org/records/12/files/other.mov")

    def test_other_sites_are_refused_before_any_request(self):
        for url in ("https://www.youtube.com/watch?v=x", "http://commons.wikimedia.org/wiki/File:A.webm",
                    "https://commons.wikimedia.org.example.com/wiki/File:A.webm", "https://zenodo.org/records/12"):
            with self.subTest(url), mock.patch.object(fm, "get_json") as get, self.assertRaises(fm.MotionError):
                fm.resolve(url)
            get.assert_not_called()

    def test_a_licence_that_forbids_use_or_is_missing_is_refused(self):
        for name in ("CC BY-NC 4.0", "CC BY-ND 4.0", "cc-by-nc-sa-4.0", ""):
            with self.subTest(name), mock.patch.object(fm, "get_json", return_value=commons(name)):
                with self.assertRaisesRegex(fm.MotionError, "利用条件"):
                    fm.resolve(PAGE)


class FetchTest(Base):
    def fetch(self, body=BODY, meta=None, *extra):
        with mock.patch.object(fm, "get_json", return_value=meta or commons()), \
                mock.patch.object(fm, "get_bytes", return_value=body):
            return self.run_main("fetch", "aaa", "swim", PAGE, *extra)

    def test_saves_the_video_and_writes_where_it_came_from(self):
        code, _, err = self.fetch(BODY, None, "--name", "アア", "--species", "Aus bus")
        self.assertEqual((code, err), (0, ""))
        self.assertEqual((self.root / "build/aaa/swim/video.webm").read_bytes(), BODY)
        data = self.record()
        self.assertEqual((data["id"], data["name"]), ("aaa", "アア"))
        self.assertEqual(data["videos"]["swim"]["page"], PAGE)
        self.assertEqual(data["videos"]["swim"]["species"], "Aus bus")

    def test_a_body_that_does_not_match_the_hash_is_not_saved(self):
        code, _, err = self.fetch(b"broken-byte", None, "--name", "アア")
        self.assertEqual(code, 2)
        self.assertIn("ハッシュ", err)
        self.assertFalse((self.root / "build/aaa/swim/video.webm").exists())
        self.assertFalse((self.root / "motion/aaa.json").exists())

    def test_fetching_again_keeps_what_was_read(self):
        self.fetch(BODY, None, "--name", "アア", "--species", "Aus bus")
        data = self.record()
        data["parts"] = [{"name": "尾びれ"}]
        data["videos"]["swim"]["fps"] = 25
        self.write_record(data)
        self.assertEqual(self.fetch()[0], 0)
        self.assertEqual(self.record(), data)

    def test_a_source_that_changed_since_the_record_is_refused(self):
        self.fetch(BODY, None, "--name", "アア")
        code, _, err = self.fetch(b"other", commons(body=b"other"))
        self.assertEqual(code, 2)
        self.assertIn("記録", err)

    def test_the_first_fetch_needs_the_fish_name(self):
        code, _, err = self.fetch()
        self.assertEqual(code, 2)
        self.assertIn("--name", err)

    def test_an_id_that_could_leave_the_folder_is_refused(self):
        self.assertEqual(self.run_main("fetch", "../x", "swim", PAGE)[0], 2)
        self.assertEqual(self.run_main("fetch", "aaa", "../x", PAGE)[0], 2)


def pixabay(number=125, tags="bluegill, fish"):
    return {"hits": [{"id": number, "pageURL": f"https://pixabay.com/videos/id-{number}/", "tags": tags, "duration": 12, "user": "someone",
                      "videos": {size: {"url": f"https://cdn.pixabay.com/video/{number}_{size}.mp4",
                                        "thumbnail": f"https://cdn.pixabay.com/video/{number}_{size}.jpg"} for size in ("small", "tiny")}}]}


def jpeg():
    buffer = io.BytesIO()
    Image.new("RGB", (640, 360), "blue").save(buffer, "JPEG")
    return buffer.getvalue()


class PixabayTest(Base):
    KEY = "11111-testkey"
    PAGE = "https://pixabay.com/videos/id-125/"

    def setUp(self):
        super().setUp()
        patch = mock.patch.dict(fm.os.environ)
        patch.start()
        self.addCleanup(patch.stop)
        fm.os.environ.pop("PIXABAY_KEY", None)
        (self.root / "pixabay.key").write_text(self.KEY + "\n")

    def fetch(self, body=BODY, *extra):
        with mock.patch.object(fm, "get_json", return_value=pixabay()) as get, mock.patch.object(fm, "get_bytes", return_value=body):
            return (*self.run_main("fetch", "aaa", "swim", self.PAGE, *extra), get)

    def test_search_shows_the_hits_and_asks_only_once_a_day(self):
        with mock.patch.object(fm, "get_json", return_value=pixabay()) as get, mock.patch.object(fm, "get_bytes", return_value=jpeg()):
            code, out, err = self.run_main("search", "bluegill", "fish")
            self.run_main("search", "bluegill", "fish")
        self.assertEqual((code, err), (0, ""))
        self.assertIn("q=bluegill+fish", get.call_args[0][0])
        self.assertEqual(get.call_count, 1)
        self.assertIn(self.PAGE, out)
        self.assertNotIn(self.KEY, out)
        self.assertEqual(len(list((self.root / "search").glob("*.png"))), 1)

    def test_an_old_search_is_asked_again(self):
        with mock.patch.object(fm, "get_json", return_value={"hits": []}) as get:
            self.run_main("search", "bluegill")
            for path in (self.root / "search").glob("*.json"):
                fm.os.utime(path, (0, 0))
            code, out, _ = self.run_main("search", "bluegill")
        self.assertEqual((code, get.call_count), (0, 2))
        self.assertIn("無い", out)

    def test_without_a_key_it_says_where_to_put_it(self):
        (self.root / "pixabay.key").unlink()
        code, _, err = self.run_main("search", "bluegill")
        self.assertEqual(code, 2)
        self.assertIn("pixabay.key", err)

    def test_the_key_is_hidden_when_the_request_fails(self):
        with mock.patch.object(fm.OPENER, "open", side_effect=fm.urllib.error.URLError("down")):
            code, _, err = self.run_main("search", "bluegill")
        self.assertEqual(code, 2)
        self.assertIn("key=***", err)
        self.assertNotIn(self.KEY, err)

    def test_fetch_records_the_hash_of_what_was_saved_but_not_the_key(self):
        code, _, err, _ = self.fetch(BODY, "--name", "アア")
        self.assertEqual((code, err), (0, ""))
        video = self.record()["videos"]["swim"]
        self.assertEqual(video["hash"], "sha256:" + hashlib.sha256(BODY).hexdigest())
        self.assertEqual(video["license"], "Pixabay Content License")
        self.assertNotIn(self.KEY, json.dumps(self.record()))
        self.assertTrue((self.root / "build/aaa/swim/video.mp4").exists())

    def test_fetching_again_needs_no_key_and_checks_the_recorded_hash(self):
        self.fetch(BODY, "--name", "アア")
        before = self.record()
        code, _, err, get = self.fetch()
        self.assertEqual((code, err), (0, ""))
        get.assert_not_called()
        self.assertEqual(self.record(), before)
        code, _, err, _ = self.fetch(b"other")
        self.assertEqual(code, 2)
        self.assertIn("ハッシュ", err)

    def test_fetching_again_by_another_form_of_the_url_needs_no_key(self):
        self.fetch(BODY, "--name", "アア")
        with mock.patch.object(fm, "get_json") as get, mock.patch.object(fm, "get_bytes", return_value=BODY):
            code, _, err = self.run_main("fetch", "aaa", "swim", "https://pixabay.com/videos/blue-gill-fish-125/")
        self.assertEqual((code, err), (0, ""))
        get.assert_not_called()

    def test_the_key_in_an_error_message_is_hidden(self):
        error = fm.urllib.error.HTTPError("https://pixabay.com/", 302, f"moved to file:///tmp/?key={self.KEY}", {}, None)
        with mock.patch.object(fm.OPENER, "open", side_effect=error):
            code, _, err = self.run_main("search", "bluegill")
        self.assertEqual(code, 2)
        self.assertNotIn(self.KEY, err)

    def test_an_answer_that_is_not_an_object_is_explained(self):
        for body in (b"null", b"[]", b'"x"'):
            with self.subTest(body), mock.patch.object(fm, "get_bytes", return_value=body):
                code, _, err = self.run_main("search", "bluegill")
                self.assertEqual(code, 2)
                self.assertIn("形", err)


class HostTest(Base):
    def test_a_file_on_an_unknown_host_is_not_requested(self):
        with mock.patch.object(fm.OPENER, "open") as opened:
            for url in ("https://example.com/a.mp4", "http://cdn.pixabay.com/a.mp4", "file:///etc/hosts"):
                with self.subTest(url), self.assertRaises(fm.MotionError):
                    fm.get_bytes(url)
        opened.assert_not_called()


    def test_a_redirect_to_an_unknown_host_is_stopped_before_connecting(self):
        request = fm.urllib.request.Request("https://zenodo.org/a")
        handler = fm.CheckedRedirect()
        with self.assertRaisesRegex(fm.MotionError, "知らない場所"):
            handler.redirect_request(request, None, 302, "", {}, "https://example.com/a")
        self.assertIsNotNone(handler.redirect_request(request, None, 302, "", {}, "https://zenodo.org/b"))

    def test_an_answer_of_another_shape_is_explained(self):
        (self.root / "pixabay.key").write_text("k\n")
        with mock.patch.object(fm, "get_json", return_value={"hits": [{"id": 1}]}):
            code, _, err = self.run_main("search", "bluegill")
        self.assertEqual(code, 2)
        self.assertIn("videos", err)


class RecordTest(Base):
    def test_what_was_written_during_the_download_is_kept(self):
        self.write_record({"id": "aaa", "name": "アア", "note": "", "videos": {}, "parts": [], "unread": []})

        def download(*_):
            data = self.record()
            data["videos"]["mouth"] = {"page": "x", "hash": "sha1:0"}
            data["parts"] = [{"name": "尾びれ"}]
            self.write_record(data)
            return BODY

        with mock.patch.object(fm, "get_json", return_value=commons()), mock.patch.object(fm, "get_bytes", side_effect=download):
            self.assertEqual(self.run_main("fetch", "aaa", "swim", PAGE)[0], 0)
        self.assertEqual(sorted(self.record()["videos"]), ["mouth", "swim"])
        self.assertEqual(self.record()["parts"], [{"name": "尾びれ"}])

    def test_a_failed_write_leaves_the_old_record(self):
        self.write_record({"id": "aaa", "name": "前の記録"})
        with mock.patch.object(fm.os, "replace", side_effect=OSError("容量不足")), self.assertRaises(OSError):
            fm.save_record("aaa", {"id": "aaa", "name": "新しい記録"})
        self.assertEqual(self.record()["name"], "前の記録")
        self.assertEqual([p.name for p in (self.root / "motion").iterdir()], ["aaa.json"])

    def test_a_record_that_is_not_an_object_is_explained(self):
        self.write_record([1])
        code, _, err = self.run_main("page", "aaa")
        self.assertEqual(code, 2)
        self.assertIn("aaa.json", err)


class FramesTest(Base):
    def cut(self, count, *extra):
        """ffmpeg の代わりに count 枚の空のコマを書いて、frames を走らせる。"""
        def run(command, **_):
            if "-frames:v" in command:
                for n in range(1, count + 1):
                    Path(command[-1] % n).write_text(f"new{n}")
            return mock.Mock(returncode=0, stderr="Stream #0:0: Video: vp9, 25 fps")
        with mock.patch.object(fm, "find_ffmpeg", return_value=self.root / "ffmpeg"), mock.patch.object(fm.subprocess, "run", side_effect=run):
            return self.run_main("frames", "aaa", "swim", *extra)

    def prepare(self):
        self.write_record({"id": "aaa", "name": "アア", "note": "", "parts": [], "unread": [],
                           "videos": {"swim": {"page": PAGE, "hash": "sha1:0", "fps": 25, "start": 0, "frames": 2, "seconds": 1}}})
        folder = self.root / "build/aaa/swim"
        (folder / "frames").mkdir(parents=True)
        (folder / "video.webm").write_bytes(BODY)
        for n in (1, 2):
            (folder / f"frames/{n:05d}.jpg").write_text(f"old{n}")
        return folder

    def test_new_frames_replace_the_old_ones_with_the_record(self):
        folder = self.prepare()
        self.assertEqual(self.cut(1, "--start", 10)[0], 0)
        self.assertEqual([p.read_text() for p in (folder / "frames").iterdir()], ["new1"])
        video = self.record()["videos"]["swim"]
        self.assertEqual((video["start"], video["frames"], "seconds" in video), (10, 1, False))
        self.assertEqual(sorted(p.name for p in folder.iterdir()), ["frames", "video.webm"])

    def test_a_failed_cut_keeps_the_old_frames_and_record(self):
        folder = self.prepare()
        before = self.record()
        with mock.patch.object(fm, "MAX_FRAMES", 3):
            self.assertEqual(self.cut(4, "--start", 10)[0], 2)
        with mock.patch.object(fm, "save_record", side_effect=OSError("容量不足")):
            self.assertEqual(self.cut(1, "--start", 10)[0], 2)
        self.assertEqual(sorted(p.read_text() for p in (folder / "frames").iterdir()), ["old1", "old2"])
        self.assertEqual(self.record(), before)

    def test_a_relative_ffmpeg_becomes_absolute(self):
        (self.root / "ffmpeg").write_text("")
        with contextlib.chdir(self.root), mock.patch.dict(fm.os.environ, {"FFMPEG": "./ffmpeg"}):
            self.assertTrue(fm.find_ffmpeg().is_absolute())

    def test_fps_is_read_from_the_ffmpeg_report(self):
        self.assertEqual(fm.fps_of("Stream #0:1: Video: theora, yuv420p, 1024x576, 25 fps, 25 tbr"), 25)
        self.assertEqual(fm.fps_of("Stream #0:0: Video: vp9, 1920x1080, 29.97 fps, 1k tbn"), 29.97)
        with self.assertRaises(fm.MotionError):
            fm.fps_of("Stream #0:0: Audio: vorbis")

    def test_a_bundled_ffmpeg_gets_its_own_libraries(self):
        exe = self.root / "ffmpeg"
        exe.write_text("")
        self.assertNotIn(str(self.root), fm.ffmpeg_env(exe).get("LD_LIBRARY_PATH", ""))
        (self.root / "libavcodec.so").write_text("")
        self.assertEqual(fm.ffmpeg_env(exe)["LD_LIBRARY_PATH"], str(self.root))


class SheetAndPageTest(Base):
    def setUp(self):
        super().setUp()
        self.frames = self.root / "build/aaa/swim/frames"
        self.frames.mkdir(parents=True)
        for n in range(1, 21):
            Image.new("RGB", (40, 20), (n * 10, 0, 0)).save(self.frames / f"{n:05d}.jpg")
        self.data = {
            "id": "aaa", "name": "アア<b>", "note": "メモ",
            "videos": {"swim": {"page": PAGE, "title": "T</script>", "author": "Some & One", "license": "CC BY 4.0",
                                "species": "Aus bus", "fps": 10, "start": 0, "frames": 20}},
            "parts": [{"name": "尾びれ", "video": "swim", "summary": "振れる", "loop": [1, 15, 2], "box": [0, 0, 40, 20],
                       "stills": [[1, "細い"], [7, "広い"]], "still_box": [0, 0, 20, 20]}],
            "unread": [{"name": "口", "reason": "開かない"}],
        }

    def test_sheet_lays_out_the_asked_frames(self):
        self.write_record(self.data)
        code, out, err = self.run_main("sheet", "aaa", "swim", "--from", 1, "--to", 20, "--step", 5, "--cols", 2, "--width", 40)
        self.assertEqual((code, err), (0, ""))
        with Image.open(self.root / "build/aaa/swim/sheet.png") as im:
            self.assertEqual(im.size, (88, 48))
        self.assertIn("4 コマ", out)

    def test_sheet_without_a_frame_in_range_stops(self):
        self.write_record(self.data)
        self.assertEqual(self.run_main("sheet", "aaa", "swim", "--from", 90, "--to", 99)[0], 2)

    def test_a_crop_outside_the_frame_stops(self):
        self.write_record(self.data)
        self.assertEqual(self.run_main("sheet", "aaa", "swim", "--box", "0,0,400,20")[0], 2)

    def test_page_works_out_the_period_and_shows_what_was_not_read(self):
        self.write_record(self.data)
        code, _, err = self.run_main("page", "aaa")
        self.assertEqual((code, err), (0, ""))
        text = (self.root / "build/aaa/index.html").read_text(encoding="utf-8")
        self.assertIn("約1.6秒で1往復", text)  # (15 - 1 + 2) / 10
        self.assertIn("開かない", text)
        self.assertIn("CC BY 4.0", text)
        self.assertIn("Some &amp; One", text)
        self.assertNotIn("アア<b>", text)
        self.assertEqual(text.count("</script>"), 1)

    def test_page_of_a_slow_motion_video_shows_no_seconds(self):
        self.data["videos"]["swim"]["slow"] = True
        self.write_record(self.data)
        self.assertEqual(self.run_main("page", "aaa")[0], 0)
        text = (self.root / "build/aaa/index.html").read_text(encoding="utf-8")
        self.assertIn("秒数は不明", text)
        self.assertIn("コマ 7", text)
        self.assertNotRegex(text, r"\d秒")

    def test_page_names_the_missing_frame(self):
        (self.frames / "00007.jpg").unlink()
        self.write_record(self.data)
        code, _, err = self.run_main("page", "aaa")
        self.assertEqual(code, 2)
        self.assertIn("00007.jpg", err)

    def test_page_names_the_missing_key(self):
        del self.data["parts"][0]["loop"]
        self.write_record(self.data)
        code, _, err = self.run_main("page", "aaa")
        self.assertEqual(code, 2)
        self.assertIn("loop", err)

    def test_page_with_nothing_read_stops(self):
        self.data["parts"] = []
        self.data["unread"] = []
        self.write_record(self.data)
        self.assertEqual(self.run_main("page", "aaa")[0], 2)


if __name__ == "__main__":
    unittest.main()
