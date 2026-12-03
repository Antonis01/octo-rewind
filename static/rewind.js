/*
 * Octo Rewind - a year-in-music story for everyone on an Octo server.
 * Copyright (C) 2026 Antonis (https://github.com/Antonis01)
 *
 * This program is free software: you can redistribute it and/or modify it under the terms of
 * the GNU Affero General Public License as published by the Free Software Foundation, either
 * version 3 of the License, or (at your option) any later version. See LICENSE, or
 * <https://www.gnu.org/licenses/>.
 */
"use strict";

// ------------------------------------------------------------------ helpers

// Where this program's source code is, linked on the summary slide (as the AGPL-3.0 asks).
// If you change Octo Rewind and run it for others, point this to your own source.
const SOURCE_URL = "https://github.com/Antonis01/octo-rewind";

const $ = (id) => document.getElementById(id);

/** Builds an element; strings become text nodes, so names are never read as HTML. */
function el(tag, props, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key === "style") node.style.cssText = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

const fmt = (n) => Number(n).toLocaleString();
const listOf = (items) => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;

function localDate(iso) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}
const dayName = (iso) => localDate(iso).toLocaleDateString(undefined, { month: "long", day: "numeric" });
const hourName = (h) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" });

function art(src, cls, alt) {
  return src
    ? el("img", { class: cls, src, alt: alt || "", loading: "eager", referrerpolicy: "no-referrer" })
    : el("div", { class: cls + " ph", role: "presentation" });
}

function blobs(colors) {
  return colors.map(([color, size, left, top, dx, dy], i) =>
    el("div", {
      class: "blob",
      style: `background:${color};width:${size}px;height:${size}px;left:${left}%;top:${top}%;--dx:${dx}px;--dy:${dy}px;animation-delay:-${i * 2}s`,
    })
  );
}

const rise = (node, d) => { node.classList.add("rise"); node.style.setProperty("--d", `${d}s`); return node; };
const pop = (node, d) => { node.classList.add("pop"); node.style.setProperty("--d", `${d}s`); return node; };

// ------------------------------------------------------------------ the slides

const THEMES = {
  intro:     ["#1b1b3a", "#fbfaf7"],
  minutes:   ["#ff5a36", "#1a0b05"],
  rank:      ["#ffd23f", "#1a1405"],
  genres:    ["#2bd99f", "#062018"],
  artist:    ["#7b2ff7", "#fbfaf7"],
  artists:   ["#12121c", "#fbfaf7"],
  song:      ["#ff3d7f", "#fbfaf7"],
  songs:     ["#0e3b43", "#fbfaf7"],
  clock:     ["#1f1147", "#fbfaf7"],
  months:    ["#c6f432", "#10150a"],
  streak:    ["#ff8a00", "#1d0f00"],
  first:     ["#3a86ff", "#fbfaf7"],
  discovery: ["#00b4a6", "#04201d"],
  summary:   ["#15151f", "#fbfaf7"],
  age:       ["#ff7eb6", "#1a0612"],
  journey:   ["#f4f1de", "#1b1b1b"],
  status:    ["#ff4fd8", "#1a0016"],
  twin:      ["#3a0ca3", "#fbfaf7"],
  machine:   ["#0f172a", "#fbfaf7"],
  receipt:   ["#d9d2c3", "#111111"],
  empty:     ["#1b1b3a", "#fbfaf7"],
};

