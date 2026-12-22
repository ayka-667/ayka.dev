/* Everything that comes from outside: Discord presence (Lanyard), GitHub, weather, and my own API
   (Cloudflare Worker: visitors, music history, guestbook). One store, shared by the apps and the 3D monitors:
   on("presence", fn) runs fn now if the value is known, then again at every change. */
export const DISCORD_ID = "1198196468272603196";
export const PROFILE_URL = "https://discord.com/users/" + DISCORD_ID;
export const EMAIL = "contact@ayka.dev";
const GH = "ayka-667";

export const live = { presence: null, weather: null, push: null, visitors: null, calendar: null, history: null, book: null, guild: null, members: null };
const subs = {};
export function on(key, fn) {
  (subs[key] = subs[key] || new Set()).add(fn);
  if (live[key] !== null) fn(live[key]);
  return () => subs[key].delete(fn);
}
function set(key, v) { live[key] = v; (subs[key] || []).forEach(fn => { try { fn(v); } catch (e) { console.error(e); } }); }

// ------------------------------------------------------------------ text helpers
export const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const mmss = ms => { const s = Math.max(0, ms / 1000 | 0); return (s / 60 | 0) + ":" + ("0" + s % 60).slice(-2); };
export function ago(t) {
  const s = (Date.now() - new Date(t).getTime()) / 1000;
  return s < 3600 ? Math.max(1, s / 60 | 0) + " min ago" : s < 86400 ? (s / 3600 | 0) + " h ago" : (s / 86400 | 0) + (s < 172800 ? " day ago" : " days ago");
}
export const dur = ms => { const m = Math.max(0, ms / 60000 | 0), h = m / 60 | 0; return h ? h + " h " + ("0" + m % 60).slice(-2) : m + " min"; };

/* one request per visit for the APIs that rarely change */
function cached(key, url, maxAge) {
  try { const c = JSON.parse(sessionStorage.getItem(key)); if (c && Date.now() - c.t < maxAge) return Promise.resolve(c.d); } catch (e) {}
  return fetch(url).then(r => r.ok ? r.json() : null).then(d => {
    if (d) try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d })); } catch (e) {}
    return d;
  });
}

