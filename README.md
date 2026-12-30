# Octo Rewind

**A year-in-music story for everyone on your [Octo](https://github.com/winters27/octo) server.**

Everyone signs in with their own Octo account and swipes through their year: minutes listened, top artists and songs, listening age, streaks and more, with music playing on the slides.

<p align="center">
  <img src="docs/sign-in.png" alt="The sign-in page: Octo Rewind, with username and password fields" width="250">
  &nbsp;
  <img src="docs/minutes.png" alt="A slide: this year you listened for 6,501 minutes, over the playing song's cover, blurred, with the song shown at the bottom" width="250">
  &nbsp;
  <img src="docs/pack.png" alt="The card pack: a foil pack of your top artists to rip open, with three mystery cards on its face" width="250">
</p>

## What you get

- **Your year in up to 26 slides**: top songs, artists and genres, your biggest month, your longest streak and even a printed receipt.
- **A card pack to rip open**, with your top 5 artists inside.
- **A bit of fun with friends**: see where you rank on your server, and whose taste is closest to yours.
- **Pictures to share** of your summary and your cards.
- **An app on your phone**: add it to your home screen and it opens full screen.

It runs as its own small container next to Octo. It only reads the listening history Octo already keeps, and never changes it.

See [every slide and how it's worked out](docs/HOW-IT-WORKS.md).

## Before you start

You need Octo, and Docker with Compose on the same machine.

> [!IMPORTANT]
> In Octo's dashboard settings, set **Listening → KeepDays** to **365**. The default is 90 days. Octo deletes older plays, and Rewind can't bring them back.

## Install

### 1. Download it

On the machine that runs Octo:

```bash
git clone https://github.com/Antonis01/octo-rewind.git
cd octo-rewind
cp .env.example .env
```

### 2. Fill in `.env`

```ini
# Octo's address, as your music apps use it (not localhost)
OCTO_URL=http://192.168.X.X:5274
# Your time zone
TZ=Europe/Athens
# Octo's listening folder on this machine
LISTENING_DIR=/path/to/octo/octo-config/listening
```

There are a few [optional settings](docs/INSTALL.md#settings) too.

### 3. Start it

```bash
docker compose up -d --build
```

### 4. Watch your year

Open `http://<server IP>:5280` and sign in with your Octo username and password. The first time takes about 5–10 seconds while it looks up covers and release years.

To put it on your phone, see [adding it to your home screen](docs/INSTALL.md#on-your-phone). So far it has only been tested on iPhone.

## Updating

In the `octo-rewind` folder:

```bash
git pull
docker compose up -d --build
```

Then refresh the page with Ctrl+Shift+R. See the [changelog](CHANGELOG.md) for what's new.

## Privacy

- **Your year is yours.** Other people can't open it. The one slide that names someone else is **Audio twin**, which shows the person with the closest taste and some of what they listen to. Set `AUDIO_TWIN=false` to turn it off for everyone.
- **Passwords aren't stored.** They're only used to check your sign-in with Octo.
- **Covers and song previews come from Deezer.** Your server sends it song and artist names, but never usernames. Each viewer's browser loads the covers and previews from Deezer directly, so Deezer sees their IP address. Set `DEEZER=false` to turn this off. You then get no pictures, music or listening age.

> [!WARNING]
> Octo Rewind is made for a home network. It uses plain HTTP, so passwords cross your network unencrypted. To protect them, or to reach it from outside, put it behind a reverse proxy with HTTPS, or use something like Tailscale.

The full details are in [docs/PRIVACY.md](docs/PRIVACY.md).

## Troubleshooting

If you see "Nothing to rewind", get no pictures or music, or can't sign in, check the [troubleshooting list](docs/INSTALL.md#troubleshooting).

## Running the tests

```bash
python3 -m unittest discover -s tests
```

They need nothing installed and never go online. GitHub Actions runs them on Python 3.11 to 3.14 for every push and pull request.

## License

[AGPL-3.0](LICENSE). Copyright © 2026 Antonis ([@Antonis01](https://github.com/Antonis01)).

You're free to use, change and share it. If you share a modified version, or let other people use one over a network, keep the copyright notice, say what you changed, and offer your source code under the same license. Then point the source links to your own code: `SOURCE_URL` in `static/rewind.js` and the link in `static/index.html`.

Inspired by Spotify Wrapped. Not affiliated with Spotify, Octo or Deezer.
