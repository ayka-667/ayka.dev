/* Listen along: plays what I'm listening to, in step with me, through the official YouTube player.
   The video is looked up on a public Invidious server (no key needed). If they are all down, /api/song asks YouTube
   itself, when a key is set for it. If nothing answers, the app says so and the link to YouTube Music stays. */
import { live, on, currentTrack } from "./live.js";

export const ytSearch = t => "https://music.youtube.com/search?q=" + encodeURIComponent(t.title + " " + t.artist);
const trackKey = t => t ? (t.title + "|" + t.artist).toLowerCase() : "";

const norm = s => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[([](feat|ft)[^)\]]*[)\]]/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const OTHER = /\b(cover|karaoke|remix|sped up|slowed|nightcore|reaction|live|instrumental|8d)\b/i;
/* 0: not this song. The title must appear as whole words, and one of the artists somewhere */
function score(v, t) {
  const want = norm(t.title), name = norm(v.title), who = norm(v.author), hay = ` ${who} ${name} `, tight = hay.replace(/ /g, "");
  if (!want || !` ${name} `.includes(` ${want} `)) return 0;
  const names = (t.artist || "").split(/,|&|;|\bx\b|\bfeat\.?|\bft\.?/i).map(norm).filter(Boolean), hits = names.filter(a => hay.includes(` ${a} `) || tight.includes(a.replace(/ /g, ""))).length;
  if (names.length && !hits) return 0;
  let s = 3 + hits * 2 + (name === want ? 2 : 0) + (names.some(a => who.startsWith(a)) ? 2 : 0) - (OTHER.test(v.title) && !OTHER.test(t.title) ? 6 : 0);
  /* the right length is what keeps us in step */
  const len = t.start && t.end ? (t.end - t.start) / 1000 : 0;
  if (len && v.lengthSeconds) { const d = Math.abs(v.lengthSeconds - len); s += d <= 3 ? 5 : d <= 10 ? 2 : d > 60 ? -4 : 0; }
  return s;
}
const ask = (url, ms) => { const c = new AbortController(), k = setTimeout(() => c.abort(), ms); return fetch(url, { signal: c.signal }).then(r => { if (!r.ok) throw new Error(url.split("?")[0] + " " + r.status); return r.json(); }).finally(() => clearTimeout(k)); };

/* the public servers that let other sites search: the one that works today, then whatever the official list says */
let servers = ["https://yt.chocolatemoo53.com"], listed = false;
async function search(t) {
  const q = "/api/v1/search?" + new URLSearchParams({ type: "video", q: (t.title.replace(/[([](feat|ft)[^)\]]*[)\]]/gi, "") + " " + t.artist).trim() });
  for (let i = 0; ; i++) {
    if (i >= servers.length && !listed) {
      listed = true;
      const l = await ask("https://api.invidious.io/instances.json?sort_by=health", 5000).catch(() => []);
      l.forEach(x => { const o = x[1] || {}, u = (o.uri || "").replace(/\/$/, ""); if (o.type === "https" && o.api && o.cors && !servers.includes(u) && servers.length < 5) servers.push(u); });
    }
    if (i >= servers.length) break;
    try {
      const l = await ask(servers[i] + q, 7000); if (!Array.isArray(l) || !l.length) continue;
      if (i) servers.unshift(...servers.splice(i, 1));                    // this one answers: first next time
      return l.map(v => [score(v, t), v.videoId]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]);
    } catch (e) {}
  }
  /* a local copy of the site has no /api: it asks the real one */
  const api = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "https://www.ayka.dev" : "";
  return ask(`${api}/api/song?` + new URLSearchParams({ title: t.title, artist: t.artist }), 12000).then(j => j.id ? [j.id] : []);
}
const found = {};
/* -> the best videos first, none when YouTube doesn't have the song. Fails when the search itself does */
function findVideo(t) {
  if (t.ytId) return Promise.resolve([t.ytId]);
  const key = trackKey(t);
  return found[key] = found[key] || search(t).catch(e => { delete found[key]; throw e; });
}

let ytReady = null;
function loadYT() {
  return ytReady = ytReady || new Promise((res, rej) => {
    if (window.YT && window.YT.Player) return res();
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(); };
    const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; s.onerror = () => { ytReady = null; rej(new Error("YouTube unavailable")); }; document.head.appendChild(s);
  });
}
/* my position in the song, or null when I'm paused (Discord drops the timestamps on pause) */
function wantPos(t) {
  if (!t || !t.start || (t.end && Date.now() > t.end + 3000)) return null;
  return Math.max(0, (Date.now() - t.start) / 1000);
}

/* state: off | search | load | sync | paused | idle | blocked | miss (not on YouTube) | down (search unavailable) */
export const player = { on: false, state: "off", vol: 70, muted: false, cover: false };
try { const s = JSON.parse(localStorage.getItem("ayka-vol")); if (s) { player.vol = s.v; player.muted = !!s.m; } } catch (e) {}
const subs = new Set();
export const onPlayer = fn => { subs.add(fn); fn(player); return () => subs.delete(fn); };
const tell = () => subs.forEach(fn => fn(player));
function to(state) { if (player.state !== state) { player.state = state; tell(); } }

let yt = null, slot = null, playing = "", loaded = "", mine = "", userPaused = false, spare = [];

