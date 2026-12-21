# Changelog

Octo Rewind uses [semantic versioning](https://semver.org). The running version is shown under the sign-in form and on the summary slide.

## 0.6.1 (2026-12-21)

- **iOS polish** for Safari and the PWA: SF Pro and SF Pro Rounded type, 44 pt glass buttons, and the slides kept below the black status bar.
- Reduce Transparency and Increase Contrast are respected, and the username field no longer capitalizes or corrects itself.
- The desktop player is unchanged.

## 0.6.0 (2026-12-11)

- **Reduce motion**, a tick under **Play my year**: no animations anywhere, so slides, numbers and cards appear without moving, and changing slides is a quick fade instead of a scroll. It starts out ticked when the phone or computer is set to reduce motion, and the choice is remembered on that device.
- The running version is shown under the sign-in form and on the summary slide, next to the source code link.
- This changelog.

## 0.5.1 (2026-12-07)

- Error logs say only what kind of error happened: never a visitor's address, a username or the error's text. A visitor leaving mid-request logs nothing.
- If the page's script ever fails, the sign-in form can no longer put the password in the address bar.
- Unit tests for the year's numbers, reading Octo's logs and the security checks, run by GitHub on every push on Python 3.11 to 3.14.

## 0.5.0 (2026-12-07)

- **Card pack** in place of guessing your top artist: swipe across a foil pack to rip it open, then swipe through your top 5 artists as cards, from #5 to #1. Each card has the artist's photo, plays, minutes, share of your year and top song, and a rarity: Legendary, Epic, Rare or Common.
- Each card plays its artist's song as it turns.
- **Share** or **Save image** for the cards, as a picture of all five.
- New screenshots in the README.

## 0.4.0 (2026-12-06)

- Redesigned slides: the playing song's cover, blurred, behind most slides; glitter on the solid ones; the old circles and rings are gone.
- One progress bar along the bottom of the screen, like Wrapped.
- The previous slide's song stops at once on a swipe.
- The summary picture matches the new look, has no username, and long names wrap onto two lines.
- On a computer, the colours and animations fill the window, around a phone-shaped column.
- iPhone home-screen app: a solid black status bar, and no zooming in on the sign-in fields.
- The receipt is pinned to the slide at an angle.
- **Time machine**, **Discovery** and the listening age's comparison with last year are gone: Octo keeps about a year of plays, so earlier years can't be compared fairly.
- **Mostly played on** skips "Unknown app" when another app is known.

## 0.3.0 (2026-12-03)

- New slides: album of the year, discovery of the year, on repeat, late-night song and hearts.
- Guess your top artist and your song of the year before they're revealed.
- **Share** (on phones over HTTPS) or **Save image** for the summary, as a picture. Its cover comes through the server, so Deezer never sees the page's address.

## 0.2.0 (2026-12-03)

- Full screen on phones, and a home-screen web app.
- Music that matches each slide and starts on time.
- Security hardening: sessions that end on sign-out, request checks, security headers and a read-only container.

## 0.1.0 (2026-12-03)

- First release: a year-in-music story from Octo's listening logs, as a vertical, swipeable feed of slides, each with its own song.
- Slides for minutes, rank, genres, top artists and songs, listening age, top song journey, listening personality, sound status, audio twin, listening place, time machine and a receipt.
- Sign in with your Octo account; nothing but the username is kept.
- Free software under the AGPL-3.0, with a source code link on the sign-in page and the summary slide.
