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
// The running version, as the server wrote it into the page (see CHANGELOG.md).
const VERSION = (document.querySelector('meta[name="version"]') || {}).content || "";
const VERSION_LABEL = /^[0-9]+\.[0-9]+\.[0-9]+$/.test(VERSION) ? ` · Octo Rewind ${VERSION}` : "";

const $ = (id) => document.getElementById(id);

// Reduce motion: the tick on the first slide. Until it's changed, it follows the device's own
// setting; a change is remembered on this device (a localStorage entry).
const DEVICE_CALM = window.matchMedia("(prefers-reduced-motion: reduce)");
// How long a slide takes to fade out, and the next to fade in, with Reduce motion on.
const FADE_MS = 160;
function calm() {
  let kept = null;
  try { kept = localStorage.getItem("rewind-calm"); } catch { /* not kept */ }
  return kept === null ? DEVICE_CALM.matches : kept === "1";
}
function setCalm(on) {
  try { localStorage.setItem("rewind-calm", on ? "1" : "0"); } catch { /* not kept */ }
  document.documentElement.classList.toggle("calm", on);
}
document.documentElement.classList.toggle("calm", calm());
DEVICE_CALM.addEventListener("change", () => document.documentElement.classList.toggle("calm", calm()));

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
  receipt:   ["#d9d2c3", "#111111"],
  guess:     ["#00e5ff", "#04161a"],
  album:     ["#264653", "#fbfaf7"],
  night:     ["#050816", "#fbfaf7"],
  repeat:    ["#9b5de5", "#fbfaf7"],
  hearts:    ["#ff4d6d", "#fbfaf7"],
  pack:      ["#1a1033", "#fbfaf7"],
  empty:     ["#1b1b3a", "#fbfaf7"],
};

const shuffled = (items) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** A slide that asks you to guess before the answer's own slide. It waits for a tap on one of
 * the choices, says whether it was right, then moves on to the answer. Its music never gives
 * the answer away: no song by (or of) any choice plays on it. */
function guessSlide({ question, choices, answer, label, sub, avoid }) {
  const slide = {
    theme: "guess",
    duration: Infinity,
    avoid,
    render: () => {
      const verdict = el("p", { class: "verdict", "aria-live": "polite" });
      const buttons = shuffled(choices).map((choice) =>
        el("button", {
          class: "choice",
          onclick: (e) => {
            if (slide.answered) return;
            slide.answered = true;
            const right = choice === answer;
            for (const b of buttons) {
              b.disabled = true;
              b.classList.add(b === e.currentTarget ? (right ? "right" : "wrong") : b.dataset.answer ? "right" : "dim");
            }
            verdict.textContent = right ? "You know yourself." : `Not quite. It was ${label(answer)}.`;
            // Answered, it becomes a short timed slide: the reveal shows, then the answer's slide.
            slide.duration = 2200;
            if (player.slides[player.index] === slide) player.elapsed = 0;
          },
          "data-answer": choice === answer ? "1" : null,
        }, el("b", {}, label(choice)), sub ? el("span", {}, sub(choice)) : null));
      return [
        rise(el("div", { class: "kicker" }, "Guess first"), 0.1),
        rise(el("h2", {}, question), 0.25),
        el("div", { class: "choices" }, buttons.map((b, i) => rise(b, 0.5 + i * 0.12))),
        verdict,
      ];
    },
  };
  return slide;
}

// A card's rarity, by its rank (#4 and #5 are Common), and its colours: the frame's foil, the
// card's own background and the colour of its small print. The slide and the picture share them.
const TIERS = [
  { name: "Legendary", frame: ["#fff4b8", "#ffd23f", "#ff8a00"], bg: ["#5a3a00", "#1a0f00"], accent: "#ffd23f" },
  { name: "Epic", frame: ["#ffb3dc", "#b15cff", "#5b2bd9"], bg: ["#43198a", "#12072a"], accent: "#e2b8ff" },
  { name: "Rare", frame: ["#a8ecff", "#3a86ff", "#1d4ed8"], bg: ["#113a78", "#06142e"], accent: "#93d4ff" },
  { name: "Common", frame: ["#f6f6fb", "#a3a3b8", "#e4e4ee"], bg: ["#3a3a48", "#16161d"], accent: "#d8d8e4" },
];
const tierOf = (rank) => TIERS[Math.min(rank, TIERS.length - 1)];
const tierStyle = (rank) => {
  const t = tierOf(rank);
  return `--f1:${t.frame[0]};--f2:${t.frame[1]};--f3:${t.frame[2]};--b1:${t.bg[0]};--b2:${t.bg[1]};--acc:${t.accent}`;
};
/** An artist's share of your listening minutes, as the cards show it. */
const shareOfYear = (story, artist) => {
  const pct = story.minutes ? (100 * artist.minutes) / story.minutes : 0;
  return pct >= 1 ? `${Math.round(pct)}%` : "<1%";
};

/** Your top artists as a pack of cards: swipe across its top to rip it open, then swipe the
 * cards away, from your #5 to your #1. Each card's artist plays as it turns; until then, the
 * music is by none of them, so it gives nothing away. With your #1 out, the cards can be shared
 * as a picture, and the slide moves on after a while. */