/* host: the element the video goes in (YouTube asks for the player to stay visible) */
export function startListen(host) { slot = host; player.on = true; userPaused = false; loadYT().catch(() => {}); tell(); sync(true); }
export function stopListen() {
  player.on = false; playing = loaded = mine = "";
  if (yt) { try { yt.destroy(); } catch (e) {} yt = null; }
  if (slot) slot.replaceChildren();
  player.state = "off"; player.cover = false; tell();
}
/* nothing to play: the previous song must not go on under the new title */
function giveUp(state) { loaded = mine = ""; if (yt && yt.pauseVideo) yt.pauseVideo(); to(state); }
function applyVol() {
  try { localStorage.setItem("ayka-vol", JSON.stringify({ v: player.vol, m: player.muted })); } catch (e) {}
  if (yt && yt.setVolume) { yt.setVolume(player.vol); player.muted || !player.vol ? yt.mute() : yt.unMute(); }
  tell();
}
export function setVol(v) { player.vol = Math.max(0, Math.min(100, Math.round(v))); player.muted = player.vol === 0; applyVol(); }
export function toggleMute() { player.muted = !player.muted; if (!player.muted && !player.vol) player.vol = 50; applyVol(); }
/* autoplay with sound can be blocked: the app then shows one start button */
export function resume() {
  if (!yt || !yt.playVideo || mine !== "playing" || yt.getPlayerState() === 1) return;
  const w = wantPos(currentTrack(live.presence)); if (w !== null) yt.seekTo(w, true); yt.playVideo();
}
function checkBlocked() { setTimeout(() => { if (player.on && yt && yt.getPlayerState && mine === "playing" && yt.getPlayerState() !== 1) to("blocked"); }, 2500); }

/* album-art videos ("- Topic") are a square cover inside 16:9: the app crops the side bars away */
const kinds = {};
function frameKind(id) {
  kinds[id] = kinds[id] || fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id)).then(r => r.ok ? r.json() : {}).then(j => / - Topic$/.test(j.author_name || ""), () => false);
  kinds[id].then(c => { if (player.on) { player.cover = c; tell(); } });
}

function sync(force) {
  if (!player.on) return;
  const t = currentTrack(live.presence);
  if (!t) { if (mine !== "stopped") { mine = "stopped"; to("idle"); if (yt && yt.pauseVideo) yt.pauseVideo(); } return; }
  const key = trackKey(t);
  if (key === loaded && yt && yt.seekTo) {
    const pos = wantPos(t);
    if (pos === null) { if (mine !== "paused") { mine = "paused"; yt.pauseVideo(); to("paused"); } }
    else if (mine !== "playing") { mine = "playing"; userPaused = false; yt.seekTo(pos, true); yt.playVideo(); to("sync"); checkBlocked(); }
    return;
  }
  if (key === playing && !force) return;
  playing = key; to("search");
  findVideo(t).then(ids => {
    if (!player.on || playing !== key) return;
    const id = ids[0]; if (!id) return giveUp("miss");
    loadYT().then(() => {
      if (!player.on || playing !== key) return;
      const cur = currentTrack(live.presence), at = wantPos(cur) || 0;
      loaded = key; spare = ids.slice(1); frameKind(id); mine = wantPos(cur) === null ? "paused" : "playing"; to("load");
      if (yt) { userPaused = false; if (mine === "paused") yt.cueVideoById({ videoId: id, startSeconds: at }); else { yt.loadVideoById({ videoId: id, startSeconds: at }); checkBlocked(); } return; }
      /* own iframe so YouTube gets the page's origin + referrer (missing referrer = error 153) */
      const f = document.createElement("iframe");
      f.title = "YouTube player"; f.allow = "autoplay; encrypted-media; picture-in-picture"; f.referrerPolicy = "strict-origin-when-cross-origin";
      f.src = `https://www.youtube.com/embed/${id}?enablejsapi=1&autoplay=1&playsinline=1&rel=0&controls=0&disablekb=1&fs=0&iv_load_policy=3&modestbranding=1&start=${Math.floor(at)}&origin=${encodeURIComponent(location.origin)}&widget_referrer=${encodeURIComponent(location.origin + "/")}`;
      slot.replaceChildren(f);
      yt = new YT.Player(f, { events: {
        onReady: e => { applyVol(); const w = wantPos(currentTrack(live.presence)); if (w === null) { e.target.pauseVideo(); to("paused"); } else { e.target.seekTo(w, true); e.target.playVideo(); checkBlocked(); } },
        onStateChange: e => { if (e.data === 1) { userPaused = false; if (mine === "playing") to("sync"); } else if (e.data === 2) userPaused = mine === "playing"; },
        /* some videos can't be played on other sites: the next best one, if there is one */
        onError: () => { const next = spare.shift(); if (!next) return giveUp("miss"); frameKind(next); yt.loadVideoById({ videoId: next, startSeconds: wantPos(currentTrack(live.presence)) || 0 }); }
      } });
    }).catch(() => { if (player.on && playing === key) giveUp("down"); });
  }, () => { if (player.on && playing === key) { giveUp("down"); setTimeout(() => { if (player.on && player.state === "down" && playing === key) { playing = ""; sync(); } }, 60000); } });
}
on("presence", () => sync(false));
/* the end of a pause or of a song shows up as time passing, not as an event */
setInterval(() => sync(false), 1000);
/* keep in step: seek again if we drift more than 4 s (unless the visitor paused on purpose) */
setInterval(() => {
  if (!player.on || !yt || !yt.getPlayerState || userPaused) return;
  const t = currentTrack(live.presence);
  if (!t || trackKey(t) !== loaded || mine !== "playing" || yt.getPlayerState() !== 1) return;
  const want = wantPos(t);
  if (want !== null && Math.abs(want - yt.getCurrentTime()) > 4) yt.seekTo(want, true);
}, 4000);