// ------------------------------------------------------------------ Discord
export const STATUS = { online: "Online", idle: "Idle", dnd: "Do not disturb", offline: "Offline" };
export const VERB = { 0: "Playing", 1: "Streaming", 2: "Listening to", 3: "Watching", 5: "Competing in" };
export const avatarUrl = (u, size) => u && u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.${size === "gif" ? "gif" : "png?size=" + (size || 128)}` : "https://cdn.discordapp.com/embed/avatars/0.png";
const hex = n => "#" + ("00000" + n.toString(16)).slice(-6);
export function nameStyle(u) {
  const c = (u && u.display_name_styles && u.display_name_styles.colors) || [];
  return c.length > 1 ? `background:linear-gradient(90deg,${c.map(hex).join(",")});-webkit-background-clip:text;background-clip:text;color:transparent` : c.length ? "color:" + hex(c[0]) : "";
}
export function actImage(a) {
  const l = a.assets && a.assets.large_image;
  if (!l) return null;
  if (l.startsWith("mp:external/")) return "https://media.discordapp.net/external/" + l.slice(12);
  if (l.startsWith("spotify:")) return "https://i.scdn.co/image/" + l.slice(8);
  return a.application_id ? `https://cdn.discordapp.com/app-assets/${a.application_id}/${l}.png` : null;
}
/* Liner puts the artist in the activity name; the app shows up in its "Listen on X" button */
export function musicApp(a) {
  const b = (a.buttons || []).map(x => typeof x === "string" ? x : x.label || "").find(x => /^listen on /i.test(x));
  if (b) return b.replace(/^listen on /i, "");
  return a.name && a.name !== a.state && a.name !== a.details ? a.name : "";
}
/* YouTube-based players put the video thumbnail in the artwork: i.ytimg.com/vi/<id>/... */
function ytIdFrom(a) {
  const as = a.assets || {};
  for (const u of [as.large_image, as.small_image]) {
    const m = u && decodeURIComponent(u).match(/ytimg\.com\/vi(?:_webp)?\/([\w-]{11})\//);
    if (m) return m[1];
  }
  return null;
}
/* Liner writes "Squeezie (Paused)" as the artist when I pause */
const PAUSED = /\s*\((paused|en pause)\)$/i;
/* the song I'm playing right now (Spotify or any music app), or null */
export function currentTrack(p) {
  if (!p) return null;
  if (p.listening_to_spotify && p.spotify) {
    const s = p.spotify, t = s.timestamps || {};
    return { title: s.song, artist: (s.artist || "").split(";")[0], by: s.artist || "", album: s.album || "", art: s.album_art_url, start: t.start, end: t.end, app: "Spotify", link: s.track_id ? "https://open.spotify.com/track/" + s.track_id : "" };
  }
  const a = (p.activities || []).find(x => x.type === 2 && x.details);
  if (!a) return null;
  const by = (a.state || "").replace(PAUSED, ""), t = by !== (a.state || "") ? {} : a.timestamps || {};      // paused: no position
  return { title: a.details, artist: by, by, album: (a.assets && a.assets.large_text) || "", art: actImage(a), start: t.start, end: t.end, app: musicApp(a), ytId: ytIdFrom(a), link: "" };
}
export const currentGame = p => ((p && p.activities) || []).find(a => a.type !== 2 && a.type !== 4) || null;
export const customStatus = p => ((p && p.activities) || []).find(a => a.type === 4 && (a.state || a.emoji)) || null;
/* one short sentence: what I'm up to */
export function doing(p) {
  if (!p) return "";
  const t = currentTrack(p), g = currentGame(p), c = customStatus(p);
  if (t) return "Listening to " + t.title + (t.by ? " by " + t.by : "");
  if (g) return (VERB[g.type] || "Playing") + " " + g.name;
  if (c && c.state) return (c.emoji && !c.emoji.id ? c.emoji.name + " " : "") + c.state;
  return STATUS[p.discord_status] || "";
}

function lanyard() {
  let ws, hb = 0, retry = 2000;
  const open = () => {
    if (!("WebSocket" in window)) return;
    try { ws = new WebSocket("wss://api.lanyard.rest/socket"); } catch (e) { return; }
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.op === 1) {
        clearInterval(hb);
        hb = setInterval(() => { if (ws.readyState === 1) ws.send('{"op":3}'); }, m.d.heartbeat_interval);
        ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: DISCORD_ID } }));
      } else if (m.op === 0 && m.d && m.d.discord_status && (m.t === "INIT_STATE" || m.t === "PRESENCE_UPDATE")) { retry = 2000; set("presence", m.d); }
    };
    ws.onclose = () => { clearInterval(hb); setTimeout(open, retry); retry = Math.min(retry * 2, 60000); };
  };
  /* REST first: nothing to subscribe to while the account isn't monitored by Lanyard */
  fetch("https://api.lanyard.rest/v1/users/" + DISCORD_ID).then(r => r.json()).then(j => { if (j && j.success) { set("presence", j.data); open(); } }).catch(() => {});
}

// ------------------------------------------------------------------ weather and time in Paris
const WX = [[[0], "Clear"], [[1, 2], "Partly cloudy"], [[3], "Cloudy"], [[45, 48], "Fog"], [[51, 53, 55, 56, 57], "Drizzle"], [[61, 63, 65, 66, 67, 80, 81, 82], "Rain"], [[71, 73, 75, 77, 85, 86], "Snow"], [[95, 96, 99], "Thunderstorm"]];
function weather() {
  cached("ayka-wx2", "https://api.open-meteo.com/v1/forecast?latitude=48.8566&longitude=2.3522&current=temperature_2m,weather_code,is_day&timezone=Europe%2FParis", 20 * 60000)
    .then(j => { const c = j && j.current; if (!c) return; const w = WX.find(x => x[0].includes(c.weather_code)); set("weather", { temp: Math.round(c.temperature_2m), text: w ? w[1] : "", code: c.weather_code, day: !!c.is_day }); }).catch(() => {});
}
export const TZ = "Europe/Paris";
const fmt = o => new Intl.DateTimeFormat("en-GB", Object.assign({ timeZone: TZ }, o));
export const parisTime = d => fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d || new Date());
export const parisDate = (d, long) => fmt(long ? { weekday: "long", day: "numeric", month: "long" } : { weekday: "short", day: "numeric", month: "short" }).format(d || new Date()).replace(",", "");
/* difference between my clock and the visitor's, in words */
export function versusYou() {
  const d = new Date(), p = {};
  new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(d).forEach(x => { p[x.type] = x.value; });
  const min = Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - Math.floor(d / 1000) * 1000) / 60000) + d.getTimezoneOffset();
  if (!min) return "Same time as you";
  const a = Math.abs(min), h = Math.floor(a / 60), m = a % 60;
  return (h ? h + " h" : "") + (m ? " " + m + " min" : "") + (min > 0 ? " ahead of you" : " behind you");
}
export const asleep = () => { const h = parseInt(parisTime(), 10); return h >= 1 && h < 8; };

