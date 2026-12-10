# Octo Rewind's unit tests. Run them from the project folder with:
#
#     python3 -m unittest discover -s tests -v
#
# They use only Python's standard library, never touch the network (Deezer is off and anything
# that would go out is replaced) and never read real listening data: each test that needs log
# files writes its own into a temporary folder.

from __future__ import annotations

import contextlib
import hashlib
import http.client
import io
import json
import os
import shutil
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.parse
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

# Before the app is imported: it reads these once, as it starts.
_TEMP = Path(tempfile.mkdtemp(prefix="rewind-tests-"))
os.environ.update({
    "TZ": "Europe/Athens",               # UTC+2 in winter, UTC+3 in summer: tests local days
    "DEEZER": "false",                   # nothing goes to Deezer
    "LISTENING_DIR": str(_TEMP / "listening"),
    "CACHE_FILE": str(_TEMP / "cache.json"),
    "OCTO_URL": "http://octo.invalid",
})
(_TEMP / "listening").mkdir()
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import app  # noqa: E402


def tearDownModule() -> None:
    shutil.rmtree(_TEMP, ignore_errors=True)


def utc(text: str) -> datetime:
    return datetime.fromisoformat(text).replace(tzinfo=timezone.utc)


def play(artist="Trivium", title="In Waves", at="2026-03-10T12:00:00", seconds=240, *, album="", genre="Metal",
         is_local=True, hearted=False, app_label="Feishin", platform="", song_id="") -> app.Play:
    """One play, at a UTC time. Athens is 2 hours ahead in winter, 3 in summer."""
    return app.Play(song_id=song_id or f"{artist}-{title}", artist=artist, title=title, album=album, genre=genre,
                    seconds=seconds, is_local=is_local, hearted=hearted, app=app_label, platform=platform,
                    played_at=utc(at))


def write_log(name: str, rows: list[dict]) -> Path:
    path = Path(os.environ["LISTENING_DIR"]) / f"{name}.jsonl"
    path.write_text("\n".join(json.dumps(r) for r in rows) + "\n", encoding="utf-8")
    return path


def clear_listening() -> None:
    for path in Path(os.environ["LISTENING_DIR"]).iterdir():
        path.unlink()


# ----------------------------------------------------------------------------- reading the logs

class ParseTime(unittest.TestCase):
    def test_octo_nanoseconds_in_utc(self):
        self.assertEqual(app.parse_time("2026-10-04T12:34:56.123456789Z"), utc("2026-10-04T12:34:56.123456"))

    def test_offset_becomes_utc(self):
        self.assertEqual(app.parse_time("2026-10-04T15:00:00+03:00"), utc("2026-10-04T12:00:00"))

    def test_no_zone_is_taken_as_utc(self):
        self.assertEqual(app.parse_time("2026-10-04T12:00:00"), utc("2026-10-04T12:00:00"))

    def test_bad_or_empty_is_none(self):
        for text in ("", "yesterday", "2026-13-45T99:00:00Z"):
            self.assertIsNone(app.parse_time(text), text)


class FileNames(unittest.TestCase):
    def test_plain_name(self):
        self.assertEqual(app.stem_to_key("alice"), "alice")

    def test_escaped_bytes(self):
        self.assertEqual(app.stem_to_key("%C3%A9lodie"), "élodie")
        self.assertEqual(app.stem_to_key("a%2Fb"), "a/b")

    def test_broken_escapes_are_refused(self):
        self.assertIsNone(app.stem_to_key("bad%ZZ"))
        self.assertIsNone(app.stem_to_key("%FF"))  # not UTF-8