function buildSlides(story) {
  const songs = story.topSongs || [];
  const artists = story.topArtists || [];
  // A song as a slide's music, when Deezer has a preview of it. One song is always one track,
  // so on slides in a row that show it, it simply plays on.
  const tracks = new Map();
  const asTrack = (song) => {
    if (!song || !song.preview) return undefined;
    const key = `${song.artist}\u0000${song.title}`.toLowerCase();
    if (!tracks.has(key)) tracks.set(key, { artist: song.artist, title: song.title, preview: song.preview, cover: song.cover });
    return tracks.get(key);
  };
  const soundtrack = (story.soundtrack || []).map(asTrack).filter(Boolean);
  const songTrack = asTrack;
  // An artist's slide plays one of their own most played songs: their #1, unless a slide of its
  // own features it (the song of the year, or the #2 song on the top songs slide), then their
  // next one; their #1 anyway when they have no other.
  const featured = () => [asTrack(songs[0]), asTrack(songs[1])];
  const artistTrack = (artist) => {
    if (!artist) return undefined;
    const theirs = (artist.songs || []).map(asTrack).filter(Boolean);
    return theirs.find((t) => !featured().includes(t)) || theirs[0];
  };
  const slides = [];

  // 1. Intro
  slides.push({
    theme: "intro",
    duration: Infinity,
    intro: true,
    render: () => [
      ...blobs([["#ff5a36", 260, -20, 8, 40, 30], ["#ffd23f", 180, 62, 62, -30, -40], ["#7b2ff7", 140, 70, 4, -20, 50]]),
      rise(el("div", { class: "kicker" }, `Hi ${story.name}`), 0.1),
      rise(el("h2", {}, "Your ", el("span", { style: "color:#ff5a36" }, String(story.year)), el("br"), "in music"), 0.25),
      rise(el("p", { class: "muted" }, "Turn your sound on. Let's rewind."), 0.5),
      story.years && story.years.length > 1 ? rise(yearPicker(story), 0.6) : null,
      rise(el("button", { class: "start", onclick: () => player.start() }, "▶  Play my year"), 0.75),
    ],
  });

  // 2. Minutes
  slides.push({
    theme: "minutes",
    duration: 7000,
    render: () => [
      ...blobs([["#ffd23f", 300, 50, -12, -40, 40], ["#1a0b05", 90, 8, 78, 30, -30]]),
      rise(el("h3", {}, `This year you listened for`), 0.1),
      pop(el("div", { class: "big", "data-count": story.minutes }, "0"), 0.35),
      rise(el("h2", {}, "minutes"), 0.6),
      rise(el("p", {}, story.minutes >= 1440
        ? `That's more than ${plural(Math.floor(story.minutes / 1440), "full day", "full days")} of music, across ${plural(story.plays, "play", "plays")}.`
        : `Across ${plural(story.plays, "play", "plays")}.`), 1.6),
      story.since && !story.since.endsWith("-01-01")
        ? rise(el("p", { style: "opacity:.75;font-size:.85rem" }, `Counting from ${dayName(story.since)}, when your plays are on record.`), 1.9)
        : null,
    ],
  });

  // Listening age
  if (story.listeningAge) {
    const la = story.listeningAge;
    const change = la.lastYear ? la.lastYear - la.age : 0;
    slides.push({
      theme: "age",
      duration: 8000,
      render: () => [
        ...blobs([["#ffd23f", 220, 60, -10, -30, 40], ["#7b2ff7", 130, -10, 75, 30, -20]]),
        rise(el("h3", {}, "Your listening age is"), 0.1),
        pop(el("div", { class: "big", "data-count": la.age }, "0"), 0.4),
        rise(el("h2", {}, `Your year sounded like the ${la.decade}.`), 1.4),
        rise(el("p", {}, `Half of what you played came out in ${la.middleYear} or before, and the music we hear at 18 tends to stay with us.`), 1.7),
        la.lastYear
          ? rise(el("p", { style: "font-weight:800" }, change > 0
              ? `Last year you were ${la.lastYear}. You got ${plural(change, "year", "years")} younger.`
              : change < 0 ? `Last year you were ${la.lastYear}. You aged ${plural(-change, "year", "years")}.`
              : `The same as last year. Consistent.`), 2.1)
          : null,
      ],
    });
  }

  // 3. Rank in the house
  if (story.rank && story.rank.of > 1) {
    const first = story.rank.place === 1;
    slides.push({
      theme: "rank",
      duration: 6000,
      render: () => [
        el("div", { class: "ring", style: "width:420px;height:420px;left:-30%;top:40%;border-color:#ff5a36" }),
        rise(el("h3", {}, "Out of everyone on this server"), 0.1),
        pop(el("div", { class: "big" }, `#${story.rank.place}`), 0.4),
        rise(el("h2", {}, first ? "You were the top listener." : `of ${story.rank.of} listeners.`), 0.9),
        rise(el("p", {}, first ? "Nobody here pressed play more than you." : `Only ${plural(story.rank.place - 1, "person", "people")} listened more.`), 1.3),
      ],
    });
  }

  // 4. Genres
  if (story.topGenres && story.topGenres.length) {
    slides.push({
      theme: "genres",
      duration: 7000,
      render: () => [
        ...blobs([["#ffffff55", 220, 60, -10, -30, 30]]),
        rise(el("h3", {}, "Your sound was mostly"), 0.1),
        pop(el("div", { class: "huge" }, story.topGenres[0].name), 0.35),
        el("div", { class: "genre-list", style: "display:grid;gap:12px;margin-top:10px" },
          story.topGenres.map((g, i) =>
            rise(el("div", { class: "genre" },
              el("div", { class: "row" }, el("span", {}, g.name), el("span", {}, `${g.share}%`)),
              el("div", { class: "track" }, el("div", { class: "fill", style: `--w:${Math.max(g.share, 3)}%;--d:${0.9 + i * 0.15}s` })),
            ), 0.7 + i * 0.12))),
      ],
    });
  }

  // 5. Top artist
  if (artists.length) {
    const top = artists[0];
    slides.push({
      theme: "artist",
      duration: 9000,
      track: artistTrack(top),
      render: () => [
        ...blobs([["#ff3d7f", 240, -25, 60, 40, -30], ["#ffd23f", 120, 75, 10, -20, 40]]),
        rise(el("h3", {}, "Your top artist was"), 0.1),
        pop(art(top.picture, "art round spin-art", top.name), 0.4),
        rise(el("div", { class: "huge", style: "text-align:center" }, top.name), 1.0),
        rise(el("p", { style: "text-align:center" }, `${plural(top.plays, "play", "plays")} · ${plural(top.minutes, "minute", "minutes")} together`), 1.4),
      ],
    });
  }

  // 6. Top artists
  if (artists.length > 1) {
    slides.push({
      theme: "artists",
      // The artist after the one the slide before played.
      track: artistTrack(artists[1]),
      duration: 8000,
      render: () => [
        ...blobs([["#7b2ff7", 260, 55, 65, -30, -30]]),
        rise(el("h2", {}, "Your top artists"), 0.1),
        el("ol", { class: "list" }, artists.map((a, i) =>
          rise(el("li", {},
            el("span", { class: "n" }, i + 1),
            art(a.picture, "round", ""),
            el("div", { class: "txt" }, el("div", { class: "t" }, a.name), el("div", { class: "s" }, plural(a.plays, "play", "plays"))),
          ), 0.4 + i * 0.25))),
      ],
    });
  }

  // 7. Top song
  if (songs.length) {
    const top = songs[0];
    slides.push({
      theme: "song",
      duration: 10000,
      track: songTrack(top),
      render: () => [
        ...blobs([["#ffd23f", 200, 60, 70, -40, -20], ["#7b2ff7", 160, -10, -5, 30, 40]]),
        rise(el("h3", {}, "Your song of the year"), 0.1),
        pop(art(top.cover, "art", top.title), 0.4),
        rise(el("div", { class: "huge" }, top.title), 1.0),
        rise(el("p", {}, top.artist), 1.2),
        rise(el("p", { style: "font-weight:800" }, `You played it ${plural(top.plays, "time", "times")}.`), 1.6),
      ],
    });
  }

  // Top song journey
  if (story.journey && songs.length) {
    const j = story.journey;
    const max = Math.max(...j.months, 1);
    const peak = j.months.indexOf(max);
    slides.push({
      theme: "journey",
      track: songTrack(songs[0]),
      duration: 8000,
      render: () => [
        rise(el("div", { class: "kicker", style: "color:#ff3d7f" }, "Top song journey"), 0.1),
        rise(el("h2", {}, songs[0].title), 0.25),
        rise(el("p", {}, `First played on ${dayName(j.first)}. It peaked in ${j.peakMonth}, with ${plural(j.peakPlays, "play", "plays")}.`), 0.5),
        rise(el("div", { style: "color:#ff3d7f;margin-top:10px" },
          el("div", { class: "chart" }, j.months.map((m, i) =>
            el("i", { class: i === peak ? "peak" : "", style: `height:${Math.max(3, (100 * m) / max)}%;--d:${0.8 + i * 0.06}s` }))),
          el("div", { class: "chart-labels" }, ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"].map((t) => el("span", {}, t))),
        ), 0.7),
      ],
    });
  }

  // 8. Top songs
  if (songs.length > 1) {
    slides.push({
      theme: "songs",
      duration: 9000,
      track: songTrack(songs[1]),
      render: () => [
        ...blobs([["#2bd99f", 220, 55, -8, -20, 40]]),
        rise(el("h2", {}, "Your top songs"), 0.1),
        el("ol", { class: "list" }, songs.map((s, i) =>
          rise(el("li", {},
            el("span", { class: "n" }, i + 1),
            art(s.cover, "", ""),
            el("div", { class: "txt" }, el("div", { class: "t" }, s.title), el("div", { class: "s" }, `${s.artist} · ${plural(s.plays, "play", "plays")}`)),
          ), 0.4 + i * 0.25))),
      ],
    });
  }

  // 9. The clock
  const maxHour = Math.max(...story.hours, 1);
  slides.push({
    theme: "clock",
    duration: 8000,
    render: () => [
      ...blobs([["#ffd23f", 140, 70, 6, -20, 30]]),
      rise(el("h3", {}, "Your listening personality"), 0.1),
      pop(el("div", { class: "huge", style: "color:#ffd23f" }, story.persona.name), 0.35),
      rise(el("p", {}, `${story.persona.line} You listened most around ${hourName(story.persona.hour)}.`), 0.8),
      rise(el("div", { style: "color:#ffd23f;margin-top:12px" },
        el("div", { class: "chart" }, story.hours.map((m, h) =>
          el("i", { class: h === story.persona.hour ? "peak" : "", style: `height:${Math.max(3, (100 * m) / maxHour)}%;--d:${1 + h * 0.03}s` }))),
        el("div", { class: "chart-labels" }, ["12am", "6am", "12pm", "6pm", "11pm"].map((t) => el("span", {}, t))),
      ), 0.9),
    ],
  });

  // Sound status
  if (story.soundStatus) {
    slides.push({
      theme: "status",
      duration: 7000,
      render: () => [
        el("div", { class: "ring", style: "width:380px;height:380px;left:-35%;top:-10%;border-color:#1a0016" }),
        el("div", { class: "ring", style: "width:240px;height:240px;right:-25%;bottom:-5%;border-color:#ffd23f" }),
        rise(el("h3", {}, "Your sound status"), 0.1),
        pop(el("div", { class: "huge" }, story.soundStatus.name), 0.4),
        rise(el("p", {}, story.soundStatus.line), 0.9),
      ],
    });
  }

  // 10. Months
  const maxMonth = Math.max(...story.months, 1);
  const peakMonth = story.months.indexOf(Math.max(...story.months));
  slides.push({
    theme: "months",
    duration: 7000,
    render: () => [
      rise(el("h3", {}, "Your biggest month was"), 0.1),
      pop(el("div", { class: "huge" }, story.topMonth), 0.35),
      rise(el("p", {}, `And ${story.topWeekday}s were your favourite day to press play.`), 0.8),
      rise(el("div", { style: "margin-top:12px" },
        el("div", { class: "chart" }, story.months.map((m, i) =>
          el("i", { class: i === peakMonth ? "peak" : "", style: `height:${Math.max(3, (100 * m) / maxMonth)}%;--d:${1 + i * 0.05}s` }))),
        el("div", { class: "chart-labels" }, ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"].map((t) => el("span", {}, t))),
      ), 0.9),
    ],
  });

  // 11. Streak and biggest day
  slides.push({
    theme: "streak",
    duration: 7000,
    render: () => [
      el("div", { class: "ring", style: "width:360px;height:360px;right:-40%;top:-12%;border-color:#1d0f00" }),
      rise(el("h3", {}, "Your longest streak"), 0.1),
      pop(el("div", { class: "big", "data-count": story.streak.days }, "0"), 0.35),
      rise(el("h2", {}, story.streak.days === 1 ? "day of music" : "days in a row"), 0.7),
      rise(el("p", {}, story.streak.days > 1 ? `From ${dayName(story.streak.from)} to ${dayName(story.streak.to)}.` : "Every day counts."), 1.0),
      rise(el("div", { class: "stat", style: "margin-top:16px" },
        el("b", {}, plural(story.biggestDay.minutes, "minute", "minutes")),
        el("span", {}, `on ${dayName(story.biggestDay.date)}, your biggest day`)), 1.4),
    ],
  });

  // 12. First song
  slides.push({
    theme: "first",
    track: songTrack(story.firstSong),
    duration: 6000,
    render: () => [
      ...blobs([["#ffd23f", 180, -15, 70, 40, -20], ["#ff3d7f", 120, 70, 8, -30, 30]]),
      rise(el("h3", {}, `It all started on ${dayName(story.firstSong.at)} at ${story.firstSong.at.slice(11, 16)}`), 0.1),
      rise(el("p", {}, "Your first song of the year:"), 0.4),
      pop(el("div", { class: "huge" }, story.firstSong.title), 0.7),
      rise(el("h2", { style: "font-size:1.5rem;opacity:.9" }, story.firstSong.artist), 1.1),
    ],
  });

  // 13. Discovery
  slides.push({
    theme: "discovery",
    duration: 7000,
    render: () => [
      ...blobs([["#ffffff44", 240, 50, 60, -30, -30]]),
      rise(el("h2", {}, "You kept exploring"), 0.1),
      el("div", { class: "stats" },
        rise(el("div", { class: "stat" }, el("b", { "data-count": story.distinctArtists }, "0"), el("span", {}, "different artists")), 0.4),
        rise(el("div", { class: "stat" }, el("b", { "data-count": story.distinctSongs }, "0"), el("span", {}, "different songs")), 0.6),
        rise(el("div", { class: "stat" }, el("b", { "data-count": story.foundOnline }, "0"), el("span", {}, "songs found online through Octo")), 0.8),
        rise(el("div", { class: "stat" }, el("b", { "data-count": story.hearted }, "0"), el("span", {}, "songs you hearted")), 1.0),
      ),
      story.topApp ? rise(el("p", {}, `Mostly played on ${story.topApp}.`), 1.4) : null,
    ],
  });

  // Audio twin, on this server
  if (story.twin) {
    const t = story.twin;
    slides.push({
      theme: "twin",
      duration: 9000,
      track: songTrack(t.song),
      render: () => [
        ...blobs([["#ff4fd8", 200, -20, 10, 40, 30], ["#00e5ff", 180, 60, 65, -30, -30]]),
        rise(el("h3", {}, "Your audio twin on this server"), 0.1),
        pop(el("div", { class: "huge" }, t.name), 0.4),
        rise(el("h2", {}, `${t.match}% match`), 0.8),
        t.shared.length ? rise(el("p", {}, `You both kept coming back to ${listOf(t.shared)}.`), 1.1) : null,
        t.song
          ? rise(el("div", { class: "stat", style: "margin-top:10px;display:flex;gap:12px;align-items:center" },
              art(t.song.cover, "twin-art", ""),
              el("div", {}, el("span", {}, `${t.name}'s pick for you`), el("b", { style: "font-size:1.2rem;margin-top:4px" }, t.song.title), el("span", {}, t.song.artist))), 1.4)
          : null,
      ],
    });
  }

  // Listening place
  if (story.place) {
    const pl = story.place;
    slides.push({
      theme: "intro",
      colors: [pl.bg, "#fbfaf7"],
      duration: 7000,
      render: () => [
        ...blobs([[pl.accent, 240, 50, 78, -30, -20], [pl.accent + "88", 110, -12, 6, 30, 30]]),
        rise(el("h3", {}, "If your year were a place, it would be"), 0.1),
        pop(el("div", { class: "huge", style: `color:${pl.accent}` }, pl.name), 0.4),
        rise(el("h2", { style: "font-size:1.6rem" }, pl.when), 0.9),
      ],
    });
  }

  // Time machine
  if (story.timeMachine && story.timeMachine.length) {
    const past = story.timeMachine.slice(-3);
    slides.push({
      theme: "machine",
      track: songTrack(past[past.length - 1].song),
      duration: 9000,
      render: () => [
        ...blobs([["#00e5ff", 160, 70, 5, -20, 30]]),
        rise(el("div", { class: "kicker", style: "color:#00e5ff" }, "Time machine"), 0.1),
        rise(el("h2", {}, "How your taste travelled"), 0.25),
        el("div", { style: "display:grid;gap:10px" },
          [...past, { year: story.year, minutes: story.minutes, artist: artists[0] && artists[0].name, song: songs[0] }].map((y, i) =>
            rise(el("div", { class: "stat", style: y.year === story.year ? "outline:2px solid #00e5ff" : "" },
              el("span", {}, `${y.year} · ${fmt(y.minutes)} minutes`),
              el("b", { style: "font-size:1.3rem;margin:4px 0" }, y.artist || "—"),
              el("span", {}, y.song ? `${y.song.title} · ${y.song.artist}` : "")), 0.5 + i * 0.25))),
      ],
    });
  }

  // Listening receipt
  if (story.receipt && story.receipt.length) {
    slides.push({
      theme: "receipt",
      duration: 9000,
      render: () => [
        rise(el("div", { class: "receipt" },
          el("div", { class: "r-head" }, "OCTO REWIND", el("br"), `LISTENING RECEIPT · ${story.year}`, el("br"), story.name.toUpperCase()),
          el("div", { class: "r-rule" }),
          el("ol", { class: "r-lines" }, story.receipt.map((r) =>
            el("li", {},
              el("span", { class: "r-m" }, r.month.slice(0, 3).toUpperCase()),
              el("span", { class: "r-s" }, r.song),
              el("span", { class: "r-n" }, fmt(r.minutes))))),
          el("div", { class: "r-rule" }),
          el("div", { class: "r-total" }, el("span", {}, "TOTAL MINUTES"), el("span", {}, fmt(story.minutes))),
          el("div", { class: "r-total" }, el("span", {}, "SONGS"), el("span", {}, fmt(story.distinctSongs))),
          el("div", { class: "r-total" }, el("span", {}, "ARTISTS"), el("span", {}, fmt(story.distinctArtists))),
          el("div", { class: "r-rule" }),
          el("div", { class: "r-foot" }, "THANK YOU FOR LISTENING"),
        ), 0.15),
      ],
    });
  }

  // 14. Summary
  slides.push({
    theme: "summary",
    duration: Infinity,
    track: songTrack(songs[0]),
    render: () => [
      ...blobs([["#ff5a36", 200, 65, -8, -20, 30], ["#7b2ff7", 160, -20, 75, 30, -20]]),
      el("div", { class: "slide-inner summary", style: "display:flex;flex-direction:column;gap:12px" },
        rise(el("div", { class: "kicker" }, `${story.name}'s ${story.year} · Octo Rewind`), 0.1),
        songs[0] && songs[0].cover ? pop(el("img", { class: "hero", src: songs[0].cover, alt: "" }), 0.3) : null,
        rise(el("div", { class: "cols" },
          el("div", {}, el("div", { class: "kicker" }, "Top artists"), el("ol", {}, artists.slice(0, 5).map((a) => el("li", {}, a.name)))),
          el("div", {}, el("div", { class: "kicker" }, "Top songs"), el("ol", {}, songs.slice(0, 5).map((s) => el("li", {}, s.title)))),
        ), 0.5),
        rise(el("div", { class: "cols" },
          el("div", {}, el("div", { class: "kicker" }, "Minutes"), el("div", { class: "huge", style: "font-size:2rem" }, fmt(story.minutes))),
          el("div", {}, el("div", { class: "kicker" }, "Top genre"), el("div", { class: "huge", style: "font-size:1.6rem" }, (story.topGenres[0] || {}).name || "—")),
        ), 0.7),
        rise(el("p", { style: "font-size:.85rem;opacity:.7" }, "Take a screenshot to share it. ",
          el("a", { href: SOURCE_URL, target: "_blank", rel: "noopener", style: "color:inherit" }, "Source code"), " · AGPL-3.0"), 0.9),
        rise(el("div", { class: "actions" },
          el("button", { onclick: () => player.go(1) }, "↺ Watch again"),
          story.years && story.years.length > 1 ? yearPicker(story) : null,
          el("button", { class: "ghost", onclick: signOut }, "Sign out"),
        ), 1.0),
      ),
    ],
  });

  giveEachSlideASong(slides, soundtrack);
  return slides;
}

/** Every slide but the intro gets a song: its own when it has one, else the next of the year's
 * top songs not heard yet, and never the song of the slide before it. */
function giveEachSlideASong(slides, soundtrack) {
  if (!soundtrack.length) return;
  const used = new Set(slides.map((s) => s.track && s.track.preview).filter(Boolean));
  let cursor = 0;
  let before = null;
  for (const slide of slides) {
    if (slide.intro) continue;
    if (!slide.track) {
      let pick = soundtrack.find((t) => !used.has(t.preview) && t !== before);
      if (!pick) {
        // Every song was heard: go round again, still never twice in a row.
        for (let k = 0; k < soundtrack.length && !pick; k++) {
          const t = soundtrack[(cursor + k) % soundtrack.length];
          if (t !== before) { pick = t; cursor = (cursor + k + 1) % soundtrack.length; }
        }
      }
      slide.track = pick || null;
    }
    if (slide.track) used.add(slide.track.preview);
    before = slide.track;
  }
}

function emptySlides(story) {
  return [{
    theme: "empty",
    duration: Infinity,
    render: () => [
      ...blobs([["#ff5a36", 220, -20, 10, 40, 30], ["#ffd23f", 160, 65, 65, -30, -30]]),
      rise(el("div", { class: "kicker" }, `Hi ${story.name}`), 0.1),
      rise(el("h2", {}, `Nothing to rewind for ${story.year} yet`), 0.25),
      rise(el("p", {}, "Octo has no plays of yours on record for this year. Listen through Octo and come back later."), 0.5),
      story.years && story.years.length ? rise(yearPicker(story), 0.7) : null,
      rise(el("div", { class: "actions" }, el("button", { class: "ghost", onclick: signOut }, "Sign out")), 0.8),
    ],
  }];
}

function yearPicker(story) {
  return el("select", { class: "year", "aria-label": "Year", onchange: (e) => load(Number(e.target.value)) },
    story.years.map((y) => el("option", { value: y, selected: y === story.year }, y)));
}

// ------------------------------------------------------------------ audio

const audio = {
  players: [$("audio"), $("audio2")],
  current: 0,
  track: null,
  muted: false,
  blocked: false,
  fades: new Map(),

  fade(node, to, ms, then) {
    clearInterval(this.fades.get(node));
    const from = node.volume;
    const start = performance.now();
    const id = setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / ms);
      node.volume = from + (to - from) * t;
      if (t >= 1) { clearInterval(id); if (then) then(); }
    }, 40);
    this.fades.set(node, id);
  },

  /** Crossfades to the track (null for silence); the same track keeps playing. */
  play(track) {
    showNowPlaying(track);
    if (track === this.track && !this.blocked) return;
    this.track = track;
    const old = this.players[this.current];
    this.fade(old, 0, 600, () => old.pause());
    if (!track || this.muted) return;
    this.current = 1 - this.current;
    const next = this.players[this.current];
    next.src = track.preview;
    next.loop = true;
    next.volume = 0;
    next.play()
      .then(() => { this.blocked = false; this.fade(next, 0.85, 800); })
      .catch(() => { this.blocked = true; }); // no tap yet: the next one starts it
  },

  /** After a tap, swipe or key: starts music the browser refused to start on its own. */
  unlock() {
    if (this.blocked && this.track && !player.paused) {
      const track = this.track;
      this.track = null;
      this.play(track);
    }
  },

  toggle() {
    this.muted = !this.muted;
    $("mute").classList.toggle("off", this.muted);
    const track = this.track;
    this.track = null;
    if (this.muted) {
      this.players.forEach((p) => this.fade(p, 0, 300, () => p.pause()));
      showNowPlaying(track);
      this.track = track;
    } else {
      this.play(track);
    }
  },

  pause(on) {
    const node = this.players[this.current];
    if (!node.src || this.muted || !this.track) return;
    if (on) node.pause(); else node.play().catch(() => {});
  },

  stop() {
    this.track = null;
    showNowPlaying(null);
    this.players.forEach((p) => { p.pause(); p.removeAttribute("src"); });
  },
};

