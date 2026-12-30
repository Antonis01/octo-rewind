# Privacy and security

- [What Rewind keeps](#what-rewind-keeps)
- [Who sees what](#who-sees-what)
- [What leaves your server](#what-leaves-your-server)
- [Sign-in and sessions](#sign-in-and-sessions)
- [The page](#the-page)
- [The container](#the-container)
- [Exposure](#exposure)

## What Rewind keeps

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

## Who sees what

- **Everyone sees only their own year.** The session cookie is signed with a random secret
  made at start-up, so it can't be edited to show someone else's year.
- **Other people's listening appears in two places:**
  - **Rank** shows your place and how many listeners there are, but no names.
  - **Audio twin** shows the name of the person with the closest taste, the match
    percentage, the artists you share, and their most played song that you haven't played.
    If anyone on your server would mind, set `AUDIO_TWIN=false`.

## What leaves your server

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

## Sign-in and sessions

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

## The page

- **Security headers:** a Content Security Policy only lets the page run its own script,
  connect to its own server, and load images and audio from itself and Deezer.
  `frame-ancestors 'none'` and `X-Frame-Options` stop other sites from framing it.
- **No HTML from data:** song, artist and user names are always shown as text, never as
  HTML, so a strangely named song can't run code. The saved picture draws them as text on a
  canvas.

## The container

- **Limits:** it runs as a non-root user (uid 10001) with memory, CPU and process limits.
- **Locked down:** a read-only file system (only the cache volume and `/tmp` can be written),
  no Linux capabilities, and no privilege escalation.
- **Bad requests:** malformed or oversized requests are refused, and a connection that sends
  nothing is closed after 20 seconds.

## Exposure

- **Built for a home network.** It speaks plain HTTP, so on your network the password travels
  unencrypted from the browser to Rewind. To reach it from outside your network, or to
  protect passwords on it, put it behind a reverse proxy with HTTPS (or use something like
  Tailscale).