class ReadPlays(unittest.TestCase):
    def setUp(self):
        clear_listening()

    def test_keeps_songs_and_skips_the_rest(self):
        path = write_log("alice", [
            {"songId": "1", "artist": "Trivium", "title": "In Waves", "seconds": 300, "playedAt": "2026-03-10T12:00:00Z"},
            {"songId": "r", "artist": "Radio", "title": "Stream", "seconds": 300, "playedAt": "2026-03-10T13:00:00Z",
             "source": "internet-radio"},
            {"songId": "2", "artist": "", "title": "No artist", "playedAt": "2026-03-10T14:00:00Z"},
            {"songId": "3", "artist": "No title", "title": "", "playedAt": "2026-03-10T14:00:00Z"},
            {"songId": "4", "artist": "No time", "title": "Song"},
            {"songId": "5", "artist": "Negative", "title": "Seconds", "seconds": -20, "playedAt": "2026-03-10T11:00:00Z"},
        ])
        with path.open("a", encoding="utf-8") as f:
            f.write("not json\n\n[1, 2]\n")
        plays = app.read_plays(path)
        self.assertEqual([p.title for p in plays], ["Seconds", "In Waves"])  # in time order
        self.assertEqual(plays[0].seconds, 0)

    def test_a_heart_folds_onto_the_play_it_came_during(self):
        path = write_log("alice", [
            {"songId": "1", "artist": "A", "title": "Loved", "seconds": 200, "playedAt": "2026-03-10T12:00:00Z"},
            {"heart": "1", "at": "2026-03-10T12:10:00Z"},
            {"songId": "2", "artist": "B", "title": "Not loved", "seconds": 200, "playedAt": "2026-03-10T12:00:00Z"},
            {"heart": "2", "at": "2026-03-11T12:00:00Z"},  # a day later: no play of it near
        ])
        plays = {p.title: p for p in app.read_plays(path)}
        self.assertTrue(plays["Loved"].hearted)
        self.assertFalse(plays["Not loved"].hearted)

    def test_missing_file_is_no_plays(self):
        self.assertEqual(app.read_plays(_TEMP / "nobody.jsonl"), [])


# ----------------------------------------------------------------------------- apps

class AppNames(unittest.TestCase):
    def test_names(self):
        cases = {
            ("", ""): "Unknown app",
            ("Unknown app", ""): "Unknown app",
            ("Symfonium 12.3.0", ""): "Symfonium",
            ("Feishin", ""): "Feishin",
            ("Octo", "android"): "Octo for Android",
            ("Octo (iPhone)", ""): "Octo for iPhone",
            ("Octo", ""): "Octo",
        }
        for (label, platform), expected in cases.items():
            self.assertEqual(app.app_name(label, platform), expected, (label, platform))

    def test_top_app_passes_over_unknown(self):
        self.assertEqual(app.top_app(Counter({"Unknown app": 42, "Arpeggi": 31, "Feishin": 27})), "Arpeggi")

    def test_top_app_unknown_only_when_nothing_else(self):
        self.assertEqual(app.top_app(Counter({"Unknown app": 10})), "Unknown app")
        self.assertIsNone(app.top_app(Counter()))


# ----------------------------------------------------------------------------- the year

class Year(unittest.TestCase):
    def test_new_year_is_local(self):
        # 22:30 UTC on 31 December is already 00:30 on 1 January in Athens.
        early = play(at="2025-12-31T22:30:00")
        late = play(at="2026-12-31T22:30:00")
        self.assertEqual(app.in_year([early, late], 2026), [early])
        self.assertEqual(app.years_of([early, late]), [2027, 2026])

    def test_persona_by_hour(self):
        self.assertEqual(app.persona(7)["name"], "Early Bird")
        self.assertEqual(app.persona(13)["name"], "Daytime Drifter")
        self.assertEqual(app.persona(19)["name"], "Evening Unwinder")
        self.assertEqual(app.persona(2)["name"], "Night Owl")


