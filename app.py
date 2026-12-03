# Octo Rewind - a year-in-music story for everyone on an Octo server.
# Copyright (C) 2026 Antonis (https://github.com/Antonis01)
#
# This program is free software: you can redistribute it and/or modify it under the terms of
# the GNU Affero General Public License as published by the Free Software Foundation, either
# version 3 of the License, or (at your option) any later version.
#
# This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY;
# without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
# See the GNU Affero General Public License for more details.
#
# You should have received a copy of the GNU Affero General Public License along with this
# program. If not, see <https://www.gnu.org/licenses/>.

"""Octo Rewind: a year-in-music story for each person on an Octo server.

Reads Octo's listening logs (one JSON-lines file per person under
octo-config/listening/) read-only, signs people in with their own Octo/Navidrome
account (checked with a Subsonic ping, never stored), and serves each their own
year as story slides. Covers and 30-second previews come from Deezer's public API.

Standard library only. Settings come from the environment (see README.md).
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import re
import secrets
import threading
import time
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

LISTENING_DIR = Path(os.environ.get("LISTENING_DIR", "/listening"))
CACHE_FILE = Path(os.environ.get("CACHE_FILE", "/data/deezer-cache.json"))
OCTO_URL = os.environ.get("OCTO_URL", "").rstrip("/")
PORT = int(os.environ.get("PORT", "8080"))
USE_DEEZER = os.environ.get("DEEZER", "true").lower() not in ("0", "false", "no", "off")
# The Audio Twin slide names the person on this server whose taste is closest.
SHOW_TWIN = os.environ.get("AUDIO_TWIN", "true").lower() not in ("0", "false", "no", "off")
STATIC_DIR = Path(__file__).parent / "static"
SESSION_HOURS = 12
USER_AGENT = "octo-rewind/1.0"


def local_zone() -> timezone | ZoneInfo:
    name = os.environ.get("TZ", "").strip()
    if not name:
        return timezone.utc
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        print(f"TZ={name!r} is not a known time zone; using UTC", flush=True)
        return timezone.utc


TZ = local_zone()


# ----------------------------------------------------------------------------- plays

@dataclass
class Play:
    song_id: str
    artist: str
    title: str
    album: str
    genre: str | None
    seconds: int
    is_local: bool
    hearted: bool
    app: str
    played_at: datetime  # UTC


_FRACTION = re.compile(r"\.(\d+)")


def parse_time(text: str) -> datetime | None:
    """RFC 3339 as Octo writes it ("2026-10-04T12:34:56.123456789Z"), to an aware UTC time."""
    if not text:
        return None
    text = text.strip().replace("Z", "+00:00")
    # Python reads at most 6 fraction digits; Octo may write 9.
    text = _FRACTION.sub(lambda m: "." + m.group(1)[:6].ljust(6, "0"), text, count=1)
    try:
        moment = datetime.fromisoformat(text)
    except ValueError:
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc)


def stem_to_key(stem: str) -> str | None:
    """Octo's file name back to the person's key: %XX escapes bytes."""
    out = bytearray()
    i = 0
    while i < len(stem):
        if stem[i] == "%":
            try:
                out.append(int(stem[i + 1 : i + 3], 16))
            except ValueError:
                return None
            i += 3
        else:
            out.extend(stem[i].encode())
            i += 1
    try:
        return out.decode()
    except UnicodeDecodeError:
        return None


def display_names() -> dict[str, str]:
    """Each person's name as Octo first saw it, by lowercase key."""
    try:
        meta = json.loads((LISTENING_DIR / "listening.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    names = meta.get("Names") or meta.get("names") or {}
    return {str(k).lower(): str(v) for k, v in names.items()}


def log_files() -> dict[str, Path]:
    """Every person's log, by lowercase key."""
    found: dict[str, Path] = {}
    try:
        entries = list(LISTENING_DIR.glob("*.jsonl"))
    except OSError:
        return found
    for path in entries:
        key = stem_to_key(path.stem)
        if key:
            found[key.strip().lower()] = path
    return found


HEART_LEAD = timedelta(minutes=5)
HEART_TRAIL = timedelta(minutes=30)


def read_plays(path: Path) -> list[Play]:
    plays: list[Play] = []
    hearts: list[tuple[str, datetime]] = []
    try:
        handle = path.open(encoding="utf-8")
    except OSError:
        return plays
    with handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except ValueError:
                continue
            if not isinstance(row, dict):
                continue
            if "heart" in row:
                at = parse_time(str(row.get("at", "")))
                if at:
                    hearts.append((str(row["heart"]), at))
                continue
            if row.get("source") == "internet-radio":
                continue  # a radio station's stream, not a song
            played_at = parse_time(str(row.get("playedAt", "")))
            artist = str(row.get("artist") or "").strip()
            title = str(row.get("title") or "").strip()
            if not played_at or not artist or not title:
                continue
            genre = row.get("genre")
            plays.append(
                Play(
                    song_id=str(row.get("songId") or ""),
                    artist=artist,
                    title=title,
                    album=str(row.get("album") or "").strip(),
                    genre=str(genre).strip() if genre else None,
                    seconds=max(0, int(row.get("seconds") or 0)),
                    is_local=bool(row.get("isLocal")),
                    hearted=bool(row.get("hearted")),
                    app=str(row.get("app") or ""),
                    played_at=played_at,
                )
            )
    # A heart written after its play belongs to the play it came during (as Octo folds them).
    for song_id, at in hearts:
        for play in plays:
            if (
                play.song_id == song_id
                and play.played_at - HEART_LEAD <= at <= play.played_at + timedelta(seconds=play.seconds) + HEART_TRAIL
            ):
                play.hearted = True
                break
    plays.sort(key=lambda p: p.played_at)
    return plays


# ----------------------------------------------------------------------------- the year

# How many of the year's most played songs are looked up for the slides' music.
SOUNDTRACK_SIZE = 15
# How many of each top artist's own most played songs are looked up, for their slides.
ARTIST_SONGS = 3

WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
MONTHS = ["January", "February", "March", "April", "May", "June", "July",
          "August", "September", "October", "November", "December"]


def song_key(artist: str, title: str) -> str:
    return f"{artist.lower()}\u0000{title.lower()}"


def year_bounds(year: int) -> tuple[datetime, datetime]:
    start = datetime(year, 1, 1, tzinfo=TZ).astimezone(timezone.utc)
    end = datetime(year + 1, 1, 1, tzinfo=TZ).astimezone(timezone.utc)
    return start, end


def in_year(plays: list[Play], year: int) -> list[Play]:
    start, end = year_bounds(year)
    return [p for p in plays if start <= p.played_at < end]


def years_of(plays: list[Play]) -> list[int]:
    return sorted({p.played_at.astimezone(TZ).year for p in plays}, reverse=True)


def persona(hour: int) -> dict[str, str]:
    if 5 <= hour < 11:
        return {"name": "Early Bird", "line": "Your music was up before most people."}
    if 11 <= hour < 17:
        return {"name": "Daytime Drifter", "line": "Afternoons were made for your playlists."}
    if 17 <= hour < 22:
        return {"name": "Evening Unwinder", "line": "Sunset meant it was time to press play."}
    return {"name": "Night Owl", "line": "Your best listening happened after dark."}


# On repeat: the fewest plays of one song in a day that make the slide.
REPEAT_MIN = 3
# Late-night song: played before this hour (local time), and at least this often.
LATE_NIGHT_END = 4
LATE_NIGHT_MIN = 3
# Discovery: an artist new this year counts only when this many plays came before the year,
# so a first year on record (where every artist is new) has no discovery.
DISCOVERY_HISTORY = 50

# How many of the year's most played songs date the listening age.
AGE_SONGS = 30

# Sound Status: six ways a year can sound, each with what decides it.
STATUSES = {
    "replay": ("Replay Royalty", "When you love a song, you really love it: you played your favourites again and again."),
    "wander": ("The Wanderer", "You never stayed in one place for long: artist after artist, all year."),
    "trailblazer": ("Trailblazer", "You went looking: a big share of your year was songs you found online through Octo."),
    "hearts": ("Heart Collector", "You heard it, you hearted it. Your favourites list grew all year."),
    "superfan": ("Superfan", "One artist owned your year, and you were there for every song."),
    "hopper": ("Genre Hopper", "No single sound could hold you: your genres were spread wide."),
}


def sound_status(*, plays: int, distinct_songs: int, distinct_artists: int, found_online: int,
                 hearted: int, top_artist_plays: int, genre_shares: list[int]) -> dict:
    """The status whose measure stands out most, each scaled 0 to 1 against a strong year."""
    songs = max(distinct_songs, 1)
    scores = {
        "replay": min(1.0, (plays / songs) / 12),           # 12 plays a song is a lot
        "wander": min(1.0, (distinct_artists / max(plays, 1)) / 0.25),  # a new artist every 4 plays
        "trailblazer": min(1.0, (found_online / songs) / 0.5),          # half the songs found online
        "hearts": min(1.0, (hearted / songs) / 0.3),        # a heart for 3 songs in 10
        "superfan": min(1.0, (top_artist_plays / max(plays, 1)) / 0.4),  # 40% of plays one artist
        "hopper": min(1.0, (100 - (genre_shares[0] if genre_shares else 100)) / 70),  # top genre small
    }
    key = max(scores, key=scores.get)
    name, line = STATUSES[key]
    return {"key": key, "name": name, "line": line}


# Listening Place: a real place for a sound, by words in the top genre; the first match wins.
PLACES = [
    (("laiko", "λαϊκ", "rebetiko", "ρεμπέτ", "entekhno", "έντεχν", "greek"), "A taverna in Plaka, Athens", "#0d5c8c", "#f2c14e"),
    (("techno", "house", "electronic", "edm", "dance", "trance", "drum"), "A warehouse rave in Berlin", "#141414", "#00e5ff"),
    (("hip-hop", "hip hop", "rap", "trap", "drill", "grime"), "A rooftop in Brooklyn", "#2b1a0f", "#ff9f1c"),
    (("metal", "punk", "hardcore", "grunge"), "A packed basement show in Seattle", "#1a0b0b", "#ff3b30"),
    (("rock", "indie", "alternative", "britpop", "shoegaze"), "A sweaty club in Manchester", "#1c1530", "#ff5a36"),
    (("jazz", "soul", "blues", "funk", "r&b", "rnb"), "A smoky jazz bar in New Orleans", "#2a0f1f", "#ffb347"),
    (("classical", "orchestra", "piano", "ambient", "soundtrack", "score"), "A concert hall in Vienna", "#101828", "#e8d5a3"),
    (("latin", "reggaeton", "salsa", "bachata", "cumbia"), "A beach party in San Juan", "#0b3d3a", "#ff6f91"),
    (("folk", "country", "acoustic", "americana", "singer"), "A campfire in the Rockies", "#1d2b16", "#ffb000"),
    (("psychedelic", "psych", "stoner"), "A desert festival at sunrise", "#3b1d0f", "#ffd166"),
    (("afro", "amapiano", "highlife", "world"), "A street festival in Lagos", "#173b0f", "#ffcc00"),
    (("k-pop", "kpop", "j-pop", "jpop", "anime"), "A neon arcade in Tokyo", "#140b2e", "#ff4fd8"),
    (("pop",), "A late-night drive through Los Angeles", "#2b0f3a", "#ff7eb6"),
]


def listening_place(genre: str, hour: int) -> dict:
    words = genre.lower()
    place, bg, accent = "A record shop in Lisbon", "#22301f", "#f4a259"
    for keys, name, b, a in PLACES:
        if any(k in words for k in keys):
            place, bg, accent = name, b, a
            break
    when = ("at dawn" if 5 <= hour < 11 else "in the afternoon" if 11 <= hour < 17
            else "at sunset" if 17 <= hour < 22 else "at 2 a.m.")
    return {"name": place, "when": when, "bg": bg, "accent": accent}


def summarize(plays: list[Play], year: int, everyone_minutes: list[float]) -> dict:
    """The year's story for one person's plays in that year."""
    if not plays:
        return {"year": year, "empty": True}

    local = [(p, p.played_at.astimezone(TZ)) for p in plays]
    total_seconds = sum(p.seconds for p in plays)
    minutes = round(total_seconds / 60)

    artist_plays: Counter[str] = Counter()
    artist_seconds: Counter[str] = Counter()
    artist_name: dict[str, str] = {}
    song_plays: Counter[str] = Counter()
    song_seconds: Counter[str] = Counter()
    song_info: dict[str, dict] = {}
    album_plays: Counter[str] = Counter()
    album_seconds: Counter[str] = Counter()
    album_songs: dict[str, Counter[str]] = defaultdict(Counter)
    album_info: dict[str, dict] = {}
    day_song: Counter[tuple[date, str]] = Counter()
    night_song: Counter[str] = Counter()
    first_heart: tuple[Play, datetime] | None = None
    genre_seconds: Counter[str] = Counter()
    genre_name: dict[str, str] = {}
    hour_seconds: Counter[int] = Counter()
    weekday_seconds: Counter[int] = Counter()
    month_seconds: Counter[int] = Counter()
    day_seconds: Counter[date] = Counter()
    app_seconds: Counter[str] = Counter()
    found_online: set[str] = set()
    hearted: set[str] = set()

    for play, when in local:
        a = play.artist.lower()
        artist_plays[a] += 1
        artist_seconds[a] += play.seconds
        artist_name.setdefault(a, play.artist)
        s = song_key(play.artist, play.title)
        song_plays[s] += 1
        song_seconds[s] += play.seconds
        song_info.setdefault(s, {"artist": play.artist, "title": play.title, "album": play.album})
        if play.album:
            k = f"{a}\u0000{play.album.lower()}"
            album_plays[k] += 1
            album_seconds[k] += play.seconds
            album_songs[k][s] += 1
            album_info.setdefault(k, {"artist": play.artist, "album": play.album})
        day_song[(when.date(), s)] += 1
        if when.hour < LATE_NIGHT_END:
            night_song[s] += 1
        if play.genre:
            g = play.genre.lower()
            genre_seconds[g] += play.seconds
            genre_name.setdefault(g, play.genre)
        hour_seconds[when.hour] += play.seconds
        weekday_seconds[when.weekday()] += play.seconds
        month_seconds[when.month] += play.seconds
        day_seconds[when.date()] += play.seconds
        if play.app:
            app_seconds[re.sub(r"\s+\d[\w.\-]*.*$", "", play.app).strip() or play.app] += play.seconds
        if not play.is_local:
            found_online.add(s)
        if play.hearted:
            hearted.add(s)
            first_heart = first_heart or (play, when)

    def ranked(counter: Counter[str], seconds: Counter[str]) -> list[str]:
        return sorted(counter, key=lambda k: (-counter[k], -seconds[k]))

    songs_ranked = ranked(song_plays, song_seconds)
    # Each top artist with their own most played songs, so their slides play their music.
    songs_by_artist: dict[str, list[str]] = defaultdict(list)
    for k in songs_ranked:
        songs_by_artist[song_info[k]["artist"].lower()].append(k)
    top_artists = [
        {
            "name": artist_name[k],
            "plays": artist_plays[k],
            "minutes": round(artist_seconds[k] / 60),
            "songs": [{"artist": song_info[s]["artist"], "title": song_info[s]["title"], "plays": song_plays[s]}
                      for s in songs_by_artist[k][:ARTIST_SONGS]],
        }
        for k in ranked(artist_plays, artist_seconds)[:5]
    ]
    top_songs = [
        {**song_info[k], "plays": song_plays[k], "minutes": round(song_seconds[k] / 60)}
        for k in songs_ranked[:5]
    ]
    # The songs after the top 5, for the slides' music: one song per slide.
    more_songs = [{**song_info[k], "plays": song_plays[k]} for k in songs_ranked[5:SOUNDTRACK_SIZE]]
    def song_ref(k: str) -> dict:
        return {"artist": song_info[k]["artist"], "title": song_info[k]["title"]}

    # Each top album with its own most played song, so its slide plays it.
    top_albums = [
        {
            **album_info[k],
            "plays": album_plays[k],
            "minutes": round(album_seconds[k] / 60),
            "songs": len(album_songs[k]),
            "song": song_ref(album_songs[k].most_common(1)[0][0]),
        }
        for k in sorted(album_plays, key=lambda k: (-album_plays[k], -album_seconds[k]))[:5]
    ]

    # Hearts: the year's first heart, and the hearted song played most.
    hearts = None
    if first_heart:
        play, when = first_heart
        favourite = max(hearted, key=lambda k: (song_plays[k], song_seconds[k]))
        hearts = {
            "first": {"artist": play.artist, "title": play.title, "at": when.isoformat(timespec="minutes")},
            "favourite": {**song_ref(favourite), "plays": song_plays[favourite]},
        }

    # On repeat: the most times one song played in a single day.
    on_repeat = None
    if day_song:
        (repeat_day, repeat_key), times = max(day_song.items(), key=lambda kv: kv[1])
        if times >= REPEAT_MIN:
            on_repeat = {**song_ref(repeat_key), "date": repeat_day.isoformat(), "times": times}

    # Late-night song: the song played most between midnight and 4 a.m.
    late_night = None
    if night_song:
        night_key, night_plays = night_song.most_common(1)[0]
        if night_plays >= LATE_NIGHT_MIN:
            late_night = {**song_ref(night_key), "plays": night_plays, "nightPlays": sum(night_song.values())}
    genre_total = sum(genre_seconds.values()) or 1
    top_genres = [
        {"name": genre_name[k], "share": round(100 * genre_seconds[k] / genre_total)}
        for k in sorted(genre_seconds, key=lambda k: -genre_seconds[k])[:5]
    ]

    # The longest run of days in a row with music.
    days = sorted(day_seconds)
    best_run, best_end, run = 1, days[0], 1
    for previous, current in zip(days, days[1:]):
        run = run + 1 if current - previous == timedelta(days=1) else 1
        if run > best_run:
            best_run, best_end = run, current
    streak_start = best_end - timedelta(days=best_run - 1)

    biggest_day, biggest_seconds = max(day_seconds.items(), key=lambda kv: kv[1])
    top_hour = max(hour_seconds, key=hour_seconds.get)
    top_weekday = max(weekday_seconds, key=weekday_seconds.get)
    first_play, first_when = local[0]

    rank = None
    if len(everyone_minutes) > 1:
        rank = {"place": 1 + sum(1 for m in everyone_minutes if m > minutes), "of": len(everyone_minutes)}

    # Top Song Journey: the song of the year, month by month.
    journey = None
    if songs_ranked:
        top_key = songs_ranked[0]
        by_month: Counter[int] = Counter()
        first_heard = None
        for play, when in local:
            if song_key(play.artist, play.title) == top_key:
                by_month[when.month] += 1
                first_heard = first_heard or when
        peak = max(by_month, key=by_month.get)
        journey = {
            "months": [by_month[m] for m in range(1, 13)],
            "first": first_heard.date().isoformat(),
            "peakMonth": MONTHS[peak - 1],
            "peakPlays": by_month[peak],
        }

    # Listening Receipt: each month's minutes, top song and top artist.
    month_song: dict[int, Counter[str]] = defaultdict(Counter)
    month_artist: dict[int, Counter[str]] = defaultdict(Counter)
    for play, when in local:
        month_song[when.month][song_key(play.artist, play.title)] += 1
        month_artist[when.month][play.artist.lower()] += 1
    receipt = []
    for m in range(1, 13):
        if not month_song[m]:
            continue
        s_key = month_song[m].most_common(1)[0][0]
        receipt.append({
            "month": MONTHS[m - 1],
            "minutes": round(month_seconds[m] / 60),
            "song": song_info[s_key]["title"],
            "artist": artist_name[month_artist[m].most_common(1)[0][0]],
        })

    status = sound_status(
        plays=len(plays),
        distinct_songs=len(song_plays),
        distinct_artists=len(artist_plays),
        found_online=len(found_online),
        hearted=len(hearted),
        top_artist_plays=artist_plays[ranked(artist_plays, artist_seconds)[0]],
        genre_shares=[g["share"] for g in top_genres],
    )

    return {
        # Internal, for the audio twin and listening age; removed before the story is sent.
        "_artists": dict(artist_plays),
        "_songs": {k: song_plays[k] for k in song_plays},
        "_songInfo": song_info,
        "_weights": [(song_info[k]["artist"], song_info[k]["title"], song_plays[k]) for k in songs_ranked[:AGE_SONGS]],
        "_artistNames": artist_name,
        "journey": journey,
        "receipt": receipt,
        "hearts": hearts,
        "onRepeat": on_repeat,
        "lateNight": late_night,
        "soundStatus": status,
        "place": listening_place(top_genres[0]["name"] if top_genres else "", top_hour),
        "year": year,
        "empty": False,
        "since": first_when.date().isoformat(),
        "minutes": minutes,
        "plays": len(plays),
        "distinctSongs": len(song_plays),
        "distinctArtists": len(artist_plays),
        "topArtists": top_artists,
        "topSongs": top_songs,
        "moreSongs": more_songs,
        "topAlbums": top_albums,
        "topGenres": top_genres,
        "hours": [round(hour_seconds[h] / 60) for h in range(24)],
        "months": [round(month_seconds[m] / 60) for m in range(1, 13)],
        "persona": {**persona(top_hour), "hour": top_hour},
        "topWeekday": WEEKDAYS[top_weekday],
        "topMonth": MONTHS[max(month_seconds, key=month_seconds.get) - 1],
        "streak": {"days": best_run, "from": streak_start.isoformat(), "to": best_end.isoformat()},
        "biggestDay": {"date": biggest_day.isoformat(), "minutes": round(biggest_seconds / 60)},
        "firstSong": {
            "artist": first_play.artist,
            "title": first_play.title,
            "at": first_when.isoformat(timespec="minutes"),
        },
        "foundOnline": len(found_online),
        "hearted": len(hearted),
        "topApp": max(app_seconds, key=app_seconds.get) if app_seconds else None,
        "rank": rank,
    }


# ----------------------------------------------------------------------------- Deezer

class DeezerArt:
    """Covers, artist pictures and 30 s previews from Deezer's keyless API, kept on disk."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.lock = threading.Lock()
        try:
            self.cache: dict[str, dict] = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            self.cache = {}
        # Preview links by Deezer track id, with when each expires; in memory only.
        self.previews: dict[int, tuple[str, float]] = {}
        self.pace = threading.Lock()
        self.next_at = 0.0

    # Deezer allows 50 requests in 5 seconds; this keeps well under it.
    MIN_GAP = 0.12

    def _get(self, url: str) -> dict | None:
        with self.pace:
            wait = self.next_at - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            self.next_at = time.monotonic() + self.MIN_GAP
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(request, timeout=8) as response:
                return json.loads(response.read().decode("utf-8"))
        except Exception:  # noqa: BLE001 - art is a nice extra, never a failure
            return None

    def _save(self) -> None:
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json.dumps(self.cache), encoding="utf-8")
            tmp.replace(self.path)
        except OSError:
            pass

    def track(self, artist: str, title: str) -> dict:
        """The song's cover and a fresh preview link. The cover and Deezer's track id are kept;
        preview links are signed and expire within minutes, so each is asked for anew."""
        kept = self._kept_track(artist, title)
        found = {"cover": kept.get("cover")} if kept.get("cover") else {}
        preview = self.preview(kept.get("id"))
        if preview:
            found["preview"] = preview
        return found

    def year(self, artist: str, title: str) -> int | None:
        """The year the song came out, by Deezer's release date for it; kept once found."""
        kept = self._kept_track(artist, title)
        if "year" in kept:
            return kept["year"]
        if not kept.get("id"):
            return None
        answer = self._get(f"https://api.deezer.com/track/{int(kept['id'])}")
        if answer is None:
            return None
        self._remember_preview(kept["id"], answer.get("preview"))
        match = re.match(r"(\d{4})", str(answer.get("release_date") or ""))
        year = int(match.group(1)) if match and match.group(1) != "0000" else None
        with self.lock:
            self.cache.setdefault("t:" + song_key(artist, title), {})["year"] = year
            self._save()
        return year

    def _kept_track(self, artist: str, title: str) -> dict:
        """Deezer's track id and cover for the song, searched for once and kept (misses too)."""
        key = "t:" + song_key(artist, title)
        with self.lock:
            kept = self.cache.get(key)
        if kept is None:
            query = f'artist:"{artist}" track:"{title}"'
            answer = self._get("https://api.deezer.com/search?limit=1&q=" + urllib.parse.quote(query))
            if not answer or not answer.get("data"):
                answer = self._get("https://api.deezer.com/search?limit=1&q=" + urllib.parse.quote(f"{artist} {title}"))
            hit = (answer or {}).get("data") or []
            kept = {}
            if hit:
                first = hit[0]
                kept = {"id": first.get("id"), "cover": (first.get("album") or {}).get("cover_xl")}
                self._remember_preview(first.get("id"), first.get("preview"))
            if answer is not None:  # keep misses too, but not network failures
                with self.lock:
                    self.cache[key] = kept
                    self._save()
        return kept

    def preview(self, track_id: int | None) -> str | None:
        """A preview link for Deezer's track, asked for again once the last one is near expiry."""
        if not track_id:
            return None
        with self.lock:
            link, expires = self.previews.get(track_id, (None, 0.0))
        if link and expires - time.time() > 120:
            return link
        answer = self._get(f"https://api.deezer.com/track/{int(track_id)}")
        return self._remember_preview(track_id, (answer or {}).get("preview"))

    def _remember_preview(self, track_id: int | None, link: str | None) -> str | None:
        if not track_id or not link:
            return None
        match = re.search(r"exp=(\d+)", link)
        expires = float(match.group(1)) if match else time.time() + 600
        with self.lock:
            self.previews[track_id] = (link, expires)
        return link

    def album(self, artist: str, title: str) -> dict:
        key = "l:" + song_key(artist, title)
        with self.lock:
            if key in self.cache:
                return self.cache[key]
        query = f'artist:"{artist}" album:"{title}"'
        answer = self._get("https://api.deezer.com/search/album?limit=1&q=" + urllib.parse.quote(query))
        if not answer or not answer.get("data"):
            answer = self._get("https://api.deezer.com/search/album?limit=1&q=" + urllib.parse.quote(f"{artist} {title}"))
        hit = (answer or {}).get("data") or []
        found = {"cover": hit[0].get("cover_xl")} if hit and hit[0].get("cover_xl") else {}
        if answer is not None:
            with self.lock:
                self.cache[key] = found
                self._save()
        return found

    def artist(self, name: str) -> dict:
        key = "a:" + name.lower()
        with self.lock:
            if key in self.cache:
                return self.cache[key]
        answer = self._get("https://api.deezer.com/search/artist?limit=1&q=" + urllib.parse.quote(name))
        hit = (answer or {}).get("data") or []
        found = {"picture": hit[0].get("picture_xl")} if hit else {}
        if answer is not None:
            with self.lock:
                self.cache[key] = found
                self._save()
        return found


ART = DeezerArt(CACHE_FILE)


def decorate(story: dict) -> dict:
    """Adds Deezer art and previews to the songs and artists the story shows."""
    if story.get("empty"):
        return story
    story["soundtrack"] = []
    if not USE_DEEZER:
        return story
    with ThreadPoolExecutor(max_workers=6) as pool:
        songs = list(pool.map(lambda s: ART.track(s["artist"], s["title"]), story["topSongs"]))
        more = list(pool.map(lambda s: ART.track(s["artist"], s["title"]), story["moreSongs"]))
        artists = list(pool.map(lambda a: ART.artist(a["name"]), story["topArtists"]))
        albums = list(pool.map(lambda a: ART.album(a["artist"], a["album"]), story["topAlbums"][:1]))
        found = story.get("discovery")
        found_art = pool.submit(ART.artist, found["name"]) if found else None
        # Every song a slide shows, so the slide can play it: each top artist's own most
        # played songs, the first song of the year, the time machine's songs, the top album's,
        # the hearts, on repeat, late-night and discovery songs.
        shown = [song for artist in story["topArtists"] for song in artist["songs"]]
        shown.append(story["firstSong"])
        shown.extend(past["song"] for past in story.get("timeMachine") or [])
        shown.extend(album["song"] for album in story["topAlbums"][:1])
        if story.get("hearts"):
            shown.extend([story["hearts"]["first"], story["hearts"]["favourite"]])
        shown.extend(s for s in (story.get("onRepeat"), story.get("lateNight")) if s)
        if found:
            shown.append(found["song"])
        shown_art = list(pool.map(lambda s: ART.track(s["artist"], s["title"]), shown))
    for song, art in zip(shown, shown_art):
        song.update({k: v for k, v in art.items() if k in ("cover", "preview")})
    for song, art in zip(story["topSongs"], songs):
        song.update({k: v for k, v in art.items() if k in ("cover", "preview")})
    for song, art in zip(story["moreSongs"], more):
        song.update({k: v for k, v in art.items() if k in ("cover", "preview")})
    # The slides' music: every one of the year's top songs Deezer has a preview of, most
    # played first.
    story["soundtrack"] = [
        {"artist": s["artist"], "title": s["title"], "preview": s["preview"], "cover": s.get("cover")}
        for s in story["topSongs"] + story["moreSongs"]
        if s.get("preview")
    ]
    for artist, art in zip(story["topArtists"], artists):
        if art.get("picture"):
            artist["picture"] = art["picture"]
    for album, art in zip(story["topAlbums"], albums):
        if art.get("cover"):
            album["cover"] = art["cover"]
    if found_art and found_art.result().get("picture"):
        found["picture"] = found_art.result()["picture"]
    twin = story.get("twin")
    if twin and twin.get("song"):
        twin["song"].update(ART.track(twin["song"]["artist"], twin["song"]["title"]))
    return story


# The age the songs we love most usually come from: music heard at about 18 stays with us
# (the "reminiscence bump"), so a year of songs from 2010 sounds like someone 18 in 2010.
FORMATIVE_AGE = 18


def listening_age(weights: list[tuple[str, str, int]], year: int) -> dict | None:
    """The age the year sounds like: the release year half of its plays came before
    (weighted by plays), taken as the year its listener was 18."""
    dated: list[tuple[int, int]] = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        years = list(pool.map(lambda w: ART.year(w[0], w[1]), weights))
    for (_, _, plays), released in zip(weights, years):
        if released and 1900 < released <= year:
            dated.append((released, plays))
    if len(dated) < 5:
        return None
    dated.sort()
    half = sum(p for _, p in dated) / 2
    running = 0
    middle = dated[-1][0]
    for released, plays in dated:
        running += plays
        if running >= half:
            middle = released
            break
    age = max(10, min(99, year - middle + FORMATIVE_AGE))
    decade = middle // 10 * 10
    return {"age": age, "middleYear": middle, "decade": f"{decade}s", "dated": len(dated)}


def audio_twin(mine: dict, others: dict[str, dict]) -> dict | None:
    """The person on this server whose year sounds most like this one: cosine similarity of
    plays by artist. With the artists both played most, and their most played song this
    person never played."""
    a = mine["_artists"]
    norm_a = sum(v * v for v in a.values()) ** 0.5
    best = None
    for name, other in others.items():
        b = other["_artists"]
        norm_b = sum(v * v for v in b.values()) ** 0.5
        if not norm_a or not norm_b:
            continue
        score = sum(a[k] * b[k] for k in a.keys() & b.keys()) / (norm_a * norm_b)
        if best is None or score > best[0]:
            best = (score, name, other)
    if best is None or best[0] < 0.05:
        return None
    score, name, other = best
    shared = sorted(a.keys() & other["_artists"].keys(), key=lambda k: -(a[k] + other["_artists"][k]))
    artist_names = {k.lower(): v["artist"] for v in mine["_songInfo"].values() for k in [v["artist"]]}
    pick = next((k for k in sorted(other["_songs"], key=lambda k: -other["_songs"][k]) if k not in mine["_songs"]), None)
    song = None
    if pick:
        info = other["_songInfo"][pick]
        song = {"artist": info["artist"], "title": info["title"]}
    return {
        "name": name,
        "match": round(100 * score),
        "shared": [artist_names.get(k, k) for k in shared[:3]],
        "song": song,
    }


def time_machine(plays: list[Play], year: int) -> list[dict]:
    """Each earlier year still on record: its minutes, top artist and top song."""
    earlier = []
    for past in sorted({p.played_at.astimezone(TZ).year for p in plays if p.played_at.astimezone(TZ).year < year}):
        those = in_year(plays, past)
        if len(those) < 20:
            continue
        artists = Counter(p.artist for p in those)
        songs = Counter((p.artist, p.title) for p in those)
        (song_artist, song_title), _ = songs.most_common(1)[0]
        earlier.append({
            "year": past,
            "minutes": round(sum(p.seconds for p in those) / 60),
            "artist": artists.most_common(1)[0][0],
            "song": {"artist": song_artist, "title": song_title},
        })
    return earlier


def discovery(plays: list[Play], year: int, story: dict) -> dict | None:
    """The artist first played this year (in all the history on record) who was played most
    this year, with the day they were first played and their most played song."""
    start, _ = year_bounds(year)
    if sum(1 for p in plays if p.played_at < start) < DISCOVERY_HISTORY:
        return None
    first_seen: dict[str, datetime] = {}
    for play in plays:  # oldest first
        first_seen.setdefault(play.artist.lower(), play.played_at)
    counts = story["_artists"]
    ranked = sorted(counts, key=lambda k: -counts[k])
    for place, k in enumerate(ranked, 1):
        if first_seen.get(k, start) < start:
            continue
        songs = [s for s in story["_songs"] if story["_songInfo"][s]["artist"].lower() == k]
        top = max(songs, key=lambda s: story["_songs"][s])
        info = story["_songInfo"][top]
        return {
            "name": story["_artistNames"][k],
            "first": first_seen[k].astimezone(TZ).date().isoformat(),
            "plays": counts[k],
            "place": place,
            "song": {"artist": info["artist"], "title": info["title"]},
        }
    return None


# ----------------------------------------------------------------------------- stories

def story_for(user_key: str, year: int | None) -> dict:
    files = log_files()
    path = files.get(user_key)
    if not path:
        return {"year": year or datetime.now(TZ).year, "empty": True, "years": [], "name": user_key}
    plays = read_plays(path)
    years = years_of(plays)
    if year is None:
        year = years[0] if years else datetime.now(TZ).year
    mine = in_year(plays, year)
    my_minutes = sum(p.seconds for p in mine) / 60
    names = display_names()
    everyone = []
    others: dict[str, dict] = {}
    for key, other in files.items():
        if key == user_key:
            everyone.append(my_minutes)
            continue
        theirs = in_year(read_plays(other), year)
        minutes = sum(p.seconds for p in theirs) / 60
        if minutes > 0:
            everyone.append(minutes)
        if len(theirs) >= 20:
            others[names.get(key, key)] = summarize(theirs, year, [])
    story = summarize(mine, year, [round(m) for m in everyone])
    story["years"] = years
    story["name"] = names.get(user_key, user_key)
    if story.get("empty"):
        return story
    story["twin"] = audio_twin(story, others) if SHOW_TWIN else None
    story["timeMachine"] = time_machine(plays, year)
    story["discovery"] = discovery(plays, year, story)
    story = decorate(story)
    if USE_DEEZER:
        story["listeningAge"] = listening_age(story["_weights"], year)
        last = in_year(plays, year - 1)
        if story["listeningAge"] and len(last) >= 50:
            before = summarize(last, year - 1, [])
            then = listening_age(before["_weights"], year - 1)
            if then:
                story["listeningAge"]["lastYear"] = then["age"]
    for internal in [k for k in story if k.startswith("_")]:
        del story[internal]
    return story


# ----------------------------------------------------------------------------- sign-in

SECRET = secrets.token_bytes(32)
_attempts: dict[str, list[float]] = defaultdict(list)
_attempts_lock = threading.Lock()
# Sessions signed out before they ran out, by signature, with when each would have run out.
_ended: dict[str, float] = {}
_ended_lock = threading.Lock()


def too_many_attempts(address: str) -> bool:
    now = time.time()
    with _attempts_lock:
        # Addresses with no recent tries are forgotten, so the list cannot grow without end.
        for other in [a for a, times in _attempts.items() if a != address and all(now - t >= 300 for t in times)]:
            del _attempts[other]
        recent = [t for t in _attempts[address] if now - t < 300]
        _attempts[address] = recent
        if len(recent) >= 10:
            return True
        recent.append(now)
        return False


def end_session(value: str) -> None:
    """Signing out: the session stops working here too, not only in the browser that held it."""
    try:
        _, expires, signature = value.rsplit(".", 2)
        until = float(expires)
    except ValueError:
        return
    now = time.time()
    with _ended_lock:
        for gone in [k for k, t in _ended.items() if t < now]:
            del _ended[gone]
        _ended[signature] = until


def check_account(username: str, password: str) -> bool:
    """Asks Octo (which asks Navidrome) whether this username and password sign in."""
    if not OCTO_URL:
        raise RuntimeError("OCTO_URL is not set")
    salt = secrets.token_hex(8)
    token = hashlib.md5((password + salt).encode("utf-8")).hexdigest()  # noqa: S324 - Subsonic's scheme
    query = urllib.parse.urlencode(
        {"u": username, "t": token, "s": salt, "v": "1.16.1", "c": "octo-rewind", "f": "json"}
    )
    request = urllib.request.Request(f"{OCTO_URL}/rest/ping.view?{query}", headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=10) as response:
        answer = json.loads(response.read().decode("utf-8"))
    return (answer.get("subsonic-response") or {}).get("status") == "ok"


def make_session(user_key: str) -> str:
    expires = str(int(time.time()) + SESSION_HOURS * 3600)
    payload = urllib.parse.quote(user_key, safe="") + "." + expires
    signature = hmac.new(SECRET, payload.encode(), hashlib.sha256).hexdigest()
    return payload + "." + signature


def read_session(value: str) -> str | None:
    try:
        quoted, expires, signature = value.rsplit(".", 2)
    except ValueError:
        return None
    payload = quoted + "." + expires
    expected = hmac.new(SECRET, payload.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, signature) or not expires.isascii() or not expires.isdigit():
        return None
    if int(expires) < time.time():
        return None
    with _ended_lock:
        if signature in _ended:
            return None
    return urllib.parse.unquote(quoted)


# ----------------------------------------------------------------------------- the shared image

# Only Deezer's own cover and artist pictures, by the exact shape of their addresses, so this
# can't be used to fetch anything else.
COVER_URL = re.compile(
    r"https://(?:cdn-images|e-cdns-images)\.dzcdn\.net/images/(?:cover|artist)/[0-9a-f]{32}/[0-9]{2,4}x[0-9]{2,4}-[0-9a-z-]{1,40}\.jpg"
)
COVER_MAX_BYTES = 2_000_000


class _NoRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):  # a redirect is an error: it could lead anywhere
        return None


_COVER_OPENER = urllib.request.build_opener(_NoRedirects)


def fetch_cover(address: str) -> bytes | None:
    """A Deezer cover for the summary picture, fetched by the server. The browser can't draw a
    cover it loaded from Deezer into a picture unless it asks Deezer's leave, and that request
    would tell Deezer this server's address; fetched here, it comes from the server instead."""
    if not COVER_URL.fullmatch(address) or not USE_DEEZER:
        return None
    request = urllib.request.Request(address, headers={"User-Agent": USER_AGENT})
    try:
        with _COVER_OPENER.open(request, timeout=8) as response:
            if response.status != 200 or response.headers.get_content_type() != "image/jpeg":
                return None
            body = response.read(COVER_MAX_BYTES + 1)
    except Exception:  # noqa: BLE001 - the picture is then made without the cover
        return None
    return body if len(body) <= COVER_MAX_BYTES else None


# ----------------------------------------------------------------------------- HTTP

# What the page may load: its own files, plus Deezer's covers and previews (data: for the moment
# of silence that unlocks a phone's players). It cannot be framed by another site, and sends no
# address of this server along when it loads Deezer's files.
SECURITY_HEADERS = {
    "Content-Security-Policy": "; ".join([
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https://*.dzcdn.net",
        "media-src 'self' data: https://*.dzcdn.net",
        "connect-src 'self'",
        "manifest-src 'self'",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]),
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
}

# The newest and oldest year a Rewind can be asked for.
YEARS = (1970, 2999)

CONTENT_TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
                 ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml",
                 ".png": "image/png", ".webmanifest": "application/manifest+json"}