// ------------------------------------------------------------------ GitHub
const repos = () => cached("ayka-gh-repos", `https://api.github.com/users/${GH}/repos?per_page=100`, 30 * 60000).then(l => Array.isArray(l) ? l : [], () => []);
/* the public events feed lags by hours, so also look at my own repos (always fresh) and keep whichever is newest */
function lastPush() {
  const events = cached("ayka-gh-events", `https://api.github.com/users/${GH}/events/public?per_page=30`, 15 * 60000)
    .then(l => (Array.isArray(l) ? l : []).filter(e => e.type === "PushEvent").map(e => ({ repo: e.repo.name, at: e.created_at })), () => []);
  Promise.all([events, repos().then(l => l.filter(r => r.pushed_at).map(r => ({ repo: r.full_name, at: r.pushed_at })))]).then(all => {
    const e = all[0].concat(all[1]).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
    if (e) set("push", { repo: e.repo, name: e.repo.split("/").pop(), at: e.at, url: "https://github.com/" + e.repo });
  });
}
/* stars, languages, last update for a project. names: my repos, or "owner/repo" for the ones that live elsewhere */
export function repoStats(names) {
  return Promise.all(names.map(n => n.includes("/")
    ? cached("ayka-gh-repo:" + n.toLowerCase(), "https://api.github.com/repos/" + n, 30 * 60000).then(r => r && r.full_name ? r : null, () => null)
    : repos().then(l => l.find(r => r.name.toLowerCase() === n.toLowerCase()) || null))).then(rs => {
    rs = rs.filter(Boolean);
    if (!rs.length) return null;
    const last = rs.slice().sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at))[0];
    return { stars: rs.reduce((s, r) => s + (r.stargazers_count || 0), 0), langs: [...new Set(rs.map(r => r.language).filter(Boolean))], updated: last.pushed_at, url: last.html_url, count: rs.length };
  });
}

// ------------------------------------------------------------------ the SteamTools Discord server
/* set in index.html, on <section id="discord">: data-server, data-invite, and data-chat for the live chat (WidgetBot) */
const srv = document.getElementById("discord").dataset;
export const SERVER = { id: srv.server, invite: srv.invite, chat: srv.chat || "", live: srv.chat ? `https://e.widgetbot.io/channels/${srv.server}/${srv.chat}` : "" };
function guild() {
  fetch(`https://discord.com/api/v10/invites/${srv.invite.split("/").pop()}?with_counts=true`).then(r => r.ok ? r.json() : null).then(j => {
    const g = j && j.guild; if (!g) return;
    const img = (kind, h, size) => h ? `https://cdn.discordapp.com/${kind}/${g.id}/${h}.png?size=${size}` : "";
    set("guild", { name: g.name, text: g.description || "", icon: img("icons", g.icon, 128), banner: img("banners", g.banner, 1024), members: j.approximate_member_count, online: j.approximate_presence_count });
  }).catch(() => {});
}