class Summarize(unittest.TestCase):
    def test_no_plays_is_empty(self):
        self.assertEqual(app.summarize([], 2026, []), {"year": 2026, "empty": True})

    def test_totals(self):
        story = app.summarize([play(seconds=120), play(title="Other", seconds=180)], 2026, [])
        self.assertEqual(story["minutes"], 5)
        self.assertEqual(story["plays"], 2)
        self.assertEqual(story["distinctSongs"], 2)
        self.assertEqual(story["distinctArtists"], 1)

    def test_artists_ranked_by_plays_then_time_and_merged_by_case(self):
        plays = [play("Trivium"), play("trivium", title="Other"),        # one artist, two spellings
                 play("Gojira", seconds=600), play("Gojira", seconds=600),  # as many plays, more time
                 play("Mastodon")]
        names = [a["name"] for a in app.summarize(plays, 2026, [])["topArtists"]]
        self.assertEqual(names, ["Gojira", "Trivium", "Mastodon"])  # the first spelling is kept

    def test_at_most_five_of_each(self):
        plays = [play(f"Artist {i}", f"Song {i}", album=f"Album {i}") for i in range(8)]
        story = app.summarize(plays, 2026, [])
        self.assertEqual(len(story["topArtists"]), 5)
        self.assertEqual(len(story["topSongs"]), 5)
        self.assertEqual(len(story["topAlbums"]), 5)

    def test_streak_is_the_longest_run_of_local_days(self):
        days = ["2026-03-01", "2026-03-02", "2026-03-03", "2026-03-05", "2026-03-06"]
        story = app.summarize([play(at=f"{d}T12:00:00") for d in days], 2026, [])
        self.assertEqual(story["streak"], {"days": 3, "from": "2026-03-01", "to": "2026-03-03"})

    def test_on_repeat_needs_three_plays_in_a_day(self):
        two = [play(at="2026-03-10T10:00:00"), play(at="2026-03-10T11:00:00")]
        self.assertIsNone(app.summarize(two, 2026, [])["onRepeat"])
        three = two + [play(at="2026-03-10T12:00:00")]
        self.assertEqual(app.summarize(three, 2026, [])["onRepeat"]["times"], 3)

    def test_late_night_is_before_four_local(self):
        # 23:30 UTC in March is 01:30 in Athens; 03:00 UTC is 05:00, too late to count.
        night = [play(at=f"2026-03-1{d}T23:30:00") for d in range(3)]
        story = app.summarize(night + [play(title="Morning", at="2026-03-12T03:00:00")], 2026, [])
        self.assertEqual(story["lateNight"]["title"], "In Waves")
        self.assertEqual(story["lateNight"]["plays"], 3)
        self.assertIsNone(app.summarize(night[:2], 2026, [])["lateNight"])

    def test_rank_has_a_place_and_no_names(self):
        story = app.summarize([play(seconds=600)], 2026, [100, 10, 1])  # mine is 10 minutes
        self.assertEqual(story["rank"], {"place": 2, "of": 3})
        self.assertIsNone(app.summarize([play()], 2026, [4])["rank"])  # alone: no rank

    def test_top_app_skips_unknown(self):
        plays = [play(app_label="")] * 3 + [play(app_label="Arpeggi 1.2")]
        self.assertEqual(app.summarize(plays, 2026, [])["topApp"], "Arpeggi")

    def test_hearts(self):
        plays = [play(title="First", hearted=True, at="2026-02-01T12:00:00"),
                 play(title="Fav", hearted=True, at="2026-03-01T12:00:00"),
                 play(title="Fav", hearted=True, at="2026-03-02T12:00:00")]
        hearts = app.summarize(plays, 2026, [])["hearts"]
        self.assertEqual(hearts["first"]["title"], "First")
        self.assertEqual(hearts["favourite"]["title"], "Fav")
        self.assertIsNone(app.summarize([play()], 2026, [])["hearts"])

    def test_journey_and_receipt(self):
        plays = [play(at="2026-01-05T12:00:00"), play(at="2026-04-05T12:00:00"), play(at="2026-04-06T12:00:00"),
                 play("Gojira", "Amazonia", at="2026-04-07T12:00:00")]
        story = app.summarize(plays, 2026, [])
        self.assertEqual(story["journey"]["peakMonth"], "April")
        self.assertEqual(story["journey"]["first"], "2026-01-05")
        self.assertEqual(story["journey"]["months"][3], 2)
        self.assertEqual([r["month"] for r in story["receipt"]], ["January", "April"])  # only months with music

    def test_found_online(self):
        story = app.summarize([play(is_local=False), play(title="Mine")], 2026, [])
        self.assertEqual(story["foundOnline"], 1)