function showNowPlaying(track) {
  const chip = $("np");
  chip.hidden = !track;
  if (!track) return;
  $("np-text").textContent = `${track.title} · ${track.artist}`;
  const disc = $("np-disc");
  if (track.cover) disc.style.backgroundImage = `url("${track.cover}")`;
  else disc.style.removeProperty("background-image");
}

// ------------------------------------------------------------------ the feed

const player = {
  slides: [],
  sections: [],
  index: -1,
  elapsed: 0,
  paused: false,
  started: false,
  last: 0,
  raf: 0,
  observer: null,

  load(slides) {
    this.slides = slides;
    this.index = -1;
    this.started = false;
    const feed = $("feed");
    this.sections = slides.map((slide, i) => {
      const [bg, ink] = slide.colors || THEMES[slide.theme] || THEMES.intro;
      return el("section", { class: "slide", "data-i": i, style: `background:${bg};color:${ink}` },
        ...slide.render().filter(Boolean));
    });
    feed.replaceChildren(...this.sections);
    feed.scrollTop = 0;
    const rail = $("rail");
    rail.replaceChildren(...slides.map(() => el("i", {}, el("b"))));
    rail.hidden = slides.length < 2;

    if (this.observer) this.observer.disconnect();
    this.observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) this.activate(Number(entry.target.dataset.i));
      }
    }, { root: feed, threshold: [0.6] });
    this.sections.forEach((section) => this.observer.observe(section));
    this.activate(0);

    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.tick(t));
  },

  /** The slide now on screen: its entrance plays again, its song starts and its clock resets. */
  activate(i) {
    if (i === this.index || !this.sections[i]) return;
    const before = this.sections[this.index];
    if (before) before.classList.remove("active");
    this.index = i;
    this.elapsed = 0;
    this.setPaused(false);
    const section = this.sections[i];
    void section.offsetWidth; // restart the entrance animations
    section.classList.add("active");
    countUp(section);
    [...$("rail").children].forEach((bar, n) => { bar.firstChild.style.height = n < i ? "100%" : "0%"; });
    const slide = this.slides[i];
    if (!slide.intro) this.started = true;
    audio.play(this.started && !slide.intro ? slide.track || null : null);
  },

  /** Scrolls to slide i; the feed's observer activates it once it is on screen. */
  go(i) {
    if (i < 0 || i >= this.slides.length) return;
    const feed = $("feed");
    feed.scrollTo({ top: i * feed.clientHeight, behavior: Math.abs(i - this.index) > 1 ? "instant" : "smooth" });
  },

  start() {
    this.started = true;
    audio.unlock();
    const hint = $("hint");
    hint.style.opacity = "1";
    setTimeout(() => (hint.style.opacity = "0"), 4500);
    this.go(1);
  },

  next() {
    if (this.slides[this.index] && this.slides[this.index].intro) return this.start();
    this.go(this.index + 1);
  },

  prev() { this.go(this.index - 1); },

  setPaused(on) {
    this.paused = on;
    $("stage").classList.toggle("paused", on);
    audio.pause(on);
  },

  tick(now) {
    const dt = now - this.last;
    this.last = now;
    const slide = this.slides[this.index];
    const bar = $("rail").children[this.index];
    if (slide && bar) {
      if (Number.isFinite(slide.duration)) {
        if (!this.paused && this.started) this.elapsed += dt;
        bar.firstChild.style.height = `${Math.min(100, (100 * this.elapsed) / slide.duration)}%`;
        if (this.elapsed >= slide.duration) {
          this.elapsed = -Infinity; // once: the observer resets it on arrival
          this.go(this.index + 1);
        }
      } else if (!slide.intro) {
        bar.firstChild.style.height = "100%";
      }
    }
    this.raf = requestAnimationFrame((t) => this.tick(t));
  },
};