class Handler(BaseHTTPRequestHandler):
    server_version = "octo-rewind"
    sys_version = ""
    # A connection that sends nothing for this long is closed, so it cannot hold a thread.
    timeout = 20

    def log_message(self, fmt: str, *args) -> None:  # quieter: no per-request lines
        pass

    def _send(self, status: int, body: bytes, content_type: str, extra: dict | None = None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for name, value in SECURITY_HEADERS.items():
            self.send_header(name, value)
        for name, value in (extra or {}).items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def _json(self, status: int, data: dict, extra: dict | None = None) -> None:
        self._send(status, json.dumps(data).encode("utf-8"), "application/json", extra)

    def _session(self) -> str | None:
        try:
            morsel = SimpleCookie(self.headers.get("Cookie", "")).get("rewind")
        except Exception:  # noqa: BLE001 - a cookie header that cannot be read is no session
            return None
        return morsel.value if morsel else None

    def _user(self) -> str | None:
        session = self._session()
        return read_session(session) if session else None

    def _cookie(self, value: str, max_age: int) -> str:
        """The session cookie: never readable by scripts, never sent by other sites' requests, and
        only over HTTPS when the page was reached over HTTPS (behind a reverse proxy)."""
        secure = "; Secure" if self.headers.get("X-Forwarded-Proto", "").lower() == "https" else ""
        return f"rewind={value}; Path=/; Max-Age={max_age}; HttpOnly; SameSite=Strict{secure}"

    def _from_this_page(self) -> bool:
        """A sign-in or sign-out comes from this page's own script: JSON, which another site
        cannot send without the browser asking this server first (and it answers no)."""
        return self.headers.get("Content-Type", "").split(";")[0].strip().lower() == "application/json"

    def do_GET(self) -> None:  # noqa: N802
        url = urllib.parse.urlparse(self.path)
        if url.path == "/api/me":
            user = self._user()
            return self._json(200, {"user": user})
        if url.path == "/api/rewind":
            user = self._user()
            if not user:
                return self._json(401, {"error": "Sign in first."})
            asked = urllib.parse.parse_qs(url.query).get("year", [""])[0]
            year = None
            if re.fullmatch(r"[0-9]{4}", asked) and YEARS[0] <= int(asked) <= YEARS[1]:
                year = int(asked)
            try:
                return self._json(200, story_for(user, year))
            except Exception as error:  # noqa: BLE001 - one bad file must not show a traceback
                print(f"could not build a rewind: {type(error).__name__}: {error}", flush=True)
                return self._json(500, {"error": "Something went wrong building your year."})
        if url.path == "/api/cover":
            if not self._user():
                return self._json(401, {"error": "Sign in first."})
            image = fetch_cover(urllib.parse.parse_qs(url.query).get("u", [""])[0])
            if image is None:
                return self._send(404, b"Not found", "text/plain")
            return self._send(200, image, "image/jpeg")
        if url.path == "/healthz":
            return self._send(200, b"ok", "text/plain")
        name = "index.html" if url.path in ("/", "") else url.path.lstrip("/")
        path = (STATIC_DIR / name).resolve()
        if STATIC_DIR.resolve() not in path.parents or not path.is_file():
            return self._send(404, b"Not found", "text/plain")
        self._send(200, path.read_bytes(), CONTENT_TYPES.get(path.suffix, "application/octet-stream"))

    def do_POST(self) -> None:  # noqa: N802
        url = urllib.parse.urlparse(self.path)
        if url.path not in ("/api/login", "/api/logout"):
            return self._send(404, b"Not found", "text/plain")
        if not self._from_this_page():
            return self._json(415, {"error": "Bad request."})
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            return self._json(400, {"error": "Bad request."})
        if not 0 <= length <= 4096:
            return self._json(413, {"error": "Bad request."})
        raw = self.rfile.read(length) if length else b""
        if url.path == "/api/logout":
            session = self._session()
            if session:
                end_session(session)
            return self._json(200, {"ok": True}, {"Set-Cookie": self._cookie("", 0)})
        address = self.client_address[0]
        if too_many_attempts(address):
            return self._json(429, {"error": "Too many tries. Wait a few minutes."})
        try:
            body = json.loads(raw or b"{}")
            username = str(body.get("username", "")).strip()
            password = str(body.get("password", ""))
        except (ValueError, AttributeError):
            return self._json(400, {"error": "Bad request."})
        if len(username) > 200 or len(password) > 1000:
            return self._json(400, {"error": "Bad request."})
        if not username or not password:
            return self._json(400, {"error": "Enter your username and password."})
        try:
            ok = check_account(username, password)
        except Exception as error:  # noqa: BLE001
            # Only the kind of failure: never the username, password or address asked.
            print(f"sign-in check could not reach Octo: {type(error).__name__}", flush=True)
            return self._json(502, {"error": "Could not reach Octo to check your account."})
        if not ok:
            return self._json(401, {"error": "Wrong username or password."})
        session = make_session(username.lower())
        self._json(200, {"user": username.lower()}, {"Set-Cookie": self._cookie(session, SESSION_HOURS * 3600)})


def main() -> None:
    if not OCTO_URL:
        print("Warning: OCTO_URL is not set, so nobody can sign in.", flush=True)
    if not LISTENING_DIR.is_dir():
        print(f"Warning: {LISTENING_DIR} is not a folder; mount Octo's listening folder there.", flush=True)
    print(f"Octo Rewind on port {PORT}, reading {LISTENING_DIR}, time zone {TZ}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