class AudioTwin(unittest.TestCase):
    def story(self, artists: dict[str, int]):
        plays = [play(artist, f"{artist} song {i}") for artist, n in artists.items() for i in range(n)]
        return app.summarize(plays, 2026, [])

    def test_picks_the_closest_and_a_song_you_never_played(self):
        mine = self.story({"Trivium": 10, "Gojira": 5})
        others = {"Close": self.story({"Trivium": 8, "Gojira": 6, "Mastodon": 1}), "Far": self.story({"ABBA": 20})}
        twin = app.audio_twin(mine, others)
        self.assertEqual(twin["name"], "Close")
        self.assertEqual(twin["shared"], ["Trivium", "Gojira"])
        self.assertNotIn(app.song_key(twin["song"]["artist"], twin["song"]["title"]), mine["_songs"])

    def test_nobody_alike_is_no_twin(self):
        self.assertIsNone(app.audio_twin(self.story({"Trivium": 10}), {"Far": self.story({"ABBA": 20})}))


class SoundStatus(unittest.TestCase):
    # An ordinary year: nothing stands out (every score well under its scale).
    ORDINARY = dict(plays=100, distinct_songs=100, distinct_artists=5, found_online=0, hearted=0,
                    top_artist_plays=8, genre_shares=[100])

    def status(self, **changes):
        return app.sound_status(**{**self.ORDINARY, **changes})["key"]

    def test_each_status_wins_when_its_measure_stands_out(self):
        cases = {
            "replay": dict(plays=1200, distinct_artists=5, top_artist_plays=8),  # 12 plays a song
            "wander": dict(distinct_artists=30),         # a new artist every 3 plays
            "trailblazer": dict(found_online=60),        # most songs found online
            "hearts": dict(hearted=40),                  # 4 songs in 10 hearted
            "superfan": dict(top_artist_plays=50),       # half the plays one artist
            "hopper": dict(genre_shares=[20, 20, 20]),   # no genre over a fifth
        }
        for key, changes in cases.items():
            self.assertEqual(self.status(**changes), key, key)

    def test_the_scales_stay_put(self):
        # Wander at 0.9 of its scale (an artist every 4.4 plays) against replay: 12 plays a song
        # fills replay's scale and wins; 10 plays a song (0.83) loses. Changing replay's scale
        # (12) or wander's (one artist in 4) moves this line.
        self.assertEqual(self.status(plays=1200, distinct_artists=270), "replay")
        self.assertEqual(self.status(plays=1000, distinct_artists=225), "wander")

    def test_every_status_has_words(self):
        for key in app.STATUSES:
            name, line = app.STATUSES[key]
            self.assertTrue(name and line, key)

    def test_a_year_without_plays_does_not_break(self):
        status = app.sound_status(plays=0, distinct_songs=0, distinct_artists=0, found_online=0, hearted=0,
                                  top_artist_plays=0, genre_shares=[])
        self.assertIn(status["key"], app.STATUSES)


