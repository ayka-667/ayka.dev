/* Listen along: plays what I'm listening to, in step with me, through the official YouTube player.
   The video is found by /api/song (YouTube's own search, on the server). If it isn't there, or the search is down,
   the app says so and the link to YouTube Music stays. */
import { live, on, currentTrack } from "./live.js";

export const ytSearch = t => "https://music.youtube.com/search?q=" + encodeURIComponent(t.title + " " + t.artist);
const trackKey = t => t ? (t.title + "|" + t.artist).toLowerCase() : "";

/* a local copy of the site has no /api: it asks the real one */
const API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? "https://www.ayka.dev" : "";
const found = {};
/* -> the id of the video, or null when YouTube doesn't have the song. Fails when the search itself does */
function findVideo(t) {
  if (t.ytId) return Promise.resolve(t.ytId);
  const key = trackKey(t);
  return found[key] = found[key] || fetch(`${API}/api/song?` + new URLSearchParams({ title: t.title, artist: t.artist })).then(r => { if (!r.ok) throw new Error("search " + r.status); return r.json(); }).then(j => j.id || null).catch(e => { delete found[key]; throw e; });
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

let yt = null, slot = null, playing = "", loaded = "", mine = "", userPaused = false;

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
  findVideo(t).then(id => {
    if (!player.on || playing !== key) return;
    if (!id) return giveUp("miss");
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
        onError: () => giveUp("miss")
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
