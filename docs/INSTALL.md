# Installing Octo Rewind

The full guide. The short version is in the [README](../README.md#install).

- [Requirements](#requirements)
- [Install](#install)
- [Settings](#settings)
- [On your phone](#on-your-phone)
- [Updating](#updating)
- [Building and running without Docker](#building-and-running-without-docker)
- [Troubleshooting](#troubleshooting)

## Requirements

- **Octo**, with its listening history on. That's the default (`Listening:Enabled`). Octo
  records a play in `octo-config/listening/<user>.jsonl` each time someone finishes a song.
- **Plays kept for a year:** set **Listening → KeepDays** to **365** in Octo's dashboard
  settings. The default is 90 days, which leaves a Rewind with only the last three months.
  Octo deletes older plays, and Rewind can only show what Octo still keeps.
- **Docker with Compose** on the machine that has Octo's config folder.
- **Internet access** from the container to `api.deezer.com`, for covers, previews and
  release years. This is optional; see `DEEZER` under [Settings](#settings).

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

## Updating

```bash
git pull
docker compose up -d --build
```

Hard-refresh the page afterwards (Ctrl+Shift+R) so the browser loads the new files.
[CHANGELOG.md](../CHANGELOG.md) lists what changed in each version, and the running version is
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