class ListeningPlace(unittest.TestCase):
    def place(self, genre):
        return app.listening_place(genre, 12)["name"]

    def test_by_words_in_the_genre(self):
        self.assertEqual(self.place("Laiko"), "A taverna in Plaka, Athens")
        self.assertEqual(self.place("Λαϊκό"), "A taverna in Plaka, Athens")  # in Greek too
        self.assertEqual(self.place("Melodic Death Metal"), "A packed basement show in Seattle")
        self.assertEqual(self.place("Indie Rock"), "A sweaty club in Manchester")
        self.assertEqual(self.place("Deep House"), "A warehouse rave in Berlin")
        self.assertEqual(self.place("Synthpop"), "A late-night drive through Los Angeles")

    def test_the_first_match_wins(self):
        self.assertEqual(self.place("Pop Punk"), "A packed basement show in Seattle")  # punk is listed before pop
        self.assertEqual(self.place("K-Pop"), "A neon arcade in Tokyo")

    def test_anything_else_is_the_record_shop(self):
        for genre in ("Gregorian chant", ""):
            self.assertEqual(self.place(genre), "A record shop in Lisbon", genre)

    def test_time_of_day(self):
        for hour, when in ((5, "at dawn"), (10, "at dawn"), (11, "in the afternoon"), (17, "at sunset"),
                           (21, "at sunset"), (22, "at 2 a.m."), (0, "at 2 a.m."), (4, "at 2 a.m.")):
            self.assertEqual(app.listening_place("Rock", hour)["when"], when, hour)

    def test_colours(self):
        for keys, *_ in app.PLACES:
            place = app.listening_place(keys[0], 12)
            self.assertRegex(place["bg"], r"^#[0-9a-f]{6}$")
            self.assertRegex(place["accent"], r"^#[0-9a-f]{6}$")


class ListeningAge(unittest.TestCase):
    """Deezer's release years replaced by a made-up list, by song title."""

    def age(self, released: dict[str, int | None], plays: dict[str, int] | None = None, year=2026):
        weights = [("Artist", title, (plays or {}).get(title, 1)) for title in released]
        with mock.patch.object(app.ART, "year", side_effect=lambda artist, title: released[title]):
            return app.listening_age(weights, year)

    def test_the_year_half_the_plays_came_before(self):
        age = self.age({"a": 1980, "b": 1985, "c": 1990, "d": 1995, "e": 2000})
        self.assertEqual(age, {"age": 2026 - 1990 + 18, "middleYear": 1990, "decade": "1990s", "dated": 5})

    def test_weighted_by_plays(self):
        # Played 10 times, the oldest song is more than half of all plays: its year is the middle.
        age = self.age({"a": 1990, "b": 2000, "c": 2005, "d": 2010, "e": 2020}, plays={"a": 10})
        self.assertEqual(age["middleYear"], 1990)
        self.assertEqual(age["age"], 54)
        # The same played 10 times as the newest: the middle moves to it.
        age = self.age({"a": 1990, "b": 2000, "c": 2005, "d": 2010, "e": 2020}, plays={"e": 10})
        self.assertEqual(age["middleYear"], 2020)

    def test_years_it_cannot_trust_are_left_out(self):
        released = {"a": 1990, "b": 1990, "c": 1990, "d": 1990, "unknown": None, "future": 2030, "old": 1850}
        self.assertIsNone(self.age(released))  # only 4 to go by: too few
        self.assertEqual(self.age({**released, "e": 1990})["dated"], 5)

    def test_kept_to_a_believable_age(self):
        self.assertEqual(self.age({t: 1901 for t in "abcde"})["age"], 99)


class StoryFor(unittest.TestCase):
    def setUp(self):
        clear_listening()
        rows = lambda artist, n: [{"songId": f"{artist}{i}", "artist": artist, "title": f"Song {i % 4}",
                                   "seconds": 200, "playedAt": f"2026-05-{1 + i % 28:02d}T12:00:00Z"}
                                  for i in range(n)]
        write_log("alice", rows("Trivium", 30))
        write_log("bob", rows("Trivium", 25) + rows("Gojira", 10))
        (Path(os.environ["LISTENING_DIR"]) / "listening.json").write_text(
            json.dumps({"Names": {"alice": "Alice", "bob": "Bob"}}), encoding="utf-8")

    def test_only_your_own_plays_and_nothing_internal(self):
        story = app.story_for("alice", 2026)
        self.assertEqual(story["name"], "Alice")
        self.assertEqual(story["plays"], 30)
        self.assertEqual([a["name"] for a in story["topArtists"]], ["Trivium"])  # none of Bob's
        self.assertEqual(story["rank"], {"place": 2, "of": 2})
        self.assertEqual(story["twin"]["name"], "Bob")
        self.assertFalse([k for k in story if k.startswith("_")])

    def test_unknown_person_is_empty(self):
        self.assertTrue(app.story_for("mallory", 2026)["empty"])

    def test_a_year_without_plays_is_empty(self):
        story = app.story_for("alice", 2020)
        self.assertTrue(story["empty"])
        self.assertEqual(story["years"], [2026])