function packSlide(story, artists, artistTrack) {
  const names = artists.map((a) => a.name.toLowerCase());
  const order = [...artists.keys()].reverse(); // the ranks, from the last to #1
  let opened = false;
  let shown = -1; // the card face up, in order

  const slide = {
    theme: "pack",
    plain: true, // the pack is the picture: one colour behind it, with glitter
    duration: Infinity,
    avoid: (t) => names.includes(t.artist.toLowerCase()),
    onShow: () => {
      audio.prepare(order.slice(0, 2).map((r) => artistTrack(artists[r])));
      pictureFile(story, "cards").catch(() => {}); // ready for a tap on Share
    },
    render: () => {
      const title = el("h2", {}, "Rip open your pack");
      const hint = el("p", { class: "pack-hint", "aria-live": "polite" }, "Swipe across the top to rip it open.");
      const cards = order.map((rank, k) => {
        const a = artists[rank];
        const song = a.songs && a.songs[0];
        return el("div", { class: `tcard${rank === 0 ? " legendary" : ""}`, style: `--k:${k};${tierStyle(rank)}` },
          el("div", { class: "tcard-inner" },
            el("div", { class: "tcard-back" }, el("b", {}, "Octo"), el("span", {}, "Rewind")),
            el("div", { class: "tcard-front" },
              el("i", { class: "tcard-shine" }),
              el("div", { class: "tcard-head" }, el("b", {}, `#${rank + 1}`), el("span", {}, tierOf(rank).name)),
              Object.assign(art(a.picture, "tcard-art", a.name), { draggable: false }),
              el("div", { class: "tcard-name" }, a.name),
              el("dl", { class: "tcard-stats" },
                el("div", {}, el("dt", {}, "Plays"), el("dd", {}, fmt(a.plays))),
                el("div", {}, el("dt", {}, "Minutes"), el("dd", {}, fmt(a.minutes))),
                el("div", {}, el("dt", {}, `Of ${story.year}`), el("dd", {}, shareOfYear(story, a)))),
              song ? el("div", { class: "tcard-song" }, `♪ ${song.title}`) : null)));
      });
      const deck = el("button", { class: "deck", "aria-label": "Next card", tabindex: "-1" }, cards);
      const strip = el("span", { class: "pack-top" });
      // A foil booster pack: a crimped seal at each end, and on its face three mystery cards.
      const pack = el("button", { class: "pack", "aria-label": "Open the pack" },
        strip,
        el("span", { class: "pack-tear" }),
        el("span", { class: "pack-body" },
          el("span", { class: "pack-brand" }, "Octo Rewind"),
          el("span", { class: "pack-fan" }, el("i", {}, "?"), el("i", {}, "?"), el("i", {}, "?")),
          el("span", { class: "pack-year" }, String(story.year)),
          el("span", { class: "pack-title" }, "Top artists"),
          el("span", { class: "pack-count" }, `${artists.length} cards inside`),
          el("i", { class: "pack-sheen" })),
        el("span", { class: "pack-bottom" }));
      const label = sharesPictures() ? "↗ Share" : "⤓ Save image";
      const actions = el("div", { class: "actions pack-actions", hidden: true },
        el("button", {
          "data-label": label,
          onclick: (e) => {
            player.elapsed = 0; // time to share, before it moves on
            saveImage(story, e.currentTarget, "cards");
          },
        }, label));

      const here = () => player.slides[player.index] === slide;
      const playFor = (rank) => {
        if (!here() || player.paused) return;
        audio.play(artistTrack(artists[rank]) || null);
        audio.settled(); // now, not after a slide's landing
        const next = order[shown + 1];
        if (next !== undefined) audio.prepare([artistTrack(artists[next])]);
      };

      /** Sends the card on top away, left (-1) or right (1). */
      const fling = (card, dir) => {
        card.classList.remove("dragging", "nudge");
        card.classList.add("gone");
        card.style.transform = `translate(${dir * 150}%, 6%) rotate(${dir * 26}deg)`;
        setTimeout(() => { card.style.visibility = "hidden"; }, 600); // off screen: nothing to draw
      };

      /** The next card turns face up; the one before it goes the way it was swiped. */
      const turn = (dir = 1) => {
        if (shown >= cards.length - 1) return;
        if (shown >= 0) fling(cards[shown], dir);
        shown += 1;
        const rank = order[shown];
        cards[shown].classList.add("up");
        if (shown === 0) cards[0].classList.add("nudge"); // shows it can be swiped
        playFor(rank);
        if (rank === 0) {
          deck.classList.add("done");
          hint.textContent = `Your #1: ${artists[0].name}.`;
          actions.hidden = false;
          // All out: it becomes a timed slide, with time to share, then your top artist's slide.
          slide.duration = 12000;
          if (here()) player.elapsed = 0;
        } else {
          hint.textContent = `Your #${rank + 1}. Swipe it away for the next one.`;
        }
      };

      const open = (dir) => {
        if (opened) return;
        opened = true;
        pack.style.setProperty("--dir", dir);
        strip.style.transform = ""; // from where the finger left it, on its way off
        pack.classList.remove("ripping");
        pack.classList.add("torn");
        deck.classList.add("out");
        deck.removeAttribute("tabindex");
        title.textContent = "Your top artists";
        hint.textContent = "";
        setTimeout(() => turn(), 750);
        setTimeout(() => { pack.hidden = true; }, 1300); // gone: its foil stops being drawn
      };

      // Ripping: the strip at the top follows the finger sideways, lifting at the end it's pulled
      // from; far enough, and it comes off. Up and down still move between the slides.
      let rip = null;
      pack.addEventListener("pointerdown", (e) => {
        if (opened) return;
        rip = { x: e.clientX, w: pack.offsetWidth };
        try { pack.setPointerCapture(e.pointerId); } catch { /* it ended already */ }
        pack.classList.add("ripping");
      });
      pack.addEventListener("pointermove", (e) => {
        if (!rip) return;
        const dx = e.clientX - rip.x;
        const p = Math.min(1, Math.abs(dx) / (rip.w * 0.5));
        strip.style.transformOrigin = dx > 0 ? "100% 100%" : "0% 100%";
        strip.style.transform = `translate(${dx * 0.3}px, ${-p * 12}px) rotate(${Math.sign(dx) * p * 9}deg)`;
      });
      const endRip = (e, cancelled) => {
        if (!rip) return;
        const dx = e.clientX - rip.x;
        const far = !cancelled && Math.abs(dx) > rip.w * 0.3;
        rip = null;
        if (far) return open(Math.sign(dx));
        pack.classList.remove("ripping");
        strip.style.transform = "";
      };
      pack.addEventListener("pointerup", (e) => endRip(e, false));
      pack.addEventListener("pointercancel", (e) => endRip(e, true));
      pack.addEventListener("click", (e) => { if (e.detail === 0) open(1); }); // the keyboard

      // Swiping: the card on top follows the finger, and goes far enough to be sent away.
      let swipe = null;
      deck.addEventListener("pointerdown", (e) => {
        const card = cards[shown];
        if (!card || deck.classList.contains("done")) return;
        swipe = { x: e.clientX, card, w: card.offsetWidth };
        try { deck.setPointerCapture(e.pointerId); } catch { /* it ended already */ }
        card.classList.remove("nudge");
        card.classList.add("dragging");
      });
      // The card follows the finger once a frame, however often the screen reports it.
      let frame = 0;
      deck.addEventListener("pointermove", (e) => {
        if (swipe) {
          swipe.dx = e.clientX - swipe.x;
          if (!frame) frame = requestAnimationFrame(() => {
            frame = 0;
            if (!swipe) return;
            const dx = swipe.dx;
            swipe.card.style.transform = `translate3d(${dx}px, ${Math.abs(dx) * 0.06}px, 0) rotate(${dx / 16}deg)`;
          });
          return;
        }
        // A mouse over the card on top: it leans toward the pointer, and its foil catches the light.
        const card = cards[shown];
        if (!card || e.pointerType !== "mouse") return;
        const box = card.getBoundingClientRect();
        const x = (e.clientX - box.left) / box.width - 0.5;
        const y = (e.clientY - box.top) / box.height - 0.5;
        card.style.setProperty("--rx", `${(-y * 14).toFixed(1)}deg`);
        card.style.setProperty("--ry", `${(x * 14).toFixed(1)}deg`);
        card.style.setProperty("--mx", `${Math.round((x + 0.5) * 100)}%`);
      });
      const endSwipe = (e, cancelled) => {
        if (!swipe) return;
        const { card, w } = swipe;
        const dx = e.clientX - swipe.x;
        swipe = null;
        cancelAnimationFrame(frame);
        frame = 0;
        if (!cancelled && Math.abs(dx) > w * 0.28) return turn(Math.sign(dx));
        card.classList.remove("dragging");
        card.style.transform = "";
      };
      deck.addEventListener("pointerup", (e) => endSwipe(e, false));
      deck.addEventListener("pointercancel", (e) => endSwipe(e, true));
      deck.addEventListener("pointerleave", () => {
        const card = cards[shown];
        if (card) for (const v of ["--rx", "--ry", "--mx"]) card.style.removeProperty(v);
      });
      deck.addEventListener("click", (e) => { if (e.detail === 0) turn(1); }); // the keyboard
      // A mouse dragging from the photo moves the card, not a copy of the photo.
      deck.addEventListener("dragstart", (e) => e.preventDefault());

      return [
        rise(el("div", { class: "kicker" }, `Your ${story.year} collection`), 0.1),
        rise(title, 0.25),
        pop(el("div", { class: "pack-area" }, deck, pack), 0.45),
        rise(hint, 0.8),
        actions,
      ];
    },
  };
  return slide;
}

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
      rise(el("div", { class: "kicker" }, `Hi ${story.name}`), 0.1),
      rise(el("h2", {}, "Your ", el("span", { style: "color:#ff5a36" }, String(story.year)), el("br"), "in music"), 0.25),
      rise(el("p", { class: "muted" }, "Turn your sound on. Let's rewind."), 0.5),
      story.years && story.years.length > 1 ? rise(yearPicker(story), 0.6) : null,
      rise(el("button", { class: "start", onclick: () => player.start() }, "▶  Play my year"), 0.75),
      rise(el("label", { class: "calm-toggle" },
        el("input", { type: "checkbox", checked: calm(), onchange: (e) => setCalm(e.target.checked) }),
        "Reduce motion"), 0.85),
    ],
  });

  // 2. Minutes
  slides.push({
    theme: "minutes",
    duration: 7000,
    render: () => [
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
    slides.push({
      theme: "age",
      duration: 8000,
      render: () => [
        rise(el("h3", {}, "Your listening age is"), 0.1),
        pop(el("div", { class: "big", "data-count": la.age }, "0"), 0.4),
        rise(el("h2", {}, `Your year sounded like the ${la.decade}.`), 1.4),
        rise(el("p", {}, `Half of what you played came out in ${la.middleYear} or before, and the music we hear at 18 tends to stay with us.`), 1.7),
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

  // Your top artists as a pack of cards
  if (artists.length >= 3) slides.push(packSlide(story, artists.slice(0, 5), artistTrack));

  // 5. Top artist
  if (artists.length) {
    const top = artists[0];
    slides.push({
      theme: "artist",
      duration: 9000,
      track: artistTrack(top),
      render: () => [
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
      plain: true, // a list: one solid colour, no album art behind it
      // The artist after the one the slide before played.
      track: artistTrack(artists[1]),
      duration: 8000,
      render: () => [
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

  // Guess your song of the year
  if (songs.length >= 3) {
    const keys = songs.slice(0, 3).map((s) => `${s.artist}\u0000${s.title}`.toLowerCase());
    slides.push(guessSlide({
      question: "Which was your song of the year?",
      choices: songs.slice(0, 3),
      answer: songs[0],
      label: (s) => s.title,
      sub: (s) => s.artist,
      avoid: (t) => keys.includes(`${t.artist}\u0000${t.title}`.toLowerCase()),
    }));
  }

  // 7. Top song
  if (songs.length) {
    const top = songs[0];
    slides.push({
      theme: "song",
      duration: 10000,
      track: songTrack(top),
      render: () => [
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
      plain: true, // a list: one solid colour, no album art behind it
      duration: 9000,
      track: songTrack(songs[1]),
      render: () => [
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

  // Top album
  const album = (story.topAlbums || [])[0];
  if (album && album.plays >= 5) {
    slides.push({
      theme: "album",
      duration: 8000,
      track: songTrack(album.song),
      render: () => [
        rise(el("h3", {}, "Your album of the year"), 0.1),
        pop(art(album.cover, "art", album.album), 0.4),
        rise(el("div", { class: "huge", style: "font-size:clamp(2rem,10vmin,3.6rem)" }, album.album), 1.0),
        rise(el("p", {}, album.artist), 1.2),
        rise(el("p", { style: "font-weight:800" },
          `${plural(album.plays, "play", "plays")} across ${plural(album.songs, "song", "songs")}, ${plural(album.minutes, "minute", "minutes")} in all.`), 1.6),
      ],
    });
  }

  // 9. The clock
  const maxHour = Math.max(...story.hours, 1);
  slides.push({
    theme: "clock",
    duration: 8000,
    render: () => [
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

  // Late-night song: the most played between midnight and 4 a.m.
  if (story.lateNight) {
    const n = story.lateNight;
    slides.push({
      theme: "night",
      duration: 8000,
      track: songTrack(n),
      render: () => [
        ...stars(),
        rise(el("h3", {}, "When everyone else was asleep"), 0.1),
        rise(el("p", {}, "Your late-night song, between midnight and 4 a.m.:"), 0.35),
        pop(art(n.cover, "art", n.title), 0.6),
        rise(el("div", { class: "huge", style: "color:#ffd23f;font-size:clamp(2rem,10vmin,3.6rem)" }, n.title), 1.1),
        rise(el("p", {}, `${n.artist} · ${plural(n.plays, "time", "times")} after midnight`), 1.4),
      ],
    });
  }

  // Sound status
  if (story.soundStatus) {
    slides.push({
      theme: "status",
      duration: 7000,
      render: () => [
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
      rise(el("h3", {}, "Your longest streak"), 0.1),
      pop(el("div", { class: "big", "data-count": story.streak.days }, "0"), 0.35),
      rise(el("h2", {}, story.streak.days === 1 ? "day of music" : "days in a row"), 0.7),
      rise(el("p", {}, story.streak.days > 1 ? `From ${dayName(story.streak.from)} to ${dayName(story.streak.to)}.` : "Every day counts."), 1.0),
      rise(el("div", { class: "stat", style: "margin-top:16px" },
        el("b", {}, plural(story.biggestDay.minutes, "minute", "minutes")),
        el("span", {}, `on ${dayName(story.biggestDay.date)}, your biggest day`)), 1.4),
    ],
  });

  // On repeat: the most one song played in a day
  if (story.onRepeat) {
    const r = story.onRepeat;
    slides.push({
      theme: "repeat",
      duration: 8000,
      track: songTrack(r),
      render: () => [
        rise(el("h3", {}, `On ${dayName(r.date)}, one song wouldn't let go`), 0.1),
        pop(el("div", { class: "big", "data-count": r.times }, "0"), 0.4),
        rise(el("h2", {}, "times in one day"), 0.8),
        rise(el("div", { class: "stat", style: "margin-top:10px;display:flex;gap:12px;align-items:center" },
          art(r.cover, "twin-art", ""),
          el("div", { style: "min-width:0" }, el("b", { style: "font-size:1.3rem" }, r.title), el("span", {}, r.artist))), 1.2),
      ],
    });
  }

  // 12. First song
  slides.push({
    theme: "first",
    track: songTrack(story.firstSong),
    duration: 6000,
    render: () => [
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

  // Hearts: the first of the year, and the hearted song played most
  if (story.hearts) {
    const h = story.hearts;
    const same = h.first.artist === h.favourite.artist && h.first.title === h.favourite.title;
    slides.push({
      theme: "hearts",
      duration: 8000,
      track: songTrack(h.favourite),
      render: () => [
        rise(el("h3", {}, `Your first heart of the year, on ${dayName(h.first.at)}`), 0.1),
        pop(el("div", { class: "huge" }, "♥ ", h.first.title), 0.4),
        rise(el("p", {}, h.first.artist), 0.8),
        rise(el("div", { class: "stat", style: "margin-top:12px;display:flex;gap:12px;align-items:center" },
          art(h.favourite.cover, "twin-art", ""),
          el("div", { style: "min-width:0" },
            el("span", {}, same ? "And it stayed your favourite:" : "The hearted song you played most:"),
            el("b", { style: "font-size:1.3rem;margin-top:4px" }, h.favourite.title),
            el("span", {}, `${h.favourite.artist} · ${plural(h.favourite.plays, "play", "plays")}`))), 1.2),
      ],
    });
  }

  // Audio twin, on this server
  if (story.twin) {
    const t = story.twin;
    slides.push({
      theme: "twin",
      duration: 9000,
      track: songTrack(t.song),
      render: () => [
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
        rise(el("h3", {}, "If your year were a place, it would be"), 0.1),
        pop(el("div", { class: "huge", style: `color:${pl.accent}` }, pl.name), 0.4),
        rise(el("h2", { style: "font-size:1.6rem" }, pl.when), 0.9),
      ],
    });
  }

  // Listening receipt
  if (story.receipt && story.receipt.length) {
    slides.push({
      theme: "receipt",
      duration: 9000,
      render: () => [
        // Pinned to the slide at an angle: the entrance on the outside, the tilt inside it (the
        // entrance would otherwise undo the tilt), then the pin and the paper.
        rise(el("div", {}, el("div", { class: "receipt-tilt" }, el("span", { class: "pin", "aria-hidden": "true" }), el("div", { class: "receipt" },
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
        ))), 0.15),
      ],
    });
  }

  // 14. Summary
  slides.push({
    theme: "summary",
    duration: Infinity,
    // The picture to share is made as the slide shows, so Share opens the menu at once.
    onShow: () => { pictureFile(story).catch(() => {}); },
    track: songTrack(songs[0]),
    render: () => [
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
        rise(el("p", { style: "font-size:.85rem;opacity:.7" }, sharesPictures() ? "Share it as a picture. " : "Save it as an image to share it. ",
          el("a", { href: SOURCE_URL, target: "_blank", rel: "noopener", style: "color:inherit" }, "Source code"), ` · AGPL-3.0${VERSION_LABEL}`), 0.9),
        rise(el("div", { class: "actions" },
          sharesPictures()
            ? el("button", { "data-label": "↗ Share", onclick: (e) => saveImage(story, e.currentTarget) }, "↗ Share")
            : el("button", { "data-label": "⤓ Save image", onclick: (e) => saveImage(story, e.currentTarget) }, "⤓ Save image"),
          el("button", { class: "ghost", onclick: () => player.go(1) }, "↺ Watch again"),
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
      // A guess slide's music never gives its answer away.
      const fits = (t) => t !== before && !(slide.avoid && slide.avoid(t));
      let pick = soundtrack.find((t) => !used.has(t.preview) && fits(t));
      if (!pick) {
        // Every song was heard: go round again, still never twice in a row.
        for (let k = 0; k < soundtrack.length && !pick; k++) {
          const t = soundtrack[(cursor + k) % soundtrack.length];
          if (fits(t)) { pick = t; cursor = (cursor + k + 1) % soundtrack.length; }
        }
      }
      slide.track = pick || null;
    }
    if (slide.track) used.add(slide.track.preview);
    before = slide.track;
  }
}

/** Glitter for a slide that is one solid colour: small four-point sparkles that twinkle in and
 * out at random, mostly white with some gold (on a light slide, its own dark ink instead of
 * white, so they still show). Only numbers and the slide's own theme colour go into the styles. */
function glitter(ink, count = 34) {
  const light = /^#f/i.test(ink); // light ink: a dark slide
  const main = light ? "#ffffff" : ink;
  return el("div", { class: "glitter", "aria-hidden": "true" },
    Array.from({ length: count }, (_, n) => {
      const size = 5 + Math.random() * 9;
      return el("i", {
        style: `left:${(Math.random() * 100).toFixed(1)}%;top:${(Math.random() * 100).toFixed(1)}%;`
          + `width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;`
          + `background:${n % 3 === 0 ? "#ffd23f" : main};`
          + `animation-duration:${(1.6 + Math.random() * 2.4).toFixed(2)}s;animation-delay:-${(Math.random() * 4).toFixed(2)}s`,
      });
    }));
}

// ------------------------------------------------------------------ the window behind (computers)

// The layout phones get (as in rewind.css): the slides fill the screen. Anything else is a
// computer, where the slides stay in a phone-shaped column in the middle of the window and their
// colours and animations fill the whole window behind it.
const PHONE_LAYOUT = window.matchMedia("(max-width: 699px), (hover: none) and (pointer: coarse) and (max-width: 1024px)");

function useWideLayout() {
  const wide = !PHONE_LAYOUT.matches;
  document.documentElement.classList.toggle("wide", wide);
  if (!wide) $("backdrop").replaceChildren();
  else if (player.slides[player.index]) paintBackdrop(player.slides[player.index], true);
}

/** On a computer, the whole window takes the look of the slide on screen: its colour and glitter,
 * or its song's blurred cover fading into grayish-black. The new look fades in over the old. */
function paintBackdrop(slide, again) {
  const box = $("backdrop");
  if (!document.documentElement.classList.contains("wide") || !slide || !slide.look) return;
  const look = slide.look;
  const key = look.art ? `art ${look.art}` : `solid ${look.bg}`;
  if (!again && box.dataset.look === key) return; // the same look carries on
  box.dataset.look = key;
  // (The cover address was checked as a plain https address when the slides were built.)
  const layer = look.art
    ? el("div", { class: "backdrop-layer cover-bg", style: `--art:url("${look.art}")` })
    : el("div", { class: "backdrop-layer", style: `background:${look.bg}` }, glitter(look.ink, 110));
  const older = [...box.children];
  box.append(layer);
  requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add("on")));
  setTimeout(() => older.forEach((node) => node.remove()), 800);
}

/** Small twinkling stars, for the late-night slide. */
function stars() {
  return Array.from({ length: 18 }, (_, i) =>
    el("i", {
      class: "star",
      style: `left:${(i * 37) % 100}%;top:${(i * 53) % 70}%;animation-delay:-${(i * 0.7) % 3}s;transform:scale(${0.6 + ((i * 7) % 5) / 5})`,
    }));
}

// ------------------------------------------------------------------ the shareable image

/** Draws the summary as a 1080 × 1920 picture, the size of a story post. */
async function summaryImage(story, withCover) {
  const W = 1080, H = 1920, P = 90;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  const DISPLAY = '"Archivo Black", "Arial Black", "Helvetica Neue", Arial, sans-serif';
  const TEXT = 'Inter, "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif';
  const songs = story.topSongs || [];
  const artists = story.topArtists || [];

  // The song of the year's cover, when it can be had (through this server: see loadImage).
  const coverUrl = withCover && songs[0] && songs[0].cover;
  const cover = coverUrl ? await loadImage(coverUrl) : null;

  // The background, as on the slides: the cover blurred, fading into grayish-black at the bottom;
  // without a cover, the solid colour with glitter.
  c.fillStyle = "#18181b";
  c.fillRect(0, 0, W, H);
  if (cover) {
    // Blurred by shrinking it to a few pixels and stretching it back (works in every browser).
    const tiny = document.createElement("canvas");
    tiny.width = tiny.height = 12;
    const t = tiny.getContext("2d");
    t.imageSmoothingQuality = "high";
    t.drawImage(cover, 0, 0, 12, 12);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(tiny, (W - H) / 2, 0, H, H); // a square as tall as the picture, centred
    const fade = c.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(0, "rgba(24,24,27,.45)");
    fade.addColorStop(0.4, "rgba(24,24,27,.6)");
    fade.addColorStop(0.72, "rgba(24,24,27,.92)");
    fade.addColorStop(0.86, "#18181b");
    fade.addColorStop(1, "#18181b");
    c.fillStyle = fade;
    c.fillRect(0, 0, W, H);
  } else {
    c.fillStyle = "#15151f";
    c.fillRect(0, 0, W, H);
    sparkles(c, W, H, 40);
  }
  c.textBaseline = "alphabetic";

  /** Text cut short with an ellipsis to fit the width. */
  const fit = (text, max) => {
    text = String(text);
    if (c.measureText(text).width <= max) return text;
    while (text.length > 1 && c.measureText(text + "…").width > max) text = text.slice(0, -1);
    return text.trimEnd() + "…";
  };
  const write = (text, x, y, font, color, max = W - 2 * P) => {
    c.font = font;
    c.fillStyle = color;
    c.fillText(fit(text, max), x, y);
  };
  const label = (text, x, y, max = (W - 2 * P) / 2 - 20) => {
    c.font = `800 30px ${TEXT}`;
    c.fillStyle = "rgba(251,250,247,.7)";
    if ("letterSpacing" in c) c.letterSpacing = "5px";
    c.fillText(fit(text.toUpperCase(), max), x, y);
    if ("letterSpacing" in c) c.letterSpacing = "0px";
  };

  /** Text on up to two lines, broken between words; what still doesn't fit is cut short. */
  const writeLines = (text, x, y, font, color, max, lineHeight) => {
    c.font = font;
    const words = String(text).split(/\s+/);
    let first = words.shift() || "";
    while (words.length && c.measureText(`${first} ${words[0]}`).width <= max) first += ` ${words.shift()}`;
    write(first, x, y, font, color, max);
    if (words.length) write(words.join(" "), x, y + lineHeight, font, color, max);
  };

  // No name on the picture: it's made to be shared.
  label(`My ${story.year} · Octo Rewind`, P, 170, W - 2 * P);

  const size = 560, cx = (W - size) / 2, cy = 230;
  if (cover) {
    c.save();
    c.shadowColor = "rgba(0,0,0,.5)";
    c.shadowBlur = 60;
    c.shadowOffsetY = 24;
    c.beginPath();
    c.roundRect ? c.roundRect(cx, cy, size, size, 28) : c.rect(cx, cy, size, size);
    c.fillStyle = "#000";
    c.fill();
    c.clip();
    c.drawImage(cover, cx, cy, size, size);
    c.restore();
  } else if (songs[0]) {
    write(songs[0].title, P, 520, `900 96px ${DISPLAY}`, "#fbfaf7");
    write(songs[0].artist, P, 600, `600 44px ${TEXT}`, "rgba(251,250,247,.8)");
  }

  const col = (W - 2 * P) / 2 + 10, colW = (W - 2 * P) / 2 - 20;
  label("Top artists", P, 905);
  label("Top songs", P + col, 905);
  for (let i = 0; i < 5; i++) {
    const y = 975 + i * 66;
    if (artists[i]) write(`${i + 1}  ${artists[i].name}`, P, y, `700 42px ${TEXT}`, "#fbfaf7", colW);
    if (songs[i]) write(`${i + 1}  ${songs[i].title}`, P + col, y, `700 42px ${TEXT}`, "#fbfaf7", colW);
  }

  label("Minutes", P, 1370);
  label("Top genre", P + col, 1370);
  write(fmt(story.minutes), P, 1475, `900 100px ${DISPLAY}`, "#fbfaf7", colW);
  write(((story.topGenres || [])[0] || {}).name || "—", P + col, 1465, `900 70px ${DISPLAY}`, "#fbfaf7", colW);

  label("Personality", P, 1590);
  label("Sound status", P + col, 1590);
  writeLines(story.persona ? story.persona.name : "—", P, 1660, `900 50px ${DISPLAY}`, "#ffd23f", colW, 58);
  writeLines(story.soundStatus ? story.soundStatus.name : "—", P + col, 1660, `900 50px ${DISPLAY}`, "#ffd23f", colW, 58);

  write("OCTO REWIND", P, H - 90, `900 34px ${DISPLAY}`, "rgba(251,250,247,.55)");

  return new Promise((resolve, reject) => {
    try { canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no image"))), "image/png"); }
    catch (error) { reject(error); } // a cover drawn without Deezer's leave: drawn again without it
  });
}

/** Glitter for a picture: four-point sparkles, white and gold. */
function sparkles(c, W, H, count) {
  for (let n = 0; n < count; n++) {
    const x = Math.random() * W, y = Math.random() * H, r = 6 + Math.random() * 12;
    c.globalAlpha = 0.25 + Math.random() * 0.45;
    c.fillStyle = n % 3 === 0 ? "#ffd23f" : "#ffffff";
    c.beginPath();
    c.moveTo(x, y - r); c.lineTo(x + r * 0.22, y - r * 0.22); c.lineTo(x + r, y); c.lineTo(x + r * 0.22, y + r * 0.22);
    c.lineTo(x, y + r); c.lineTo(x - r * 0.22, y + r * 0.22); c.lineTo(x - r, y); c.lineTo(x - r * 0.22, y - r * 0.22);
    c.closePath();
    c.fill();
  }
  c.globalAlpha = 1;
}

/** Draws your top artists' cards as a 1080 × 1920 picture: your #1 as a big card, the others
 * below it. With `withArt`, the artists' photos (through this server: see loadImage). */
async function cardsImage(story, withArt) {
  const W = 1080, H = 1920, P = 90;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext("2d");
  const DISPLAY = '"Archivo Black", "Arial Black", "Helvetica Neue", Arial, sans-serif';
  const TEXT = 'Inter, "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif';
  const artists = (story.topArtists || []).slice(0, 5);
  const photos = await Promise.all(artists.map((a) => (withArt && a.picture ? loadImage(a.picture) : null)));

  const [bg, ink] = THEMES.pack;
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  sparkles(c, W, H, 50);
  c.textBaseline = "alphabetic";

  const fit = (text, max) => {
    text = String(text);
    if (c.measureText(text).width <= max) return text;
    while (text.length > 1 && c.measureText(text + "…").width > max) text = text.slice(0, -1);
    return text.trimEnd() + "…";
  };
  const write = (text, x, y, font, color, max, align = "left") => {
    c.font = font;
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(fit(text, max), x, y);
    c.textAlign = "left";
  };
  const spaced = (on) => { if ("letterSpacing" in c) c.letterSpacing = on ? "4px" : "0px"; };
  const box = (x, y, w, h, r) => {
    c.beginPath();
    c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h);
  };
  const gradient = (x, y, w, h, stops) => {
    const g = c.createLinearGradient(x, y, x + w, y + h);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  };
  /** The frame's foil, the card's background, and the shine of a Legendary. */
  const frame = (x, y, w, h, rank, r, edge) => {
    const t = tierOf(rank);
    c.save();
    c.shadowColor = rank === 0 ? "rgba(255,210,63,.55)" : "rgba(0,0,0,.5)";
    c.shadowBlur = rank === 0 ? 70 : 40;
    c.shadowOffsetY = rank === 0 ? 0 : 16;
    box(x, y, w, h, r);
    c.fillStyle = gradient(x, y, w, h, t.frame);
    c.fill();
    c.restore();
    box(x + edge, y + edge, w - 2 * edge, h - 2 * edge, r - edge / 2);
    c.fillStyle = gradient(x, y, w * 0.4, h, t.bg);
    c.fill();
    if (rank === 0) {
      c.save();
      c.clip();
      c.globalAlpha = 0.12;
      c.fillStyle = gradient(x, y, w, h * 0.3, ["#ff3d7f", "#ffd23f", "#2bd99f", "#00e5ff", "#9b5de5"]);
      c.fillRect(x, y, w, h);
      c.restore();
    }
  };
  /** The artist's photo; without one, their initial. */
  const photo = (img, x, y, w, h, r, rank, name) => {
    c.save();
    box(x, y, w, h, r);
    c.fillStyle = "rgba(255,255,255,.08)";
    c.fill();
    if (img) {
      c.clip();
      const s = Math.max(w / img.width, h / img.height);
      c.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
    } else {
      c.font = `900 ${Math.round(h * 0.45)}px ${DISPLAY}`;
      c.fillStyle = tierOf(rank).accent;
      c.globalAlpha = 0.8;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText([...String(name).trim()][0] || "♪", x + w / 2, y + h / 2);
    }
    c.restore();
    c.lineWidth = 4;
    c.strokeStyle = tierOf(rank).accent;
    box(x, y, w, h, r);
    c.stroke();
  };
  const badge = (text, right, y, size, rank) => {
    c.font = `800 ${size}px ${TEXT}`;
    spaced(true);
    const w = c.measureText(text).width + size * 1.4, h = size * 1.7;
    box(right - w, y - h * 0.72, w, h, h / 2);
    c.fillStyle = gradient(right - w, y, w, 0, tierOf(rank).frame);
    c.fill();
    c.fillStyle = "#111";
    c.textAlign = "center";
    c.fillText(text, right - w / 2, y);
    c.textAlign = "left";
    spaced(false);
  };

  spaced(true);
  write(`My ${story.year} top artists · Octo Rewind`.toUpperCase(), P, 150, `800 30px ${TEXT}`, "rgba(251,250,247,.75)", W - 2 * P);
  spaced(false);

  // Your #1: a big card.
  if (artists[0]) {
    const a = artists[0];
    const w = 640, h = 896, x = (W - w) / 2, y = 200, pad = 34;
    frame(x, y, w, h, 0, 34, 14);
    write("#1", x + pad, y + 92, `900 66px ${DISPLAY}`, ink, 200);
    badge(tierOf(0).name.toUpperCase(), x + w - pad, y + 80, 24, 0);
    photo(photos[0], x + pad, y + 120, w - 2 * pad, 470, 18, 0, a.name);
    write(a.name, x + pad, y + 660, `900 52px ${DISPLAY}`, ink, w - 2 * pad);
    const stats = [["Plays", fmt(a.plays)], ["Minutes", fmt(a.minutes)], [`Of ${story.year}`, shareOfYear(story, a)]];
    const cw = (w - 2 * pad - 2 * 14) / 3;
    stats.forEach(([k, v], i) => {
      const sx = x + pad + i * (cw + 14), sy = y + 690;
      box(sx, sy, cw, 110, 14);
      c.fillStyle = "rgba(255,255,255,.09)";
      c.fill();
      spaced(true);
      write(k.toUpperCase(), sx + 18, sy + 40, `800 22px ${TEXT}`, tierOf(0).accent, cw - 30);
      spaced(false);
      write(v, sx + 18, sy + 90, `900 40px ${TEXT}`, ink, cw - 30);
    });
    const song = a.songs && a.songs[0];
    if (song) write(`♪ ${song.title}`, x + pad, y + 852, `700 30px ${TEXT}`, "rgba(251,250,247,.75)", w - 2 * pad);
  }

  // #2 to #5: smaller cards, two by two.
  const gap = 28, mw = (W - 2 * P - gap) / 2, mh = 250;
  artists.slice(1).forEach((a, n) => {
    const rank = n + 1;
    const x = P + (n % 2) * (mw + gap), y = 1150 + Math.floor(n / 2) * (mh + gap), pad = 20;
    frame(x, y, mw, mh, rank, 22, 9);
    const ps = mh - 2 * pad;
    photo(photos[rank], x + pad, y + pad, ps, ps, 12, rank, a.name);
    const tx = x + pad + ps + 20, tw = mw - (tx - x) - pad;
    write(`#${rank + 1}`, tx, y + 70, `900 44px ${DISPLAY}`, ink, tw);
    spaced(true);
    write(tierOf(rank).name.toUpperCase(), tx, y + 108, `800 20px ${TEXT}`, tierOf(rank).accent, tw);
    spaced(false);
    write(a.name, tx, y + 160, `900 32px ${DISPLAY}`, ink, tw);
    write(`${plural(a.plays, "play", "plays")}`, tx, y + 200, `700 24px ${TEXT}`, "rgba(251,250,247,.75)", tw);
  });

  write("OCTO REWIND", P, H - 90, `900 34px ${DISPLAY}`, "rgba(251,250,247,.55)", W - 2 * P);

  return new Promise((resolve, reject) => {
    try { canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("no image"))), "image/png"); }
    catch (error) { reject(error); } // a photo drawn without leave: drawn again without them
  });
}

/** A Deezer cover, through this server, so it can be drawn into the picture. (Loaded from Deezer
 * with leave to draw it, the browser would tell Deezer this page's address.) */
function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `/api/cover?u=${encodeURIComponent(src)}`;
  });
}

/** Whether this is a phone or tablet that shares pictures through its own share menu (Android's
 * or iOS's); a computer saves the picture instead. */
function sharesPictures() {
  if (!window.matchMedia("(hover: none) and (pointer: coarse)").matches || !navigator.canShare) return false;
  try { return navigator.canShare({ files: [new File([""], "rewind.png", { type: "image/png" })] }); } catch { return false; }
}

// The pictures to share (the summary, the cards), each made once per story as its slide shows,
// so a tap on Share opens the share menu at once: an iPhone opens it only straight after the
// tap, not after a wait.
const PICTURES = {
  summary: { make: (story, withArt) => summaryImage(story, withArt), name: (story) => `octo-rewind-${story.year}.png`, title: (story) => `My ${story.year} in music` },
  cards: { make: (story, withArt) => cardsImage(story, withArt), name: (story) => `octo-rewind-${story.year}-artists.png`, title: (story) => `My top artists of ${story.year}` },
};
const pictures = new WeakMap();
function pictureFile(story, kind = "summary") {
  if (!pictures.has(story)) pictures.set(story, new Map());
  const made = pictures.get(story);
  if (!made.has(kind)) {
    const { make, name } = PICTURES[kind];
    const file = make(story, true)
      .catch(() => make(story, false))
      .then((blob) => { file.file = new File([blob], name(story), { type: "image/png" }); return file.file; });
    file.catch(() => made.delete(kind)); // tried again on the next tap
    made.set(kind, file);
  }
  return made.get(kind);
}

/** Hands a picture over: the phone's share menu (so it can go straight to a story, a chat or the
 * photos), or on a computer, a download. */
async function saveImage(story, button, kind = "summary") {
  const before = button.dataset.label || button.textContent;
  button.textContent = before;
  const share = sharesPictures();
  const made = pictureFile(story, kind);
  const waited = !made.file;
  button.disabled = true;
  if (waited) button.textContent = "Making it…";
  try {
    const file = await made;
    if (share) {
      try {
        await navigator.share({ files: [file], title: PICTURES[kind].title(story) });
      } catch (error) {
        // Too long after the tap for the phone to open its menu: the picture is ready now.
        if (error && error.name === "NotAllowedError") button.textContent = "Tap again to share";
        else if (!error || error.name !== "AbortError") throw error; // AbortError: closed the menu
      }
      return;
    }
    const blob = file;
    const name = file.name;
    const url = URL.createObjectURL(blob);
    const link = el("a", { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (error) {
    console.error(error);
    button.textContent = share ? "Couldn't share it" : "Couldn't make it";
    setTimeout(() => { button.textContent = before; }, 2500);
    return;
  } finally {
    button.disabled = false;
    if (button.textContent === "Making it…") button.textContent = before;
  }
}

function emptySlides(story) {
  return [{
    theme: "empty",
    duration: Infinity,
    render: () => [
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

// A moment of silence, played once on the first tap so the phone lets every player start songs
// later by themselves (an iPhone allows sound only from a tap, or on a player a tap started).
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";

// The longest a slide waits to land before its song starts anyway (a swipe that lands starts it
// at once): a fast swipe through several slides changes the music once, where it stops.
const SETTLE_MS = 350;

const audio = {
  // Four players: the song heard, the next and previous slides' songs downloading ahead, and
  // one fading out. All four are unlocked by the first tap.
  players: [$("audio"), $("audio2"), new Audio(), new Audio()],
  current: null,  // the player meant to be heard
  track: null,    // the song meant to be heard (null: silence)
  muted: false,
  blocked: false, // the browser refused to start it: the next tap does
  cut: false,     // the song heard was stopped for a slide change; the new one starts soon
  primed: false,
  switches: 0,    // counts song changes, so a late step of an older change is ignored
  pending: 0,
  fades: new Map(),
  onStart: null,  // told when the song meant to be heard has begun (or cannot)

  fade(node, to, ms, then) {
    clearInterval(this.fades.get(node));
    const from = node.volume;
    const start = performance.now();
    const id = setInterval(() => {
      const t = ms > 0 ? Math.min(1, (performance.now() - start) / ms) : 1;
      node.volume = from + (to - from) * t;
      if (t >= 1) { clearInterval(id); this.fades.delete(node); if (then) then(); }
    }, 30);
    this.fades.set(node, id);
  },

  stopFade(node) {
    clearInterval(this.fades.get(node));
    this.fades.delete(node);
  },

  /** Fades a player out and stops it, unless by then it is the one meant to be heard again. */
  silence(node, ms) {
    this.fade(node, 0, ms, () => { if (node !== this.current) node.pause(); });
  },

  /** A player holding this song, downloading it into a free one if none does. A free player is
   * one not heard and not holding a song in `keep`; a playing one is taken only as a last resort. */
  playerFor(track, keep) {
    const holding = this.players.find((node) => node.dataset.preview === track.preview);
    if (holding) return holding;
    const others = this.players.filter((node) => node !== this.current);
    const free = others.find((node) => node.paused && !keep.has(node.dataset.preview))
      || others.find((node) => !keep.has(node.dataset.preview))
      || others[0];
    this.stopFade(free);
    free.pause();
    free.loop = true;
    free.preload = "auto";
    free.src = track.preview;
    free.dataset.preview = track.preview;
    free.load();
    return free;
  },

  /** Starts downloading these songs (the slides around the one on screen), so each starts at
   * once when its slide comes. */
  prepare(tracks) {
    if (!this.primed || this.muted) return;
    const wanted = tracks.filter(Boolean);
    const keep = new Set(wanted.map((t) => t.preview));
    if (this.track) keep.add(this.track.preview);
    if (this.wanted) keep.add(this.wanted.preview);
    for (const track of wanted) this.playerFor(track, keep);
  },

  /** The slide on screen wants this song (null for silence). It starts when the slide has
   * landed (see settled), or after SETTLE_MS at the latest; the same song carries on. */
  play(track) {
    clearTimeout(this.pending);
    this.wanted = track;
    if (track === this.track && !this.blocked && !this.cut) { this.wanted = undefined; this.onStart?.(); return; }
    // A different song is coming: the one playing stops now, as the slide changes, not when
    // the new one starts (a very short fade, so it doesn't click).
    if (this.current && !this.cut && track !== this.track) {
      const node = this.current;
      this.cut = true;
      this.fade(node, 0, 60, () => { if (this.cut && node === this.current) node.pause(); });
    }
    this.pending = setTimeout(() => this.settled(), SETTLE_MS);
  },

  /** The swipe has landed: the song waiting for it starts now. */
  settled() {
    if (this.wanted === undefined) return;
    const track = this.wanted;
    this.wanted = undefined;
    this.switchTo(track);
  },

  /** Changes the song now. The label always says what is meant to be heard. */
  switchTo(track) {
    clearTimeout(this.pending);
    this.wanted = undefined;
    this.cut = false;
    const change = ++this.switches;
    this.track = track;
    showNowPlaying(track);
    const before = this.current;
    const next = track && !this.muted ? this.playerFor(track, new Set([track.preview])) : null;
    this.current = next;
    if (before && before !== next) this.silence(before, 400);
    if (!next) { this.onStart?.(); return; }
    this.stopFade(next);
    next.pause();
    try { next.currentTime = 0; } catch { /* not loaded yet: it starts at 0 anyway */ }
    next.volume = 0;
    next.play()
      .then(() => {
        if (change !== this.switches) {   // a newer change came first: it decides
          if (next !== this.current) next.pause();
          return;
        }
        this.blocked = false;
        if (player.paused) { next.pause(); return; }
        this.fade(next, 0.85, 250);
        this.onStart?.();
      })
      .catch(() => {
        if (change !== this.switches) return;
        this.blocked = true;
        this.onStart?.(); // nothing to wait for: the slide goes on without it
      });
  },

  /** On a tap or key: unlocks every player once, so they can start songs by themselves later,
   * and starts a song the browser refused before. */
  unlock() {
    if (!this.primed) {
      this.primed = true;
      for (const node of this.players) {
        if (node.dataset.preview) continue;
        node.src = SILENCE;
        // Paused only while it still holds the silence: a song may have been put on it since.
        node.play().then(() => { if (!node.dataset.preview) node.pause(); }).catch(() => {});
      }
    }
    if (this.blocked && this.track && !player.paused) this.switchTo(this.track);
  },

  toggle() {
    this.muted = !this.muted;
    $("mute").classList.toggle("off", this.muted);
    if (this.muted) {
      clearTimeout(this.pending);
      this.players.forEach((node) => this.fade(node, 0, 250, () => node.pause()));
    } else if (this.track) {
      this.switchTo(this.track);
    }
  },

  /** Pauses or carries on the song meant to be heard; nothing else. */
  pause(on) {
    const node = this.current;
    // (A song stopped for a slide change stays stopped: the new slide's song comes instead.)
    if (!node || !this.track || this.muted || this.cut) return;
    if (on) {
      clearTimeout(this.pending);
      node.pause();
    } else if (node.paused && !this.fades.has(node)) {
      node.volume = 0.85;
      node.play().catch(() => {});
    }
  },

  stop() {
    clearTimeout(this.pending);
    this.wanted = undefined;
    this.cut = false;
    this.switches++;
    this.track = null;
    this.current = null;
    showNowPlaying(null);
    this.players.forEach((node) => {
      this.stopFade(node);
      node.pause();
      node.removeAttribute("src");
      delete node.dataset.preview;
    });
  },
};

function showNowPlaying(track) {
  const chip = $("np");
  chip.hidden = !track;
  if (!track) return;
  $("np-text").textContent = `${track.title} · ${track.artist}`;
  const disc = $("np-disc");
  // Only a plain https address, quoted safely, ever goes into the style.
  if (track.cover && /^https:\/\/[^\s"'()\\]+$/.test(track.cover)) disc.style.backgroundImage = `url("${track.cover}")`;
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
  scrollFrame: 0,
  waitingForSong: false,
  waitedForSong: 0,

  load(slides) {
    this.slides = slides;
    this.index = -1;
    this.started = false;
    const feed = $("feed");
    this.sections = slides.map((slide, i) => {
      const [bg, ink] = slide.colors || THEMES[slide.theme] || THEMES.intro;
      // Behind every slide but the intro and the lists: the cover of the song it plays, blurred,
      // fading into grayish-black at the bottom. Only a plain https address, quoted safely, goes
      // into the style; a slide without a cover keeps its own colours.
      const cover = slide.track && slide.track.cover;
      slide.look = { bg, ink, art: null };
      if (!slide.intro && !slide.plain && cover && /^https:\/\/[^\s"'()\\]+$/.test(cover)) {
        slide.look.art = cover;
        return el("section", { class: "slide art-bg", "data-i": i, style: `--art:url("${cover}")` },
          ...slide.render().filter(Boolean));
      }
      return el("section", { class: "slide", "data-i": i, style: `background:${bg};color:${ink}` },
        glitter(ink), ...slide.render().filter(Boolean));
    });
    feed.replaceChildren(...this.sections);
    feed.scrollTop = 0;

    // The slide on screen is worked out from where the feed is scrolled to, once a frame.
    // (Asking which slides passed by gives several at once in a fast swipe, in no set order.)
    feed.onscroll = () => {
      if (!this.scrollFrame) this.scrollFrame = requestAnimationFrame(() => {
        this.scrollFrame = 0;
        this.followScroll();
      });
    };
    feed.onscrollend = () => this.followScroll();
    audio.onStart = () => { this.waitingForSong = false; };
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
    // The blurred covers are drawn only on this slide and the two either side, so a phone isn't
    // blurring all of them at once.
    this.sections.forEach((s, n) => s.classList.toggle("near", Math.abs(n - i) <= 2));
    void section.offsetWidth; // restart the entrance animations
    section.classList.add("active");
    countUp(section);
    paintBackdrop(this.slides[i]);
    const slide = this.slides[i];
    // One bar along the bottom, for the slide on screen. Not on the intro, where nothing is
    // timed yet.
    const progress = $("progress");
    progress.hidden = !!slide.intro || this.slides.length < 2;
    progress.firstChild.style.width = "0%";
    if (!slide.intro) this.started = true;
    if (slide.onShow) slide.onShow();
    const track = this.started && !slide.intro ? slide.track || null : null;
    // The slide's clock starts with its song, so the song is heard from the slide's start.
    this.waitingForSong = !!track && !audio.muted;
    this.waitedForSong = 0;
    audio.play(track);
    // This slide's song and those of the slides either side download now (this one's first, and
    // kept: it starts as the swipe lands), so each starts at once when it comes.
    audio.prepare([track, this.slides[i + 1] && this.slides[i + 1].track, this.slides[i - 1] && this.slides[i - 1].track]);
  },

  /** The slide most of the screen shows becomes the current one. */
  followScroll() {
    const feed = $("feed");
    const height = feed.clientHeight;
    if (!height) return;
    const at = feed.scrollTop / height;
    const i = Math.round(at);
    if (Math.abs(at - i) > 0.4) return; // halfway between two: wait
    if (i !== this.index) this.activate(i);
    if (Math.abs(at - i) < 0.02) {
      // Landed: its song starts now.
      audio.settled();
      // An auto-advance interrupted on its way keeps the slide it stayed on going.
      if (!Number.isFinite(this.elapsed)) this.elapsed = 0;
    }
  },

  /** Scrolls to slide i; it becomes the current one as it comes on screen. */
  go(i) {
    if (i < 0 || i >= this.slides.length) return;
    if (calm()) return this.fadeTo(i);
    const feed = $("feed");
    const far = Math.abs(i - this.index) > 1;
    feed.scrollTo({ top: i * feed.clientHeight, behavior: far ? "instant" : "smooth" });
  },

  /** Reduce motion: the slides don't scroll. The one on screen fades out and the next fades
   * in, in its place, so nothing slides across the screen. */
  fadeTo(i) {
    this.fadeTarget = i;
    if (this.fading) return; // already on its way: it lands on the newest slide asked for
    this.fading = true;
    const feed = $("feed");
    feed.classList.add("faded");
    setTimeout(() => {
      feed.scrollTop = this.fadeTarget * feed.clientHeight;
      this.followScroll();
      feed.classList.remove("faded");
      this.fading = false;
    }, FADE_MS);
  },

  start() {
    this.started = true;
    audio.unlock();
    audio.prepare([this.slides[1] && this.slides[1].track, this.slides[2] && this.slides[2].track]);
    goFullScreenOnPhones();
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
    const bar = $("progress").firstChild;
    if (slide && !slide.intro) {
      if (Number.isFinite(slide.duration)) {
        if (!this.paused && this.started) {
          // Waits for the slide's song to begin, 2.5 seconds at most.
          if (this.waitingForSong && this.waitedForSong < 2500) this.waitedForSong += dt;
          else this.elapsed += dt;
        }
        bar.style.width = `${Math.max(0, Math.min(100, (100 * this.elapsed) / slide.duration))}%`;
        if (this.elapsed >= slide.duration) {
          this.elapsed = -Infinity; // once: arriving at the next slide resets it
          this.go(this.index + 1);
        }
      } else {
        // A slide that waits for you: full on the last one, empty on a question not answered yet.
        bar.style.width = this.index === this.slides.length - 1 ? "100%" : "0%";
      }
    }
    this.raf = requestAnimationFrame((t) => this.tick(t));
  },
};

window.addEventListener("resize", () => { if (sizesOn()) showSizes(); });

/** The size readout is on with ?debug in the address, or after tapping the sign-in page's title
 * five times (the way to it in an iPhone's home-screen app, which has no address bar). */
function sizesOn() {
  try { return /[?&]debug\b/.test(location.search) || localStorage.getItem("rewind-sizes") === "1"; } catch { return false; }
}
(function sizesSwitch() {
  let taps = [];
  document.querySelector(".brand").addEventListener("click", () => {
    const now = performance.now();
    taps = taps.filter((t) => now - t < 2000).concat(now);
    if (taps.length < 5) return;
    taps = [];
    const on = !sizesOn();
    try { if (on) localStorage.setItem("rewind-sizes", "1"); else localStorage.removeItem("rewind-sizes"); } catch { /* not kept */ }
    const box = document.getElementById("sizes");
    if (on) showSizes(); else if (box) box.remove();
  });
  setInterval(() => { if (sizesOn() && document.getElementById("sizes")) showSizes(); }, 1000);
})();
if (sizesOn()) showSizes();

/** With ?debug in the address: the sizes the device reports, over the page, to fix layouts by. */
function showSizes() {
  let box = document.getElementById("sizes");
  if (!box) {
    box = el("pre", { id: "sizes", style: "position:fixed;z-index:99;left:8px;top:40%;margin:0;padding:8px 10px;font:12px/1.4 ui-monospace,monospace;background:rgba(0,0,0,.8);color:#7CFC00;border-radius:8px;pointer-events:none;white-space:pre" });
    document.body.append(box);
  }
  const probe = el("div", { style: "position:fixed;left:0;top:0;width:1px;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden" });
  document.body.append(probe);
  const cs = getComputedStyle(probe);
  const stage = $("stage").getBoundingClientRect();
  box.textContent = [
    `standalone   ${navigator.standalone === undefined ? "n/a" : navigator.standalone}`,
    `display      ${["fullscreen", "standalone", "minimal-ui", "browser"].find((m) => matchMedia(`(display-mode: ${m})`).matches)}`,
    `screen       ${screen.width} x ${screen.height}`,
    `inner        ${window.innerWidth} x ${window.innerHeight}`,
    `client       ${document.documentElement.clientWidth} x ${document.documentElement.clientHeight}`,
    `visualVP     ${window.visualViewport ? `${Math.round(window.visualViewport.width)} x ${Math.round(window.visualViewport.height)} @${Math.round(window.visualViewport.offsetTop)}` : "n/a"}`,
    `safe top/bot ${cs.paddingTop} / ${cs.paddingBottom}`,
    `stage        top ${Math.round(stage.top)} bottom ${Math.round(stage.bottom)} h ${Math.round(stage.height)}`,
    `dpr          ${window.devicePixelRatio}`,
  ].join("\n");
  probe.remove();
}

/** On a phone's browser, hides its bars for the show, as the start button is pressed (a tap is
 * the only time a page may). Android does; an iPhone only goes full screen from the home screen.
 * A computer, and the app already opened from the home screen, stay as they are. */
function goFullScreenOnPhones() {
  const phone = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  const asApp = window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches || navigator.standalone;
  if (!phone || asApp || document.fullscreenElement || document.webkitFullscreenElement) return;
  const root = document.documentElement;
  try {
    if (root.requestFullscreen) root.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
    else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
  } catch { /* not allowed here: the page stays as it is */ }
}

function countUp(root) {
  root.querySelectorAll("[data-count]").forEach((node) => {
    const target = Number(node.dataset.count) || 0;
    if (calm()) { node.textContent = fmt(target); return; } // the number, without counting up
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
useWideLayout();
PHONE_LAYOUT.addEventListener("change", useWideLayout);

(function controls() {
  const stage = $("stage");
  const feed = $("feed");
  let down = null;
  let swipe = null;
  const interactive = (e) => e.target.closest("button, select, a, input, label, .actions");

  // A tap (not a swipe) pauses or plays; on the first slide it starts the year.
  stage.addEventListener("pointerdown", (e) => {
    // Reduce motion: the slides don't scroll, so a swipe up or down is read here, anywhere on
    // the slide (on the pack and the cards too: sideways moves are theirs, up and down ours).
    swipe = calm() ? { x: e.clientX, y: e.clientY } : null;
    if (interactive(e)) return;
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  stage.addEventListener("pointerup", (e) => {
    audio.unlock();
    if (swipe) {
      const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      swipe = null;
      if (Math.abs(dy) > 50 && Math.abs(dy) > 1.5 * Math.abs(dx)) {
        down = null;
        return dy < 0 ? player.next() : player.prev();
      }
    }
    if (!down || interactive(e)) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 400;
    down = null;
    if (moved > 10 || !quick) return;
    const slide = player.slides[player.index];
    if (slide && slide.intro) player.start();
    else player.setPaused(!player.paused);
  });
  stage.addEventListener("pointercancel", () => { down = null; swipe = null; });

  // Reduce motion: one slide for each turn of the wheel or swipe on a trackpad, however long
  // it keeps going (a trackpad goes on sending for a moment after the fingers lift).
  let wheel = { last: 0, sum: 0, used: false };
  stage.addEventListener("wheel", (e) => {
    if (!calm()) return; // the slides scroll as usual
    e.preventDefault();
    const now = performance.now();
    if (now - wheel.last > 250) wheel = { last: now, sum: 0, used: false }; // a new turn
    wheel.last = now;
    if (wheel.used) return;
    wheel.sum += e.deltaY;
    if (Math.abs(wheel.sum) < 40) return;
    wheel.used = true;
    if (wheel.sum > 0) player.next(); else player.prev();
  }, { passive: false });

  // Without scroll snapping to keep it in place, the slide on screen is put back in place when
  // the window changes size (a phone turned on its side).
  window.addEventListener("resize", () => {
    if (calm() && player.index >= 0) feed.scrollTop = player.index * feed.clientHeight;
  });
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
  await fetch("/api/logout", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  }).catch(() => {});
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
