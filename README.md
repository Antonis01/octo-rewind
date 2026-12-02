# Octo Rewind

A year-in-music story for everyone on an Octo server: full-screen slides you swipe up through, like short videos, with your
minutes, top artists, songs and genres, your listening personality, busiest month, longest
streak, and a summary card. Every slide plays a different one of your top songs (a
30-second Deezer preview), shown at the bottom like a short video's music line. Slides move
on by themselves; swipe up or down (or use the arrow keys or mouse wheel) to move yourself,
tap to pause.

Slides, in order: your minutes, **listening age** (from the release years of what you played
most, and last year's for comparison), where you rank on the server, top genres, top artist
and top 5, song of the year and its **journey** month by month, top 5 songs, your listening
personality, **sound status** (one of six, from your repeats, variety, discoveries, hearts and
loyalty), busiest month, longest streak, first song of the year, discoveries, your **audio
twin** on this server, your **listening place**, the **time machine** (earlier years still on
record) and a **listening receipt**, then a summary card. They're modelled on Spotify Wrapped
2026, worked out from what Octo records. Octo doesn't record skips, so nothing here uses them.

It's a separate app. It **reads** Octo's listening logs (`octo-config/listening/`) and never
writes to them, and it doesn't change Octo or its container.

## How it works

- **Plays:** Octo writes each person's completed plays to
  `octo-config/listening/<user>.jsonl`. Rewind reads them, read-only, whenever someone opens
  their year.
- **Sign-in:** each person signs in with their own Octo/Navidrome username and password.
  Rewind checks them with a Subsonic `ping` to Octo and never stores the password. Everyone
  sees only their own year. Sessions last 12 hours and end when the container restarts.
- **Art and previews:** covers, artist photos and previews come from Deezer's public API,
  with no key or account. Covers are remembered in the `rewind-data` volume. Preview links
  expire within minutes, so they're fetched fresh each time. Set `DEEZER=false` to turn this
  off; the slides then run without music or pictures.
- **Audio twin:** it compares everyone's plays by artist and names the closest match, with
  the artists you share and a song they played most that you never did. Nobody sees anyone
  else's numbers. `AUDIO_TWIN=false` turns it off.
- **Listening age:** release dates come from Deezer and are remembered. A remaster counts
  from its own release, so the age is an estimate.
- **Time span:** Octo keeps plays for `Listening:KeepDays` days, 90 by default. For a full
  year, set it to 365 in Octo's dashboard settings.

## Running it (Dockge)

1. Copy this folder to `/opt/stacks/octo-rewind`. Dockge lists the stack by itself.
2. Create `.env` from `.env.example`:
   ```
   OCTO_URL=http://<server LAN IP>:5274
   TZ=Europe/Athens
   ```
   `OCTO_URL` is the address your music apps use. `LISTENING_DIR` defaults to
   `/opt/stacks/music-downloader/octo/octo-config/listening`.
3. Start it: `docker compose up -d --build`. The build is Python and three static files with
   nothing to compile, so it takes seconds and is fine to run on the server.
4. Open `http://<server LAN IP>:5280`.

## Settings

| Variable | Default | |
|---|---|---|
| `OCTO_URL` | (required) | Octo's address, for checking sign-ins |
| `TZ` | `UTC` | puts plays on the right local day and hour |
| `DEEZER` | `true` | covers, song previews and release years (for the listening age) from Deezer |
| `AUDIO_TWIN` | `true` | the slide naming the person on this server with the closest taste |
| `LISTENING_DIR` | the music-downloader stack's path | Octo's `listening` folder, mounted read-only |

## Troubleshooting

- **"Nothing to rewind"**: the year has no plays on record for that person. Check that
  `LISTENING_DIR` points at the right folder:
  `docker exec octo-rewind ls /listening`.
- **`Permission denied` reading `/listening`**: the app runs as a non-root user (uid 10001),
  and Octo's files aren't readable by others. Add `user: "0"` under `octo-rewind:` in
  `compose.yaml`. The folder stays read-only either way.
- **Sign-in says it can't reach Octo**: `OCTO_URL` must work from inside a container, so use
  the server's LAN IP, not `localhost`.

## Files

- `app.py`: the server. It reads plays, works out the year, fetches Deezer art and handles
  sign-in. It uses only Python's standard library.
- `static/`: the story player, in plain HTML, CSS and JavaScript, with nothing loaded from
  the internet except Deezer's images and previews.