# ----------------------------------------------------------------------------- sign-in

class Sessions(unittest.TestCase):
    def setUp(self):
        app._ended.clear()

    def test_round_trip(self):
        self.assertEqual(app.read_session(app.make_session("élodie")), "élodie")

    def test_edited_sessions_are_refused(self):
        session = app.make_session("alice")
        quoted, expires, signature = session.rsplit(".", 2)
        self.assertIsNone(app.read_session(f"bob.{expires}.{signature}"))           # someone else
        self.assertIsNone(app.read_session(f"{quoted}.{int(expires) + 999}.{signature}"))  # longer
        self.assertIsNone(app.read_session(f"{quoted}.{expires}.{'0' * 64}"))       # made up
        for junk in ("", "alice", "a.b", "...."):
            self.assertIsNone(app.read_session(junk), junk)

    def test_expired(self):
        session = app.make_session("alice")
        with mock.patch.object(app.time, "time", return_value=time.time() + app.SESSION_HOURS * 3600 + 1):
            self.assertIsNone(app.read_session(session))

    def test_signed_out_sessions_stop_working(self):
        session = app.make_session("alice")
        app.end_session(session)
        self.assertIsNone(app.read_session(session))
        self.assertEqual(app.read_session(app.make_session("alice2")), "alice2")


class Attempts(unittest.TestCase):
    def setUp(self):
        app._attempts.clear()

    def test_ten_tries_then_wait(self):
        self.assertFalse(any(app.too_many_attempts("203.0.113.1") for _ in range(10)))
        self.assertTrue(app.too_many_attempts("203.0.113.1"))
        self.assertFalse(app.too_many_attempts("203.0.113.2"))  # someone else is not blocked

    def test_tries_are_forgotten_after_five_minutes(self):
        for _ in range(10):
            app.too_many_attempts("203.0.113.1")
        with mock.patch.object(app.time, "time", return_value=time.time() + 301):
            self.assertFalse(app.too_many_attempts("203.0.113.1"))


class CheckAccount(unittest.TestCase):
    def test_the_password_is_never_sent(self):
        asked = []

        class Answer(io.BytesIO):
            def __enter__(self): return self
            def __exit__(self, *a): return False

        def urlopen(request, timeout):
            asked.append(request.full_url)
            return Answer(b'{"subsonic-response": {"status": "ok"}}')

        with mock.patch.object(app.urllib.request, "urlopen", urlopen):
            self.assertTrue(app.check_account("alice", "Sup3r-Secret"))
        query = urllib.parse.parse_qs(urllib.parse.urlparse(asked[0]).query)
        self.assertNotIn("Sup3r-Secret", asked[0])
        self.assertNotIn("p", query)  # Subsonic's plain-password field
        # A salted token instead, as every Subsonic app sends.
        self.assertEqual(query["t"][0], hashlib.md5(("Sup3r-Secret" + query["s"][0]).encode()).hexdigest())


# ----------------------------------------------------------------------------- the cover proxy

GOOD_COVER = "https://e-cdns-images.dzcdn.net/images/cover/" + "a" * 32 + "/500x500-000000-80-0-0.jpg"
GOOD_ARTIST = "https://cdn-images.dzcdn.net/images/artist/" + "b" * 32 + "/1000x1000-000000-80-0-0.jpg"


