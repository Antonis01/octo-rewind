"use strict";

// ------------------------------------------------------------------ helpers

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
  empty:     ["#1b1b3a", "#fbfaf7"],
};

function buildSlides(story) {
  const songs = story.topSongs || [];
  const artists = story.topArtists || [];
  // undefined keeps the song already playing, so a song Deezer has no preview of never stops the music.
  const preview = (i) => (songs[i] && songs[i].preview) || undefined;
  const anyPreview = (...order) => order.map(preview).find(Boolean);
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
    audio: anyPreview(3, 2, 1, 0),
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
      audio: top.preview || preview(0),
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
      audio: top.preview,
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

  // 8. Top songs
  if (songs.length > 1) {
    slides.push({
      theme: "songs",
      duration: 9000,
      audio: preview(1),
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
    audio: anyPreview(2, 3, 0),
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
    audio: anyPreview(4, 3, 1),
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

  // 14. Summary
  slides.push({
    theme: "summary",
    duration: Infinity,
    audio: preview(0),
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
        rise(el("p", { style: "font-size:.85rem;opacity:.7" }, "Take a screenshot to share it."), 0.9),
        rise(el("div", { class: "actions" },
          el("button", { onclick: () => player.go(1) }, "↺ Watch again"),
          story.years && story.years.length > 1 ? yearPicker(story) : null,
          el("button", { class: "ghost", onclick: signOut }, "Sign out"),
        ), 1.0),
      ),
    ],
  });

  return slides;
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
  url: null,
  muted: false,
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

  play(url) {
    if (url === undefined) return; // keep what plays
    if (url === this.url) return;
    this.url = url;
    const old = this.players[this.current];
    this.fade(old, 0, 700, () => old.pause());
    if (!url || this.muted) return;
    this.current = 1 - this.current;
    const next = this.players[this.current];
    next.src = url;
    next.loop = true;
    next.volume = 0;
    next.play().then(() => this.fade(next, 0.85, 900)).catch(() => {});
  },

  toggle() {
    this.muted = !this.muted;
    $("mute").classList.toggle("off", this.muted);
    const url = this.url;
    this.url = null;
    if (this.muted) {
      this.players.forEach((p) => this.fade(p, 0, 300, () => p.pause()));
    } else {
      this.play(url);
    }
  },

  pause(on) {
    const node = this.players[this.current];
    if (!node.src || this.muted) return;
    if (on) node.pause(); else node.play().catch(() => {});
  },

  stop() {
    this.url = null;
    this.players.forEach((p) => { p.pause(); p.removeAttribute("src"); });
  },
};

// ------------------------------------------------------------------ the player

const player = {
  slides: [],
  index: 0,
  elapsed: 0,
  paused: false,
  last: 0,
  raf: 0,

  load(slides) {
    this.slides = slides;
    const bars = $("bars");
    bars.replaceChildren(...slides.map(() => el("i", {}, el("b"))));
    bars.hidden = slides.length < 2;
    this.go(0);
    cancelAnimationFrame(this.raf);
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.tick(t));
  },

  start() {
    $("hint").style.opacity = "1";
    setTimeout(() => ($("hint").style.opacity = "0"), 4000);
    this.go(1);
  },

  go(i) {
    if (i < 0 || i >= this.slides.length) return;
    this.index = i;
    this.elapsed = 0;
    this.setPaused(false);
    const slide = this.slides[i];
    const [bg, ink] = THEMES[slide.theme] || THEMES.intro;
    const stage = $("stage");
    stage.style.background = bg;
    stage.style.color = ink;
    const box = $("slide");
    box.replaceChildren(...slide.render().filter(Boolean));
    countUp(box);
    [...$("bars").children].forEach((bar, n) => {
      bar.firstChild.style.width = n < i ? "100%" : "0%";
    });
    if (slide.intro) audio.play(null); else audio.play(slide.audio);
  },

  next() {
    const slide = this.slides[this.index];
    if (slide.intro) return this.start();
    if (this.index < this.slides.length - 1) this.go(this.index + 1);
  },

  prev() {
    if (this.index > 1) this.go(this.index - 1);
    else if (this.index === 1) this.go(1);
  },

  setPaused(on) {
    this.paused = on;
    $("stage").classList.toggle("paused", on);
    audio.pause(on);
  },

  tick(now) {
    const dt = now - this.last;
    this.last = now;
    const slide = this.slides[this.index];
    if (slide && !this.paused && Number.isFinite(slide.duration)) {
      this.elapsed += dt;
      const bar = $("bars").children[this.index];
      if (bar) bar.firstChild.style.width = `${Math.min(100, (100 * this.elapsed) / slide.duration)}%`;
      if (this.elapsed >= slide.duration) this.next();
    } else if (slide && !Number.isFinite(slide.duration) && !slide.intro) {
      const bar = $("bars").children[this.index];
      if (bar) bar.firstChild.style.width = "100%";
    }
    this.raf = requestAnimationFrame((t) => this.tick(t));
  },
};

function countUp(root) {
  root.querySelectorAll("[data-count]").forEach((node) => {
    const target = Number(node.dataset.count) || 0;
    const delay = 350;
    const ms = 1500;
    const start = performance.now() + delay;
    const step = (now) => {
      if (player.paused) return requestAnimationFrame(step);
      const t = Math.max(0, Math.min(1, (now - start) / ms));
      const eased = 1 - Math.pow(1 - t, 3);
      node.textContent = fmt(Math.round(target * eased));
      if (t < 1 && node.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

// taps, holds and keys
(function controls() {
  const stage = $("stage");
  let holdTimer = 0;
  let held = false;
  let downX = 0;
  const interactive = (e) => e.target.closest("button, select, a, input, .actions");

  stage.addEventListener("pointerdown", (e) => {
    if (interactive(e)) return;
    downX = e.clientX;
    held = false;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => { held = true; player.setPaused(true); }, 230);
  });
  const release = (e) => {
    clearTimeout(holdTimer);
    if (interactive(e)) return;
    if (held) { held = false; player.setPaused(false); return; }
    if (e.type !== "pointerup") return;
    const box = stage.getBoundingClientRect();
    if (downX - box.left < box.width * 0.3) player.prev(); else player.next();
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("contextmenu", (e) => e.preventDefault());

  document.addEventListener("keydown", (e) => {
    if ($("player").hidden || e.target.matches("input, select")) return;
    if (e.key === "ArrowRight") player.next();
    else if (e.key === "ArrowLeft") player.prev();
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
