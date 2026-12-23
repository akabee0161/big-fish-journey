import pytest

from voicegen.errors import VoiceError
from voicegen.reading import normalize, parse_arrows, same_reading, split_moras


def test_split():
    assert split_moras("ドジョウ") == ["ド", "ジョ", "ウ"]
    assert split_moras("ブルーギル") == ["ブ", "ル", "ー", "ギ", "ル"]
    assert split_moras("ブラックバス") == ["ブ", "ラ", "ッ", "ク", "バ", "ス"]
    assert split_moras("こい！") == ["コ", "イ"]
    assert split_moras("ア、イ。 ウ？エ・オ　") == ["ア", "イ", "ウ", "エ", "オ"]


def test_split_rejects_non_kana():
    with pytest.raises(VoiceError, match="鯉"):
        split_moras("鯉")


def test_normalize():
    assert normalize(["ヲ", "ヂ", "ヅ"]) == ("オ", "ジ", "ズ")
    assert normalize(["ラ", "ー"]) == ("ラ", "ア")
    assert normalize(["セ", "イ"]) == ("セ", "エ")
    assert normalize(["コ", "ウ", "ウ"]) == ("コ", "オ", "オ")


# 2026-12-22 に本物の Engine 0.26.1 が返した読み
@pytest.mark.parametrize(
    "name, moras",
    [
        ("ドジョウ", ["ド", "ジョ", "オ"]),
        ("ブルーギル", ["ブ", "ル", "ウ", "ギ", "ル"]),
        ("オオサンショウウオ", ["オ", "オ", "サ", "ン", "ショ", "オ", "ウ", "オ"]),
        ("アカエイ", ["ア", "カ", "エ", "イ"]),
        ("ウグイ", ["ウ", "グ", "イ"]),
    ],
)
def test_same_reading(name, moras):
    assert same_reading(name, moras)


def test_wrong_reading():
    assert not same_reading("ゾウワ", ["ゾ", "オ", "ハ"])


def test_arrows():
    assert parse_arrows("コ↑↑イ↓") == [("コ", 2), ("イ", -1)]
    assert parse_arrows("ジョ→ウ") == [("ジョ", 0), ("ウ", 0)]
    assert parse_arrows("こ↓ い") == [("コ", -1), ("イ", 0)]


@pytest.mark.parametrize("pitch, needle", [("コ↑↓", "コ"), ("↑コ", "↑"), ("コ1", "1"), ("ジ↑ョ", "ョ")])
def test_bad_arrows(pitch, needle):
    with pytest.raises(VoiceError, match=needle):
        parse_arrows(pitch)
