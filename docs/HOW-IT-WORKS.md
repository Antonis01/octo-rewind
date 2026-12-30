# How Octo Rewind works

- [The slides](#the-slides)
- [Controls](#controls)
- [Music](#music)
- [How the numbers are worked out](#how-the-numbers-are-worked-out)
- [Tests](#tests)
- [Project layout](#project-layout)

## The slides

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

## Controls

- **Swiping:** swipe up for the next slide and down to go back. On a computer, use the mouse wheel or the arrow keys.
- **Playback:** slides move on by themselves, and a bar along the bottom of the screen fills as the slide on screen runs. Tap or press Space to pause; press M to mute.
- **Reduce motion:** a tick under **Play my year** stops every animation: slides, numbers and cards appear without moving, and the glitter stays still. Nothing slides between slides either: a swipe, the wheel, the arrow keys and the slides moving on by themselves all fade one slide out and the next in, in its place. Dragging the pack and the cards still follows your finger. It starts out ticked when your phone or computer is set to reduce motion, and your choice is remembered on that device.
- **Guess slides** wait for your answer (or a swipe), show whether you were right, then move on. Their music is never by, or one of, the choices.
- **The card pack:** swipe across the top of the pack to rip it open, then swipe each card left or right for the next one. It waits for you (or a swipe up), then moves on 12 seconds after your #1 is out.

## Music

- Each slide plays the song it shows: the song of the year on its slides, and a shown artist's own most played song on theirs.
- The album slide plays the album's most played song, and the hearts, on repeat and late-night slides play the song they show.
- Every other slide plays the next of your top songs, so the music changes on every slide. On a guess slide, that song is never one of the choices or by one of them.
- On the card pack, the music is by none of your top artists until a card turns. Each card then plays its artist's own song.
- The song playing is shown at the bottom of the screen.
- Behind each slide is the playing song's cover, blurred, fading into a solid grayish-black at the bottom. The top artists and top songs lists keep a plain solid colour so they're easy to read, and a slide whose song has no cover keeps its own colours. Slides with a solid colour have glitter twinkling in the background.

## How the numbers are worked out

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
[What leaves your server](PRIVACY.md#what-leaves-your-server)). When they can't be fetched, the summary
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

## Tests

Run them from the project folder. They need nothing installed, never go online, and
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
tests/             the unit tests (see Tests above)
.github/workflows/ runs the tests on GitHub on every push
docs/              the guides, and the screenshots in the README
CHANGELOG.md       what changed in each version
LICENSE            the GNU AGPL-3.0
```
