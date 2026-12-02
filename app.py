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
    album_info: dict[str, dict] = {}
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
            album_info.setdefault(k, {"artist": play.artist, "album": play.album})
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

    def ranked(counter: Counter[str], seconds: Counter[str]) -> list[str]:
        return sorted(counter, key=lambda k: (-counter[k], -seconds[k]))

    top_artists = [
        {"name": artist_name[k], "plays": artist_plays[k], "minutes": round(artist_seconds[k] / 60)}
        for k in ranked(artist_plays, artist_seconds)[:5]
    ]
    songs_ranked = ranked(song_plays, song_seconds)
    top_songs = [
        {**song_info[k], "plays": song_plays[k], "minutes": round(song_seconds[k] / 60)}
        for k in songs_ranked[:5]
    ]
    # The songs after the top 5, for the slides' music: one song per slide.
    more_songs = [{**song_info[k], "plays": song_plays[k]} for k in songs_ranked[5:SOUNDTRACK_SIZE]]
    top_albums = [
        {**album_info[k], "plays": album_plays[k]}
        for k in sorted(album_plays, key=lambda k: -album_plays[k])[:5]
    ]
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

    return {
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

    def _get(self, url: str) -> dict | None:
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
        found = {"cover": kept.get("cover")} if kept.get("cover") else {}
        preview = self.preview(kept.get("id"))
        if preview:
            found["preview"] = preview
        return found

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
        # Each top artist's own most played song, for the artist slide's music.
        top_song_of = {}
        for song in story["topSongs"]:
            top_song_of.setdefault(song["artist"].lower(), song)
        first = story["topArtists"][0] if story["topArtists"] else None
        artist_song = None
        if first:
            pick = top_song_of.get(first["name"].lower())
            if pick:
                artist_song = ART.track(pick["artist"], pick["title"])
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
    if first and artist_song and artist_song.get("preview"):
        first["preview"] = artist_song["preview"]
    return story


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
    everyone = []
    for key, other in files.items():
        if key == user_key:
            everyone.append(my_minutes)
            continue
        minutes = sum(p.seconds for p in in_year(read_plays(other), year)) / 60
        if minutes > 0:
            everyone.append(minutes)
    story = summarize(mine, year, [round(m) for m in everyone])
    story["years"] = years
    story["name"] = display_names().get(user_key, user_key)
    return decorate(story)


# ----------------------------------------------------------------------------- sign-in

SECRET = secrets.token_bytes(32)
_attempts: dict[str, list[float]] = defaultdict(list)
_attempts_lock = threading.Lock()


def too_many_attempts(address: str) -> bool:
    now = time.time()
    with _attempts_lock:
        recent = [t for t in _attempts[address] if now - t < 300]
        _attempts[address] = recent
        if len(recent) >= 10:
            return True
        recent.append(now)
        return False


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
    if not hmac.compare_digest(expected, signature) or not expires.isdigit() or int(expires) < time.time():
        return None
    return urllib.parse.unquote(quoted)


# ----------------------------------------------------------------------------- HTTP

CONTENT_TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
                 ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml"}


class Handler(BaseHTTPRequestHandler):
    server_version = "octo-rewind"

    def log_message(self, fmt: str, *args) -> None:  # quieter: no per-request lines
        pass

    def _send(self, status: int, body: bytes, content_type: str, extra: dict | None = None) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        for name, value in (extra or {}).items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def _json(self, status: int, data: dict, extra: dict | None = None) -> None:
        self._send(status, json.dumps(data).encode("utf-8"), "application/json", extra)

    def _user(self) -> str | None:
        cookie = SimpleCookie(self.headers.get("Cookie", ""))
        morsel = cookie.get("rewind")
        return read_session(morsel.value) if morsel else None

    def do_GET(self) -> None:  # noqa: N802
        url = urllib.parse.urlparse(self.path)
        if url.path == "/api/me":
            user = self._user()
            return self._json(200, {"user": user})
        if url.path == "/api/rewind":
            user = self._user()
            if not user:
                return self._json(401, {"error": "Sign in first."})
            params = urllib.parse.parse_qs(url.query)
            year = None
            if params.get("year", [""])[0].isdigit():
                year = int(params["year"][0])
            return self._json(200, story_for(user, year))
        if url.path == "/healthz":
            return self._send(200, b"ok", "text/plain")
        name = "index.html" if url.path in ("/", "") else url.path.lstrip("/")
        path = (STATIC_DIR / name).resolve()
        if STATIC_DIR.resolve() not in path.parents or not path.is_file():
            return self._send(404, b"Not found", "text/plain")
        self._send(200, path.read_bytes(), CONTENT_TYPES.get(path.suffix, "application/octet-stream"))

    def do_POST(self) -> None:  # noqa: N802
        url = urllib.parse.urlparse(self.path)
        if url.path == "/api/logout":
            return self._json(200, {"ok": True}, {"Set-Cookie": "rewind=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"})
        if url.path != "/api/login":
            return self._send(404, b"Not found", "text/plain")
        address = self.client_address[0]
        if too_many_attempts(address):
            return self._json(429, {"error": "Too many tries. Wait a few minutes."})
        length = min(int(self.headers.get("Content-Length") or 0), 4096)
        try:
            body = json.loads(self.rfile.read(length) or b"{}")
            username = str(body.get("username", "")).strip()
            password = str(body.get("password", ""))
        except (ValueError, AttributeError):
            return self._json(400, {"error": "Bad request."})
        if not username or not password:
            return self._json(400, {"error": "Enter your username and password."})
        try:
            ok = check_account(username, password)
        except Exception as error:  # noqa: BLE001
            print(f"sign-in check failed: {error}", flush=True)
            return self._json(502, {"error": "Could not reach Octo to check your account."})
        if not ok:
            return self._json(401, {"error": "Wrong username or password."})
        session = make_session(username.lower())
        cookie = f"rewind={session}; Path=/; Max-Age={SESSION_HOURS * 3600}; HttpOnly; SameSite=Lax"
        self._json(200, {"user": username.lower()}, {"Set-Cookie": cookie})


def main() -> None:
    if not OCTO_URL:
        print("Warning: OCTO_URL is not set, so nobody can sign in.", flush=True)
    if not LISTENING_DIR.is_dir():
        print(f"Warning: {LISTENING_DIR} is not a folder; mount Octo's listening folder there.", flush=True)
    print(f"Octo Rewind on port {PORT}, reading {LISTENING_DIR}, time zone {TZ}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