class CoverAddresses(unittest.TestCase):
    def test_deezer_images_only(self):
        self.assertTrue(app.COVER_URL.fullmatch(GOOD_COVER))
        self.assertTrue(app.COVER_URL.fullmatch(GOOD_ARTIST))
        for bad in (
            GOOD_COVER.replace("https", "http"),
            GOOD_COVER.replace("e-cdns-images.dzcdn.net", "e-cdns-images.dzcdn.net.evil.example"),
            GOOD_COVER.replace("e-cdns-images.dzcdn.net", "evil.example"),
            GOOD_COVER.replace("dzcdn.net", "dzcdnXnet"),           # each dot means a dot
            GOOD_COVER.replace("images.dzcdn", "imagesXdzcdn"),
            GOOD_COVER + "?x=1",
            GOOD_COVER.replace(".jpg", ".png"),
            GOOD_COVER.replace("/cover/", "/../cover/"),
            "http://127.0.0.1:8080/api/rewind",
            "file:///etc/passwd",
        ):
            self.assertFalse(app.COVER_URL.fullmatch(bad), bad)

    # (fetch_cover catches any error while fetching, so these check that no fetch was tried.)
    def test_other_addresses_are_never_fetched(self):
        with mock.patch.object(app, "USE_DEEZER", True), mock.patch.object(app._COVER_OPENER, "open") as opened:
            self.assertIsNone(app.fetch_cover("http://127.0.0.1/secret"))
        opened.assert_not_called()

    def test_jpeg_of_a_sane_size_only(self):
        class Answer(io.BytesIO):
            status = 200
            def __init__(self, body, kind):
                super().__init__(body)
                self.headers = mock.Mock(get_content_type=lambda: kind)
            def __enter__(self): return self
            def __exit__(self, *a): return False

        def fetch(body, kind):
            with mock.patch.object(app, "USE_DEEZER", True), \
                 mock.patch.object(app._COVER_OPENER, "open", return_value=Answer(body, kind)):
                return app.fetch_cover(GOOD_COVER)

        self.assertEqual(fetch(b"jpeg", "image/jpeg"), b"jpeg")
        self.assertIsNone(fetch(b"<html>", "text/html"))
        self.assertIsNone(fetch(b"x" * (app.COVER_MAX_BYTES + 1), "image/jpeg"))

    def test_off_without_deezer(self):
        with mock.patch.object(app._COVER_OPENER, "open") as opened:
            self.assertIsNone(app.fetch_cover(GOOD_COVER))  # DEEZER=false in these tests
        opened.assert_not_called()


# ----------------------------------------------------------------------------- the server

