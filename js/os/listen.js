/* Listen along: plays what I'm listening to, in step with me, through the official YouTube player.
   The song is looked up on YouTube Music through public Piped instances (no key needed);
   if none answers, the app shows a link to YouTube Music instead. */
import { live, on, currentTrack } from "./live.js";

const PIPED = ["https://api.piped.private.coffee", "https://pipedapi.kavin.rocks", "https://pipedapi.adminforge.de", "https://pipedapi.leptons.xyz", "https://piped-api.lunar.icu"];
export const ytSearch = t => "https://music.youtube.com/search?q=" + encodeURIComponent(t.title + " " + t.artist);
const trackKey = t => t ? (t.title + "|" + t.artist).toLowerCase() : "";

const norm = s => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[(\[](feat|ft)[^)\]]*[)\]]/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
/* 0 = not this song. the title must appear as whole words; artists add confidence */
function score(item, t) {
  const want = norm(t.title), title = norm(item.title);
  if (!want) return 0;
  let sc = title === want ? 5 : (" " + title + " ").includes(" " + want + " ") ? 3 : 0;
  if (!sc) return 0;
  const hay = " " + norm(item.uploaderName) + " " + title + " ";
  let has = false, hit = false;
  (t.artist || "").split(/,|&|x|feat\.?|ft\.?/i).forEach(a => { a = norm(a.replace(/official/i, "")); if (a) { has = true; if (hay.includes(" " + a + " ")) { sc += 2; hit = true; } } });
  return has && !hit ? 0 : sc;             // same title by someone else is not the song
}
const found = {};
function findVideo(t) {
  const key = trackKey(t);
  if (t.ytId) return Promise.resolve(t.ytId);
  if (found[key]) return found[key];
  const q = encodeURIComponent((t.title + " " + t.artist).trim());
  const tryAt = (i, filter) => {
    if (i >= PIPED.length) return Promise.resolve(null);
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 5000);
    return fetch(`${PIPED[i]}/search?q=${q}&filter=${filter}`, { signal: ctl.signal }).then(r => { clearTimeout(tm); return r.ok ? r.json() : null; }).then(j => {
      let best = null, top = 0;
      ((j && j.items) || []).forEach(x => { if (!x.url || !x.url.startsWith("/watch?v=")) return; const s = score(x, t); if (s > top) { top = s; best = x; } });
      if (best) return best.url.split("v=")[1].split("&")[0];
      return filter === "music_songs" ? tryAt(i, "videos") : tryAt(i + 1, "music_songs");
    }, () => { clearTimeout(tm); return tryAt(i + 1, "music_songs"); });
  };
  return found[key] = tryAt(0, "music_songs").then(id => { if (!id) delete found[key]; return id; });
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

/* state: off | search | load | sync | paused | idle | blocked | miss */
export const player = { on: false, state: "off", vol: 70, muted: false, cover: false };
try { const s = JSON.parse(localStorage.getItem("ayka-vol")); if (s) { player.vol = s.v; player.muted = !!s.m; } } catch (e) {}
const subs = new Set();
export const onPlayer = fn => { subs.add(fn); fn(player); return () => subs.delete(fn); };
const tell = () => subs.forEach(fn => fn(player));
function to(state) { if (player.state !== state) { player.state = state; tell(); } }

let yt = null, slot = null, playing = "", loaded = "", mine = "", userPaused = false;

/* host: the element the video goes in (YouTube asks for the player to stay visible) */
export function startListen(host) { slot = host; player.on = true; userPaused = false; loadYT().catch(() => {}); tell(); sync(true); }
export function stopListen() {
  player.on = false; playing = loaded = mine = "";
  if (yt) { try { yt.destroy(); } catch (e) {} yt = null; }
  if (slot) slot.replaceChildren();
  player.state = "off"; player.cover = false; tell();
}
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
  findVideo(t).then(id => {
    if (!player.on || playing !== key) return;
    if (!id) return to("miss");
    loadYT().then(() => {
      if (!player.on || playing !== key) return;
      const cur = currentTrack(live.presence), at = wantPos(cur) || 0;
      loaded = key; frameKind(id); mine = wantPos(cur) === null ? "paused" : "playing"; to("load");
      if (yt) { userPaused = false; if (mine === "paused") yt.cueVideoById({ videoId: id, startSeconds: at }); else { yt.loadVideoById({ videoId: id, startSeconds: at }); checkBlocked(); } return; }
      /* own iframe so YouTube gets the page's origin + referrer (missing referrer = error 153) */
      const f = document.createElement("iframe");
      f.title = "YouTube player"; f.allow = "autoplay; encrypted-media; picture-in-picture"; f.referrerPolicy = "strict-origin-when-cross-origin";
      f.src = `https://www.youtube.com/embed/${id}?enablejsapi=1&autoplay=1&playsinline=1&rel=0&controls=0&disablekb=1&fs=0&iv_load_policy=3&modestbranding=1&start=${Math.floor(at)}&origin=${encodeURIComponent(location.origin)}&widget_referrer=${encodeURIComponent(location.origin + "/")}`;
      slot.replaceChildren(f);
      yt = new YT.Player(f, { events: {
        onReady: e => { applyVol(); const w = wantPos(currentTrack(live.presence)); if (w === null) { e.target.pauseVideo(); to("paused"); } else { e.target.seekTo(w, true); e.target.playVideo(); checkBlocked(); } },
        onStateChange: e => { if (e.data === 1) { userPaused = false; if (mine === "playing") to("sync"); } else if (e.data === 2) userPaused = mine === "playing"; },
        onError: () => to("miss")
      } });
    }, () => { if (player.on && playing === key) to("miss"); });
  });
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