/* who is online: Discord gives the first hundred, with what they play. Asked for only while the Discord app is open */
export function loadMembers() {
  return fetch(`https://discord.com/api/v10/guilds/${srv.server}/widget.json`).then(r => { if (!r.ok) throw 0; return r.json(); }).then(j => {
    const room = Object.fromEntries((j.channels || []).map(c => [c.id, c.name]));
    set("members", { online: j.presence_count, rooms: (j.channels || []).map(c => c.name), list: (j.members || []).map(m => ({ name: m.username, status: m.status, face: m.avatar_url, plays: m.activity ? m.activity.name : "", room: room[m.channel_id] || "" })) });
  });
}

// ------------------------------------------------------------------ my API
/* ?localapi on localhost talks to a local worker (wrangler dev) instead of the real guestbook */
const API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]localapi\b/.test(location.search) ? "http://127.0.0.1:8787" : "https://workers-api.ayka.dev";
const api = (path, opt) => fetch(API + path, opt).then(r => r.json().then(j => { if (!r.ok) throw new Error((j && j.error) || "Error " + r.status); return j; }));

let adminKey = null;
try {
  const m = location.hash.match(/^#admin=(.+)$/);
  if (m) { localStorage.setItem("ayka-admin", decodeURIComponent(m[1])); history.replaceState(null, "", location.pathname + location.search); }
  adminKey = localStorage.getItem("ayka-admin");
} catch (e) {}
export const isAdmin = () => !!adminKey;
const admin = extra => Object.assign({}, extra, adminKey ? { "X-Admin-Key": adminKey } : {});

function visitors() {                      // counted once per day, server side
  let seen = false;
  try { seen = sessionStorage.getItem("ayka-visit") === "1"; } catch (e) {}
  (seen ? api("/stats") : api("/visit", { method: "POST" })).then(j => { try { sessionStorage.setItem("ayka-visit", "1"); } catch (e) {} if (j.visitors != null) set("visitors", j.visitors); }).catch(() => {});
}
const loadHistory = () => api("/history").then(j => {
  const l = (j.tracks || []).map(t => ({ ...t, artist: (t.artist || "").replace(PAUSED, "") }));      // the same song, paused then resumed, is one line
  set("history", l.filter((t, i) => !i || t.title !== l[i - 1].title || t.artist !== l[i - 1].artist).slice(0, 5));
}, () => { if (!live.history) set("history", { error: true }); });
export const loadBook = () => api("/guestbook").then(j => set("book", j.messages || []), () => { if (!live.book || live.book.error) set("book", { error: true }); });
export const signBook = (name, msg, website) => api("/guestbook", { method: "POST", headers: admin({ "Content-Type": "application/json" }), body: JSON.stringify({ name, msg, website }) }).then(j => {
  if (j.message) {                         // right under the pinned ones; the server keeps the latest 25
    const l = Array.isArray(live.book) ? live.book : [], pins = l.filter(m => m.pinned), rest = l.filter(m => !m.pinned);
    set("book", pins.concat(Object.assign({ isNew: true }, j.message), rest).slice(0, pins.length + 25));
  }
  return j;
});
export const pinMessage = (id, pinned) => api(`/guestbook/${id}/pin`, { method: "POST", headers: admin({ "Content-Type": "application/json" }), body: JSON.stringify({ pinned }) }).then(loadBook);
export const hideMessage = id => api("/guestbook/" + id, { method: "DELETE", headers: admin() }).then(loadBook);
export const trackLink = t => t.link || "https://music.youtube.com/search?q=" + encodeURIComponent(t.title + " " + t.artist);

// ------------------------------------------------------------------ go
let started = false;
export function startLive() {
  if (started) return;
  started = true;
  lanyard(); weather(); lastPush(); guild(); visitors(); loadHistory(); loadBook();
  cached("ayka-gh-cal", `https://github-contributions-api.jogruber.de/v4/${GH}?y=last`, 3600000).then(d => { if (d && Array.isArray(d.contributions) && d.contributions.length) set("calendar", d.contributions); }).catch(() => {});
  setInterval(weather, 20 * 60000); setInterval(() => { if (!document.hidden) guild(); }, 3 * 60000);
  setInterval(loadHistory, 60000);
  setInterval(() => { if (!document.hidden) loadBook(); }, 45000);
}