class HttpServerTests(unittest.TestCase):
    """The real server, on a free port of this computer, with Octo's sign-in check replaced."""

    @classmethod
    def setUpClass(cls):
        cls.server = app.Server(("127.0.0.1", 0), app.Handler)
        cls.port = cls.server.server_address[1]
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        app._attempts.clear()
        app._ended.clear()

    def request(self, method, path, body=None, headers=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.request(method, path, body=body, headers=headers or {})
        response = conn.getresponse()
        data = response.read()
        conn.close()
        return response, data

    def sign_in(self, ok=True, password="Sup3r-Secret", headers=None):
        with mock.patch.object(app, "check_account", return_value=ok):
            return self.request("POST", "/api/login", json.dumps({"username": "Alice", "password": password}),
                                {"Content-Type": "application/json", **(headers or {})})

    def test_security_headers(self):
        response, _ = self.request("GET", "/healthz")
        csp = response.getheader("Content-Security-Policy")
        self.assertIn("script-src 'self'", csp)
        self.assertIn("connect-src 'self'", csp)
        self.assertIn("frame-ancestors 'none'", csp)
        self.assertEqual(response.getheader("X-Frame-Options"), "DENY")
        self.assertEqual(response.getheader("Referrer-Policy"), "no-referrer")
        self.assertEqual(response.getheader("X-Content-Type-Options"), "nosniff")

    def test_signed_in_only(self):
        for path in ("/api/rewind", "/api/cover?u=" + urllib.parse.quote(GOOD_COVER)):
            self.assertEqual(self.request("GET", path)[0].status, 401, path)
        self.assertEqual(json.loads(self.request("GET", "/api/me")[1]), {"user": None})

    def test_sign_in_cookie(self):
        response, body = self.sign_in()
        self.assertEqual(response.status, 200)
        self.assertEqual(json.loads(body), {"user": "alice"})
        cookie = response.getheader("Set-Cookie")
        self.assertIn("HttpOnly", cookie)
        self.assertIn("SameSite=Strict", cookie)
        self.assertNotIn("Secure", cookie)
        self.assertIn("Secure", self.sign_in(headers={"X-Forwarded-Proto": "https"})[0].getheader("Set-Cookie"))

    def test_signed_in_then_out(self):
        cookie = self.sign_in()[0].getheader("Set-Cookie").split(";")[0]
        self.assertEqual(json.loads(self.request("GET", "/api/me", headers={"Cookie": cookie})[1]), {"user": "alice"})
        self.request("POST", "/api/logout", "{}", {"Content-Type": "application/json", "Cookie": cookie})
        self.assertEqual(json.loads(self.request("GET", "/api/me", headers={"Cookie": cookie})[1]), {"user": None})

    def test_wrong_password(self):
        self.assertEqual(self.sign_in(ok=False)[0].status, 401)

    def test_only_json_from_the_page(self):
        body = urllib.parse.urlencode({"username": "alice", "password": "x"})
        for kind in ("application/x-www-form-urlencoded", "text/plain", "multipart/form-data"):
            response, _ = self.request("POST", "/api/login", body, {"Content-Type": kind})
            self.assertEqual(response.status, 415, kind)

    def test_oversized_sign_in(self):
        response, _ = self.request("POST", "/api/login", "x" * 5000, {"Content-Type": "application/json"})
        self.assertEqual(response.status, 413)

    def test_too_many_tries(self):
        for _ in range(10):
            self.sign_in(ok=False)
        self.assertEqual(self.sign_in(ok=True)[0].status, 429)

    def test_the_page_shows_the_version(self):
        for path in ("/", "/index.html"):
            body = self.request("GET", path)[1].decode()
            self.assertIn(f"Octo Rewind {app.__version__}", body, path)
            self.assertNotIn("__VERSION__", body, path)

    def test_no_files_outside_static(self):
        for path in ("/../app.py", "/%2e%2e/app.py", "/static/../app.py", "/..%2fapp.py", "/Dockerfile"):
            self.assertEqual(self.request("GET", path)[0].status, 404, path)
        self.assertEqual(self.request("GET", "/rewind.js")[0].status, 200)

    def test_nothing_from_a_sign_in_reaches_the_log(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out), \
             mock.patch.object(app, "check_account", side_effect=urllib.error.URLError("octo.invalid down")):
            response, _ = self.request("POST", "/api/login", json.dumps({"username": "alice", "password": "Sup3r-Secret"}),
                                       {"Content-Type": "application/json"})
        self.assertEqual(response.status, 502)
        log = out.getvalue()
        self.assertIn("URLError", log)
        for secret in ("Sup3r-Secret", "alice", "127.0.0.1", "octo.invalid"):
            self.assertNotIn(secret, log)

    def test_a_crash_logs_only_its_kind(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            for error in (ValueError("password=Sup3r-Secret"), BrokenPipeError("gone")):
                try:
                    raise error
                except Exception:  # noqa: BLE001
                    self.server.handle_error(None, ("203.0.113.9", 4444))
        self.assertEqual(out.getvalue(), "a request failed: ValueError\n")  # a visitor leaving: nothing


class Version(unittest.TestCase):
    def test_semantic_version(self):
        self.assertRegex(app.__version__, r"^[0-9]+\.[0-9]+\.[0-9]+$")

    def test_the_changelog_starts_with_this_version(self):
        changelog = (Path(__file__).resolve().parent.parent / "CHANGELOG.md").read_text(encoding="utf-8")
        newest = next(line for line in changelog.splitlines() if line.startswith("## "))
        self.assertTrue(newest.startswith(f"## {app.__version__} ("), f"{newest!r} is not {app.__version__}")


if __name__ == "__main__":
    unittest.main()
