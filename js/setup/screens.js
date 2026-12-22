/* The two side monitors: small canvases used as textures, same wallpaper as the middle one.
   left: what I'm listening to or doing     right: my time, the weather, the last push */
import { live, on, currentTrack, currentGame, VERB, STATUS, actImage, avatarUrl, mmss, ago, parisTime, parisDate } from "../os/live.js";
import { paint } from "../os/wallpaper.js";

const W = 1024, H = 576, UI = '"IBM Plex Sans","Segoe UI",sans-serif';
const board = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
const wall = () => { try { return localStorage.getItem("ayka-wall") || "dunes"; } catch (e) { return "dunes"; } };

function text(g, s, x, y, size, color, weight, max) {
  g.font = `${weight || 400} ${size}px ${UI}`; g.fillStyle = color; s = String(s);
  if (max && g.measureText(s).width > max) { while (s.length > 1 && g.measureText(s + "…").width > max) s = s.slice(0, -1); s = s.trimEnd() + "…"; }
  g.fillText(s, x, y); return g.measureText(s).width;
}
function box(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function card(g, x, y, w, h) { g.save(); g.shadowColor = "rgba(20,8,2,.5)"; g.shadowBlur = 40; g.shadowOffsetY = 14; g.fillStyle = "rgba(34,24,17,.93)"; box(g, x, y, w, h, 26); g.fill(); g.restore(); g.strokeStyle = "rgba(255,220,170,.16)"; g.lineWidth = 2; box(g, x, y, w, h, 26); g.stroke(); }

export function createScreens() {
  const left = board(), right = board(), gl = left.getContext("2d"), gr = right.getContext("2d");
  let bgL = board(), bgR = board(), name = "";
  const pics = {};
  const api = { left, right, dirty: true, sides };

  function pic(url) {                 // CORS-enabled images only: a tainted canvas can't become a texture
    if (!url) return null;
    if (!(url in pics)) { pics[url] = null; const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => { pics[url] = im; api.dirty = true; }; im.src = url; }
    return pics[url];
  }
  function cover(g, im, x, y, s, r) { g.save(); box(g, x, y, s, s, r); g.clip(); if (im) { const k = Math.min(im.width, im.height); g.drawImage(im, (im.width - k) / 2, (im.height - k) / 2, k, k, x, y, s, s); } else { g.fillStyle = "#3d2d20"; g.fillRect(x, y, s, s); g.fillStyle = "#e8863a"; g.beginPath(); g.arc(x + s / 2, y + s / 2, s * .2, 0, 7); g.fill(); g.fillStyle = "#1c1510"; g.beginPath(); g.arc(x + s / 2, y + s / 2, s * .05, 0, 7); g.fill(); } g.restore(); }

  function sides() {
    if (name !== wall()) { name = wall(); paint(bgL.getContext("2d"), W, H, name, -1); paint(bgR.getContext("2d"), W, H, name, 1); }
    gl.textBaseline = gr.textBaseline = "alphabetic";

    // ---- left
    const g = gl, p = live.presence, t = currentTrack(p), a = currentGame(p);
    g.drawImage(bgL, 0, 0);
    card(g, 92, 118, 840, 340);
    const X = 420, M = 470;
    if (t) {
      cover(g, pic(t.art), 124, 150, 264, 16);
      text(g, "Listening to", X, 194, 30, "#bda88d");
      text(g, t.title, X, 254, 50, "#f4ead9", 600, M);
      text(g, t.by, X, 304, 34, "#dccbb2", 400, M);
      if (t.start && t.end) {
        const n = Math.min(Date.now(), t.end), f = Math.max(0, Math.min(1, (n - t.start) / (t.end - t.start)));
        g.fillStyle = "rgba(255,226,180,.18)"; box(g, X, 352, M, 10, 5); g.fill();
        if (f > .02) { g.fillStyle = "#ffb547"; box(g, X, 352, M * f, 10, 5); g.fill(); }
        text(g, mmss(n - t.start), X, 404, 28, "#bda88d"); g.textAlign = "right"; text(g, mmss(t.end - t.start), X + M, 404, 28, "#bda88d"); g.textAlign = "left";
      }
    } else {
      const u = p && p.discord_user;
      cover(g, a ? pic(actImage(a)) : u ? pic(avatarUrl(u, 256)) : null, 124, 150, 264, a ? 16 : 132);
      text(g, a ? VERB[a.type] || "Playing" : "ayka", X, a ? 214 : 268, a ? 30 : 60, a ? "#bda88d" : "#f4ead9", a ? 400 : 600);
      if (a) { text(g, a.name, X, 278, 50, "#f4ead9", 600, M); text(g, a.details || a.state || "", X, 328, 34, "#dccbb2", 400, M); }
      else text(g, p ? STATUS[p.discord_status] || "" : "Independent developer", X, 322, 36, "#dccbb2");
    }

    // ---- right
    const r = gr, w = live.weather, push = live.push;
    r.drawImage(bgR, 0, 0);
    r.save(); r.shadowColor = "rgba(40,14,2,.6)"; r.shadowBlur = 30;
    text(r, parisTime(), 84, 236, 188, "#fff6e6", 600);
    text(r, parisDate(null, true) + (w ? `, ${w.temp}°C` : ""), 94, 304, 44, "#fff0d8", 500, 850); r.restore();
    if (push) { card(r, 92, 372, 840, 108); r.fillStyle = "#9dbb70"; r.beginPath(); r.arc(140, 426, 12, 0, 7); r.fill(); text(r, `Pushed to ${push.name}`, 176, 438, 36, "#f4ead9", 500, 480); r.textAlign = "right"; text(r, ago(push.at), 896, 438, 32, "#bda88d"); r.textAlign = "left"; }
  }
  for (const k of ["presence", "weather", "push"]) on(k, () => { api.dirty = true; });
  addEventListener("ayka-wall", () => { api.dirty = true; });
  return api;
}