function countUp(root) {
  root.querySelectorAll("[data-count]").forEach((node) => {
    const target = Number(node.dataset.count) || 0;
    node.textContent = "0";
    const start = performance.now() + 350;
    const ms = 1500;
    const step = (now) => {
      if (!node.isConnected || !root.classList.contains("active")) return;
      if (player.paused) return requestAnimationFrame(step);
      const t = Math.max(0, Math.min(1, (now - start) / ms));
      node.textContent = fmt(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

// taps, swipes, wheels and keys
(function controls() {
  const stage = $("stage");
  let down = null;
  const interactive = (e) => e.target.closest("button, select, a, input, .actions");

  // A tap (not a swipe) pauses or plays; on the first slide it starts the year.
  stage.addEventListener("pointerdown", (e) => {
    if (interactive(e)) return;
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  stage.addEventListener("pointerup", (e) => {
    audio.unlock();
    if (!down || interactive(e)) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 400;
    down = null;
    if (moved > 10 || !quick) return;
    const slide = player.slides[player.index];
    if (slide && slide.intro) player.start();
    else player.setPaused(!player.paused);
  });
  stage.addEventListener("pointercancel", () => { down = null; });
  // A swipe is a tap to the browser's autoplay rule only at its end.
  stage.addEventListener("touchend", () => audio.unlock(), { passive: true });
  stage.addEventListener("contextmenu", (e) => e.preventDefault());

  document.addEventListener("keydown", (e) => {
    if ($("player").hidden || e.target.matches("input, select")) return;
    audio.unlock();
    if (["ArrowDown", "PageDown", "ArrowRight", "j"].includes(e.key)) { e.preventDefault(); player.next(); }
    else if (["ArrowUp", "PageUp", "ArrowLeft", "k"].includes(e.key)) { e.preventDefault(); player.prev(); }
    else if (e.key === " ") { e.preventDefault(); player.setPaused(!player.paused); }
    else if (e.key.toLowerCase() === "m") audio.toggle();
  });
  $("mute").addEventListener("click", () => audio.toggle());
  $("close").addEventListener("click", signOut);
})();

// ------------------------------------------------------------------ loading and sign-in

function show(id) {
  for (const screen of ["login", "loading", "player"]) $(screen).hidden = screen !== id;
}

async function load(year) {
  show("loading");
  audio.stop();
  try {
    const response = await fetch(`/api/rewind${year ? `?year=${year}` : ""}`, { credentials: "same-origin" });
    if (response.status === 401) return show("login");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const story = await response.json();
    show("player");
    player.load(story.empty ? emptySlides(story) : buildSlides(story));
  } catch (error) {
    $("loading-text").textContent = "Something went wrong loading your year. Reload to try again.";
    console.error(error);
  }
}

async function signOut() {
  audio.stop();
  await fetch("/api/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
  show("login");
}

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const button = form.querySelector("button");
  $("login-error").textContent = "";
  button.disabled = true;
  try {
    const response = await fetch("/api/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: form.username.value, password: form.password.value }),
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) {
      $("login-error").textContent = answer.error || "Could not sign in.";
      return;
    }
    form.password.value = "";
    load();
  } finally {
    button.disabled = false;
  }
});

(async function boot() {
  try {
    const me = await (await fetch("/api/me", { credentials: "same-origin" })).json();
    if (me.user) return load();
  } catch { /* fall through to sign-in */ }
  show("login");
})();
