# Octo Rewind

**A year-in-music story for everyone on your [Octo](https://github.com/winters27/octo) server.**

Each person signs in with their own account and gets their year as full-screen slides they
swipe through like short videos: minutes listened, top artists and songs, listening age,
genres, streaks, a receipt and more. A 30-second preview of a song plays on every slide.

Octo Rewind runs as its own small container next to Octo. It only *reads* the listening
history Octo already keeps, and needs no changes to Octo.

<p align="center">
  <img src="docs/sign-in.png" alt="The sign-in page: Octo Rewind, with username and password fields" width="250">
  &nbsp;
  <img src="docs/minutes.png" alt="A slide: this year you listened for 6,501 minutes, over the playing song's cover, blurred, with the song shown at the bottom" width="250">
  &nbsp;
  <img src="docs/pack.png" alt="The card pack: a foil pack of your top artists to rip open, with three mystery cards on its face" width="250">
</p>
<p align="center"><sub>Sign in with your Octo account, then swipe through your year, and rip open your top artists as a pack of cards. The song playing is shown at the bottom.</sub></p>

> Inspired by Spotify Wrapped. Octo Rewind isn't affiliated with Spotify, Octo or Deezer.

## Contents

- [What's in a Rewind](#whats-in-a-rewind)
- [On your phone](#on-your-phone)
- [Requirements](#requirements)
- [Install](#install)
- [Settings](#settings)
- [How it works](#how-it-works)
- [Privacy and security](#privacy-and-security)
- [Updating](#updating)
- [Building and running without Docker](#building-and-running-without-docker)
- [Troubleshooting](#troubleshooting)
- [Project layout](#project-layout)
- [License](#license)

## What's in a Rewind

The slides, in order. A slide whose data is missing is skipped.

| Slide | What it shows |
|---|---|
| **Intro** | Your name and the year, with a year picker when more than one year is on record |
| **Minutes** | Total minutes listened, as days, and the number of plays |
| **Listening age** | The age your year "sounds like", from the release years of the songs you played most |
| **Rank** | Where you rank by minutes among the people on your server, with no names |
| **Genres** | Your top 5 genres and their share |
| **Card pack** | Rip open a pack of your top 5 artists as cards, then swipe through them from #5 to #1. Each card has the artist's photo, plays, minutes, share of your year and top song. Share or save them as a picture |
| **Top artist** | Your #1 artist with their photo, playing one of their most played songs |
| **Top artists** | Your top 5 artists |
| **Guess your song of the year** | Pick your #1 song from your top 3 before it's revealed |
| **Song of the year** | Your #1 song with its cover, playing it |
| **Top song journey** | Your #1 song month by month: when you first played it and when it peaked |
| **Top songs** | Your top 5 songs |
| **Album of the year** | Your most played album (at least 5 plays), its plays, songs and minutes, playing its most played song |
| **Listening personality** | Early Bird, Daytime Drifter, Evening Unwinder or Night Owl, with a 24-hour chart |
| **Late-night song** | The song you played most between midnight and 4 a.m. (at least 3 times) |
| **Sound status** | One of six: Replay Royalty, The Wanderer, Trailblazer, Heart Collector, Superfan, Genre Hopper |
| **Biggest month** | Minutes per month, and your favourite weekday |
| **Streak** | Your longest run of days in a row with music, and your biggest day |
| **On repeat** | The most times you played one song in a single day (at least 3) |
| **First song** | The first song you played that year |
| **Exploring** | Different artists and songs, songs found online through Octo, songs you hearted, and the app you played on most. Plays Octo couldn't tell the app of (such as those it copied in from its radio history) count as "Unknown app", which is shown only when no play names its app |
| **Hearts** | Your first heart of the year, and the hearted song you played most |
| **Audio twin** | The person on your server whose taste is closest to yours, the artists you share, and a song of theirs you haven't heard (it plays) |
| **Listening place** | A real-world place that fits your top genre and the time of day you listen most |
| **Listening receipt** | A printed-style receipt with each month's top song and minutes |
| **Summary** | A card with everything in one place. On a phone, **Share** opens the phone's own share menu (Android's or iOS's) with a 1080 × 1920 picture for a story post, a chat or the photos. On a computer, **Save image** downloads it |

**Controls**
- **Swiping:** swipe up for the next slide and down to go back. On a computer, use the mouse wheel or the arrow keys.
- **Playback:** slides move on by themselves, and a bar along the bottom of the screen fills as the slide on screen runs. Tap or press Space to pause; press M to mute.
- **Reduce motion:** a tick under **Play my year** stops every animation: slides, numbers and cards appear without moving, and the glitter stays still. Nothing slides between slides either: a swipe, the wheel, the arrow keys and the slides moving on by themselves all fade one slide out and the next in, in its place. Dragging the pack and the cards still follows your finger. It starts out ticked when your phone or computer is set to reduce motion, and your choice is remembered on that device.
- **Guess slides** wait for your answer (or a swipe), show whether you were right, then move on. Their music is never by, or one of, the choices.
- **The card pack:** swipe across the top of the pack to rip it open, then swipe each card left or right for the next one. It waits for you (or a swipe up), then moves on 12 seconds after your #1 is out.

**Music**
- Each slide plays the song it shows: the song of the year on its slides, and a shown artist's own most played song on theirs.
- The new slides do the same: the album slide plays the album's most played song, and the hearts, on repeat and late-night slides play the song they show.
- Every other slide plays the next of your top songs, so the music changes on every slide. On a guess slide, that song is never one of the choices or by one of them.
- On the card pack, the music is by none of your top artists until a card turns. Each card then plays its artist's own song.
- The song playing is shown at the bottom of the screen.
- Behind each slide is the playing song's cover, blurred, fading into a solid grayish-black at the bottom. The top artists and top songs lists keep a plain solid colour so they're easy to read, and a slide whose song has no cover keeps its own colours. Slides with a solid colour have glitter twinkling in the background.

## On your phone

On a phone, Rewind fills the whole screen. It also works as a **web app**: add it to your home
screen and it opens like an app, full screen without the browser's bars, with its own
"Rewind" icon.

- **iPhone:** open Rewind in Safari, then tap **Share → Add to Home Screen**.
- **Android:** open Rewind in Chrome, then use the menu's **Add to Home screen** (or
  **Install app**).

> **Only tested on iPhone.** The phone layout and the web app have been tested on an iPhone
> only. Android and other phones should work, but haven't been tried. On Android, Chrome
> only opens the home-screen app full screen when Rewind is reached over **HTTPS**; over
> plain HTTP the icon opens it in a normal browser tab.

If the home-screen app looks out of date after you update Rewind, remove it from the home
screen and add it again: iPhones keep their own copy of a web app's settings.

On a computer, the slides' text, timer and buttons stay in a phone-shaped column in the middle
of the window, and each slide's colour, glitter or blurred album art fills the whole window
behind it.

## Requirements

- **Octo**, with its listening history on. That's the default (`Listening:Enabled`). Octo
  records a play in `octo-config/listening/<user>.jsonl` each time someone finishes a song.
- **Plays kept for a year:** set **Listening → KeepDays** to **365** in Octo's dashboard
  settings. The default is 90 days, which leaves a Rewind with only the last three months.
  Octo deletes older plays, and Rewind can only show what Octo still keeps.
- **Docker with Compose** on the machine that has Octo's config folder.
- **Internet access** from the container to `api.deezer.com`, for covers, previews and
  release years. This is optional; see `DEEZER` below.

## Install

1. **Get the files**, on the machine that runs Octo:

   ```bash
   git clone https://github.com/Antonis01/octo-rewind.git
   cd octo-rewind
   ```

   With Dockge, put the folder in your stacks folder (for example `/opt/stacks/octo-rewind`),
   and it shows up as a stack of its own.

2. **Create `.env`** from the example and fill it in:

   ```bash
   cp .env.example .env
   ```

   ```ini
   # The address Octo answers on, as your music apps use it (not localhost)
   OCTO_URL=http://192.168.X.X:5274
   # Your time zone
   TZ=Europe/Athens
   # Octo's listening folder on this machine
   LISTENING_DIR=/path/to/octo/octo-config/listening
   ```

3. **Build and start:**

   ```bash
   docker compose up -d --build
   ```

   The image is Python with three static files and nothing to compile, so it builds in
   seconds even on a small server.

4. **Open** `http://<server IP>:5280` and sign in with your Octo username and password.

The first time each person opens their Rewind takes about 5–10 seconds while covers and
release years are looked up. After that it opens at once.

## Settings

Set these in `.env`; `compose.yaml` reads them.

| Variable | Default | What it does |
|---|---|---|
| `OCTO_URL` | (required) | Octo's address, used to check sign-ins. It has to work from inside a container, so use the LAN IP or hostname, not `localhost`. |
| `TZ` | `UTC` | Your time zone, as a name like `Europe/Athens` or `America/New_York`. Plays are counted on your local days and hours. |
| `LISTENING_DIR` | `/opt/stacks/music-downloader/octo/octo-config/listening` | Octo's `listening` folder on this machine, mounted read-only. |
| `DEEZER` | `true` | Covers, artist photos, song previews and release years from Deezer. With `false` the slides have no pictures or music, and there's no listening age. |
| `AUDIO_TWIN` | `true` | The Audio twin slide. `false` leaves it out. |

To change the port, edit the first number in `ports:` in `compose.yaml` (`"5280:8080"`).

**Resource limits:** `compose.yaml` caps the container at 256 MB of memory and half a CPU.
It idles at about 17 MB and peaks under 30 MB.

## How it works

**Reading plays.** Each line in a person's `.jsonl` file is one finished song: artist,
title, album, genre, seconds played, when it started, the app, whether it came from the
library or was found online, and whether it was hearted. Rewind reads the file whenever
someone opens their Rewind and works everything out on the spot. Nothing is stored, so the
numbers stay current. A song shows up once Octo has written it, which happens when the next
song starts.

**The year.** Plays are counted in the configured time zone, from January 1 to December 31.
The newest year with plays opens first, and earlier years are in the year picker. Every slide
counts only the year shown: Octo keeps plays for about a year, so by the time a Rewind is
watched the year before is mostly gone, and comparing with it would mislead.

**Top artists and songs** are ranked by number of plays, with minutes as the tie-breaker.
Genres are ranked by minutes.

**Listening age.** Rewind looks up the release year of each of your 30 most played songs
on Deezer, then finds the year that half of your plays (weighted by play count) came out in
or before. The age is how old someone who was 18 that year would be now, because the music
people hear around 18 tends to stay with them. Remasters count from their own release date,
so treat it as an estimate. It needs at least 5 songs with known release years.

**Sound status.** Six measures are each scaled against a strong year, and the highest one
wins:

| Status | Measure |
|---|---|
| Replay Royalty | plays per different song |
| The Wanderer | different artists per play |
| Trailblazer | share of songs found online through Octo |
| Heart Collector | share of songs hearted |
| Superfan | share of plays by your top artist |
| Genre Hopper | how small your top genre's share is |

Octo doesn't record skipped songs, so skips aren't part of it.

**Audio twin.** Each person's plays are counted per artist, and the closest match on the
server is found by cosine similarity. The slide shows their name, the match percentage,
the artists you share, and their most played song that you never played. Only people with
at least 20 plays that year are compared.

**Album of the year.** Plays are grouped by album name and artist, ranked by plays with
minutes as the tie-breaker. The slide shows only when the top album has at least 5 plays.

**On repeat** is the most times one song was played on a single calendar day (in the
configured time zone), shown when it's at least 3. **Late-night song** is the song played
most between midnight and 4 a.m., shown when it's at least 3 times.

**Hearts.** Your first heart of the year is the earliest play of the year that was hearted.
The favourite is the hearted song you played most.

**Card pack.** Your top 5 artists as cards, from #5 to #1, rarest at the top (#1 Legendary, #2
Epic, #3 Rare, the rest Common). "Of the year" is the share of your minutes that went to that
artist. The cards can be shared as a picture too (see below).

**Guess first.** Your top 3 songs are shown in random order before the answer. Nothing is sent anywhere when you answer, and nothing is kept.

**Share and Save image.** The summary slide and the card pack each have one. Their picture is
drawn in your browser as the slide shows, so it's ready before you tap. That matters on an iPhone, which opens the share menu
only right after a tap. If it isn't ready in time, the button says "Tap again to share". The
song of the year's cover (on the summary) and your top artists' photos (on the cards) are
fetched for the picture through Rewind's server (see
[What leaves your server](#privacy-and-security)). When they can't be fetched, the summary
shows the song's title instead, and the cards show each artist's initial. Phones whose browser can't share files get **Save image** instead.

**Listening place.** Your top genre picks one of 13 places (for example "A warehouse rave in
Berlin" for electronic music, or "A taverna in Plaka, Athens" for laïkó). The hour you
listen most picks the time of day.

**Covers and music.**
- **Source:** covers, artist photos, 30-second previews and release years come from Deezer's public API, which needs no key or account.
- **What's remembered:** lookups are kept in the `rewind-data` volume, so each song is looked up once.
- **Preview links:** Deezer's links expire after a few minutes, so they're refreshed when needed and never stored.
- **Rate limit:** requests are paced under Deezer's limit.
- **Missing songs:** a song Deezer doesn't have gets no picture. Its slide plays the next song instead.

## Privacy and security

**What Rewind keeps**

- **Nothing of Octo's is changed.** The listening folder is mounted read-only, and Rewind
  never writes to Octo or Navidrome.
- **No passwords.** A sign-in is checked with one Subsonic `ping` to Octo (a salted token, as
  every Subsonic app sends) and then forgotten. Only the username is kept, in a signed cookie.
- **No logs of who did what.** Requests aren't logged. The log only says the app started, and
  when something fails (Octo can't be reached, a year can't be built, a request breaks), only
  what kind of error it was: never a username, password, address or error text.
- **A cache of Deezer lookups** in the `rewind-data` volume: which songs and artists were looked
  up, with their covers and release years. That is listening data, so it stays on your server.
- **In the browser:** the session cookie, and two `localStorage` entries, each only on the
  device where it was set: the **Reduce motion** tick, once you change it, and the switch for
  the size readout. Neither is sent to the server.
- **The summary and card pictures** are made in the browser's memory when their slide shows,
  and leave the device only when you tap **Share** or **Save image**. Rewind doesn't keep them.
  They show your year but not your name, since they're made to be shared.

**Who sees what**

- **Everyone sees only their own year.** The session cookie is signed with a random secret
  made at start-up, so it can't be edited to show someone else's year.
- **Other people's listening appears in two places:**
  - **Rank** shows your place and how many listeners there are, but no names.
  - **Audio twin** shows the name of the person with the closest taste, the match
    percentage, the artists you share, and their most played song that you haven't played.
    If anyone on your server would mind, set `AUDIO_TWIN=false`.

**What leaves your server**

- **To Octo:** the sign-in check.
- **To Deezer (`api.deezer.com`), from the server:** the artist and title of the songs and
  artists the slides show, to find covers, previews and release years. These are each
  person's most played songs and artists, their top album, and their first heart, most
  played hearted, on repeat and late-night songs. These requests
  come from your server and carry no usernames.
- **To Deezer's image server, from the server:** when someone reaches the summary slide, the
  cover of their song of the year, and when they reach the card pack, their top 5 artists'
  photos, fetched once more for the pictures. Fetching them through
  the server stops the browser from telling Deezer the page's address. Only signed-in people
  can ask for it, only Deezer image addresses are accepted, and redirects aren't followed.
- **To Deezer, from each viewer's browser:** the covers and previews themselves, so Deezer
  sees the viewer's IP address and which files they loaded. The page's address is never
  sent along (`Referrer-Policy: no-referrer`). With `DEEZER=false`, nothing goes to Deezer.

**Sign-in and sessions**

- **Lifetime:** a session lasts 12 hours. Signing out ends it on the server too, so a copied
  cookie stops working. Restarting the container ends every session.
- **Cookie protection:** the cookie can't be read by scripts (`HttpOnly`), isn't sent with
  other sites' requests (`SameSite=Strict`), and is `Secure` when Rewind is reached over
  HTTPS through a reverse proxy that sets `X-Forwarded-Proto`.
- **Forged requests:** sign-in and sign-out only accept JSON from the page's own script, so
  another website can't sign you in or out.
- **Wrong passwords:** after 10 failed sign-ins in 5 minutes from one address, that address
  has to wait. Behind a reverse proxy everyone shares the proxy's address, so the limit
  applies to all of them together.

**The page**

- **Security headers:** a Content Security Policy only lets the page run its own script,
  connect to its own server, and load images and audio from itself and Deezer.
  `frame-ancestors 'none'` and `X-Frame-Options` stop other sites from framing it.
- **No HTML from data:** song, artist and user names are always shown as text, never as
  HTML, so a strangely named song can't run code. The saved picture draws them as text on a
  canvas.

**The container**

- **Limits:** it runs as a non-root user (uid 10001) with memory, CPU and process limits.
- **Locked down:** a read-only file system (only the cache volume and `/tmp` can be written),
  no Linux capabilities, and no privilege escalation.
- **Bad requests:** malformed or oversized requests are refused, and a connection that sends
  nothing is closed after 20 seconds.

**Exposure**

- **Built for a home network.** It speaks plain HTTP, so on your network the password travels
  unencrypted from the browser to Rewind. To reach it from outside your network, or to
  protect passwords on it, put it behind a reverse proxy with HTTPS (or use something like
  Tailscale).

## Updating

```bash
git pull
docker compose up -d --build
```

Hard-refresh the page afterwards (Ctrl+Shift+R) so the browser loads the new files.
[CHANGELOG.md](CHANGELOG.md) lists what changed in each version, and the running version is
shown under the sign-in form and on the summary slide.

## Building and running without Docker

**Build the image by itself**, for example to build on one machine and run it on another:

```bash
docker build -t octo-rewind:local .
docker save octo-rewind:local | gzip > octo-rewind.tar.gz   # copy it over, then:
docker load -i octo-rewind.tar.gz
```

**Run it directly** with Python 3.11 or newer. There are no packages to install:

```bash
OCTO_URL=http://192.168.X.X:5274 \
LISTENING_DIR=/path/to/octo/octo-config/listening \
CACHE_FILE=./data/deezer-cache.json \
TZ=Europe/Athens PORT=5280 \
python3 app.py
```

| Variable | Default | |
|---|---|---|
| `PORT` | `8080` | The port the app listens on |
| `CACHE_FILE` | `/data/deezer-cache.json` | Where Deezer lookups are remembered |

**Run the tests** from the project folder. They need nothing installed, never go online, and
never read real listening data: they make their own in a temporary folder.

```bash
python3 -m unittest discover -s tests -v
```

They check the year's numbers (minutes, top artists, streaks, local days and nights, the audio
twin, sound status, listening place and listening age), reading Octo's logs, and the security
promises above: sessions can't be edited or reused
after signing out, sign-in tries are limited, the password is never sent to Octo or written to
the log, the cover proxy fetches only Deezer images, and no file outside `static/` is served.
The tests aren't part of the Docker image. On GitHub they run by themselves on every push, on
Python 3.11 to 3.14 (see `.github/workflows/tests.yml`), with a ✓ or ✗ next to each commit.

## Troubleshooting

- **"Nothing to rewind"**
  - **Cause:** Octo has no plays on record for that person and year.
  - **Check:** look at what the container sees with `docker exec octo-rewind ls /listening`.
    Each person who has listened through Octo has a `<username>.jsonl` file there.
  - **Fix:** if the folder is empty, `LISTENING_DIR` points at the wrong folder.
- **`Permission denied` reading `/listening`**
  - **Cause:** the app runs as uid 10001, and Octo's files aren't readable by other users.
  - **Fix:** add `user: "0"` under `octo-rewind:` in `compose.yaml`. The folder stays
    read-only either way.
- **"Could not reach Octo to check your account"**
  - **Cause:** `OCTO_URL` isn't reachable from inside the container.
  - **Fix:** use the server's LAN IP and Octo's port, not `localhost`. To test it, run
    `docker exec octo-rewind sh -c 'wget -qO- "$OCTO_URL/rest/ping.view"'`. Any answer,
    even an error about missing parameters, means Octo is reachable.
- **No pictures or music**
  - **Cause:** the container can't reach `api.deezer.com`, or `DEEZER=false` is set.
  - **Note:** browsers only start sound after you tap or press a key once. The "Play my
    year" button counts.
- **Slides start in the middle of the year**
  - **Cause:** Octo only keeps plays for `KeepDays`. The minutes slide says from which day
    your plays are on record. Set KeepDays to 365.

## Project layout

```
app.py             the server: reads plays, works out the year, Deezer lookups, sign-in
                   (Python standard library only)
static/index.html  the page: sign-in, loading and the player
static/rewind.css  the look: the feed, slides, charts and receipt
static/rewind.js   the player: builds the slides, the swipeable feed, music and controls
Dockerfile         python:3.12-alpine with time-zone data, runs as a non-root user
compose.yaml       the stack: port 5280, read-only listening folder, cache volume, limits
.env.example       the settings to copy into .env
tests/             the unit tests (see Building and running without Docker)
.github/workflows/ runs the tests on GitHub on every push
docs/              the screenshots in this README
CHANGELOG.md       what changed in each version
LICENSE            the GNU AGPL-3.0
```

## License

Octo Rewind is free software, licensed under the
[GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).
Copyright © 2026 Antonis ([@Antonis01](https://github.com/Antonis01)).

Anyone can use, study, change and share it without asking. In return:

- **Keep the credit.** Keep the copyright notice and the license in your copies and forks.
- **Keep it open.** If you share a modified version, or let people use one over a network
  (for example as a website), offer its source code under the AGPL-3.0 too.
- **Say what changed.** Mark the changes you made.

The sign-in page and the summary slide link to this repository, so everyone using Octo
Rewind can get its source, as the AGPL asks. If you change Octo Rewind and run it for others,
point those links to your own source: `SOURCE_URL` in `static/rewind.js` and the link in
`static/index.html`.
