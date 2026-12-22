/* The two side monitors: canvases used as textures.
   left: a code editor on this very site, typing its own source     right: the SteamTools server on Discord
   To show real screenshots instead, put them in the site and set data-left / data-right on #setup in index.html. */
import { live, on, avatarUrl, STATUS, currentTrack } from "../os/live.js";
import { paint } from "../os/wallpaper.js";

const W = 1280, H = 720, UI = 'Geist,"Segoe UI",sans-serif', MONO = '"Geist Mono",Consolas,monospace';
const board = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; };
function text(g, s, x, y, size, color, weight, max, font) {
  g.font = `${weight || 400} ${size}px ${font || UI}`; g.fillStyle = color; s = String(s);
  if (max && g.measureText(s).width > max) { while (s.length > 1 && g.measureText(s + "…").width > max) s = s.slice(0, -1); s = s.trimEnd() + "…"; }
  g.fillText(s, x, y); return g.measureText(s).width;
}
function box(g, x, y, w, h, r, fill) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } }
function img(g, im, x, y, w, h, r) { g.save(); box(g, x, y, w, h, r); g.clip(); if (im) { const k = Math.max(w / im.width, h / im.height); g.drawImage(im, x + (w - im.width * k) / 2, y + (h - im.height * k) / 2, im.width * k, im.height * k); } else { g.fillStyle = "#2a383e"; g.fillRect(x, y, w, h); } g.restore(); }

// ------------------------------------------------------------------ syntax colours
const C = { bg: "#0f161b", side: "#131c22", text: "#ccd8d9", com: "#6b7f84", str: "#a8cf9a", num: "#f0b27a", key: "#8fbfe0", fn: "#f0cd92", dim: "#7c8f94" };
const TOK = /(\/\*[\s\S]*?\*\/|\/\/.*)|(`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(\d+(?:\.\d+)?|\.\d+)\b|\b(import|from|export|const|let|function|return|if|else|for|of|in|new|async|await|throw|try|catch|class|typeof|while|break|continue|null|true|false|this)\b|([A-Za-z_$][\w$]*)(?=\()/g;
function colour(src) {            // -> lines of [text, colour]
  const lines = [[]], put = (s, c) => s.split("\n").forEach((p, i) => { if (i) lines.push([]); if (p) lines[lines.length - 1].push([p, c]); });
  let at = 0; for (const m of src.matchAll(TOK)) { put(src.slice(at, m.index), C.text); put(m[0], m[1] ? C.com : m[2] ? C.str : m[3] ? C.num : m[4] ? C.key : C.fn); at = m.index + m[0].length; }
  put(src.slice(at), C.text); return lines;
}
const FILES = [["ayka.dev", 0, 1], ["css", 1, 1], ["os.css", 2], ["setup.css", 2], ["js", 1, 1], ["os", 2, 1], ["setup", 2, 1], ["props.js", 3], ["scene.js", 3], ["screens.js", 3], ["main.js", 2], ["worker", 1, 1], ["index.html", 1]];

export function createScreens(own) {
  const left = board(), right = board(), gl = left.getContext("2d"), gr = right.getContext("2d");
  const api = { left, right, dirtyL: true, dirtyR: true, sides, tick };
  const pics = {};
  function pic(url) {                 // CORS-enabled images only: a tainted canvas can't become a texture
    if (!url) return null;
    if (!(url in pics)) { pics[url] = null; const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => { pics[url] = im; api.dirtyL = api.dirtyR = true; }; im.src = url; }
    return pics[url];
  }

  // ---- left: the editor
  let code = [], total = 1, shown = 760, wait = 0;
  fetch(new URL("./scene.js", import.meta.url)).then(r => r.text()).then(s => { s = s.slice(s.indexOf("  // ---- monitors on an arc")); code = colour(s); total = s.length; api.dirtyL = true; }).catch(() => {});
  /* types a few characters at a time, with pauses, like someone would */
  function tick(dt) { if (own.left || !code.length) return; wait -= dt; if (wait > 0) return; wait = Math.random() < .08 ? 1.4 : .1 + Math.random() * .12; shown += 1 + (Math.random() * 5 | 0); if (shown > Math.min(total, 9000)) shown = 760; api.dirtyL = true; }
  function editor(g) {
    g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    g.fillStyle = "#0b1115"; g.fillRect(0, 0, W, 40); text(g, "scene.js, ayka.dev", W / 2 - 80, 27, 17, C.dim);
    g.fillStyle = "#0c1216"; g.fillRect(0, 40, 58, H - 72); for (let i = 0; i < 5; i++) { g.strokeStyle = i ? "#54676d" : "#e6eeee"; g.lineWidth = 2.4; box(g, 18, 62 + i * 56, 22, 22, i % 2 ? 11 : 5); g.stroke(); } g.fillStyle = "#f0cd92"; g.fillRect(0, 52, 3, 42);
    g.fillStyle = C.side; g.fillRect(58, 40, 232, H - 72);
    FILES.forEach(([n, d, dir], i) => { const y = 78 + i * 31, on = n === "scene.js"; if (on) { g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(58, y - 21, 232, 31); } if (dir) { g.strokeStyle = C.dim; g.lineWidth = 2; const x = 74 + d * 16; g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 4, y - 5); g.lineTo(x + 8, y - 9); g.stroke(); } else box(g, 74 + d * 16, y - 11, 8, 8, 2, /css$/.test(n) ? "#8fbfe0" : /html$/.test(n) ? "#e98a6b" : "#f0cd92"); text(g, n, 92 + d * 16, y, 17, on ? "#fff" : dir ? C.text : "#a9b8bb", dir && !d ? 600 : 400); });
    g.fillStyle = "#0b1115"; g.fillRect(290, 40, W - 290, 42); g.fillStyle = C.bg; g.fillRect(290, 40, 170, 42); g.fillStyle = "#f0cd92"; g.fillRect(290, 40, 170, 2); text(g, "scene.js", 314, 67, 17, "#fff"); text(g, "main.js", 484, 67, 17, C.dim); text(g, "os.css", 594, 67, 17, C.dim);
    // the part of the file that is typed so far, always ending near the bottom
    const LH = 32, rows = Math.floor((H - 82 - 32) / LH) - 1; let n = shown, out = [], ln = 0;
    for (const l of code) { let row = [], k = 0; for (const [s, c] of l) { if (n <= 0) break; const p = s.slice(0, n); row.push([p, c]); n -= p.length; k += p.length; } n--; ln++; out.push([ln, row, k]); if (n <= 0) break; }
    g.save(); g.beginPath(); g.rect(290, 82, W - 290 - 110, H - 114); g.clip(); g.font = `400 21px ${MONO}`; const cw = g.measureText("M").width;
    const vis = out.slice(-rows);
    vis.forEach(([num, row, len], i) => { const y = 82 + 27 + i * LH, last = i === vis.length - 1; if (last) { g.fillStyle = "rgba(255,255,255,.05)"; g.fillRect(290, y - 23, W, LH); } text(g, String(num + 58).padStart(4), 298, y, 19, last ? "#cfdadb" : "#4a5b61", 400, 0, MONO); let x = 366; for (const [s, c] of row) { g.fillStyle = c; g.fillText(s, x, y); x += s.length * cw; } if (last) { g.fillStyle = "#f0cd92"; g.fillRect(x + 1, y - 20, 3, 26); } });
    g.restore();
    g.globalAlpha = .5; code.slice(0, 150).forEach((l, i) => { let x = W - 98; l.forEach(([s, c]) => { g.fillStyle = c; const w = Math.min(s.length * .9, W - 8 - x); if (s.trim() && w > 0) g.fillRect(x, 92 + i * 3.6, w, 2); x += s.length * .9; }); }); g.globalAlpha = 1;
    g.fillStyle = "#1c2a31"; g.fillRect(0, H - 32, W, 32); text(g, "refonte-os", 20, H - 10, 16, "#d8e2e2"); const cur = vis[vis.length - 1]; text(g, cur ? `Ln ${cur[0] + 58}, Col ${cur[2] + 1}` : "", W - 330, H - 10, 16, "#a9b8bb"); text(g, "UTF-8", W - 185, H - 10, 16, "#a9b8bb"); text(g, "JavaScript", W - 105, H - 10, 16, "#a9b8bb");
  }

  // ---- right: the server
  function server(g) {
    const s = live.guild, p = live.presence, u = p && p.discord_user, t = currentTrack(p), n = v => v.toLocaleString("en-GB");
    g.fillStyle = "#141c21"; g.fillRect(0, 0, W, H); g.fillStyle = "#0d1317"; g.fillRect(0, 0, 96, H);
    img(g, s && pic(s.icon), 20, 24, 56, 56, 17); box(g, 0, 36, 5, 32, 2, "#fff"); g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(30, 100, 36, 2); ["#24757c", "#3c6a99", "#93473a"].forEach((c, i) => box(g, 20, 122 + i * 70, 56, 56, 28, c)); [["a", 48], ["g", 48], ["m", 45]].forEach(([l, x], i) => { g.textAlign = "center"; text(g, l, 48, 158 + i * 70, 24, "#fff", 600); g.textAlign = "left"; });
    img(g, s && s.banner && pic(s.banner), 96, 0, W - 96, 262, 0); const v = g.createLinearGradient(0, 90, 0, 264); v.addColorStop(0, "rgba(20,28,33,0)"); v.addColorStop(1, "#141c21"); g.fillStyle = v; g.fillRect(96, 90, W - 96, 176);
    box(g, 136, 196, 128, 128, 34, "#141c21"); img(g, s && pic(s.icon), 143, 203, 114, 114, 29);
    text(g, s ? s.name : "SteamTools", 288, 268, 48, "#fff", 700, 700);
    if (s) { g.fillStyle = "#7fd1a0"; g.beginPath(); g.arc(298, 301, 8, 0, 7); g.fill(); const w = text(g, n(s.online) + " online", 316, 309, 25, "#d8e2e2", 500); text(g, n(s.members) + " members", 316 + w + 30, 309, 25, "#93a5a9"); }
    box(g, W - 214, 262, 168, 54, 14, "#f4f7f6"); g.textAlign = "center"; text(g, "Join", W - 130, 298, 25, "#12191d", 600); g.textAlign = "left";
    // what I'm doing, as a card
    box(g, 136, 366, W - 182, 300, 24, "rgba(255,255,255,.06)");
    img(g, u && pic(avatarUrl(u, 128)), 168, 398, 72, 72, 36); g.fillStyle = "#1e272c"; g.beginPath(); g.arc(228, 458, 15, 0, 7); g.fill(); const st = (p && p.discord_status) || "offline"; g.fillStyle = { online: "#7fd1a0", idle: "#f0cd92", dnd: "#f0786a" }[st] || "#7f8d92"; g.beginPath(); g.arc(228, 458, 10, 0, 7); g.fill();
    text(g, (u && (u.global_name || u.username)) || "ayka", 264, 430, 31, "#fff", 600, 600); text(g, STATUS[st], 264, 463, 23, "#93a5a9");
    if (t) { img(g, pic(t.art), 168, 500, 134, 134, 16); text(g, "Listening to", 330, 532, 22, "#93a5a9"); text(g, t.title, 330, 572, 33, "#fff", 600, 850); text(g, t.by, 330, 606, 25, "#ccd8d9", 400, 850); if (t.start && t.end) { const f = Math.max(0, Math.min(1, (Date.now() - t.start) / (t.end - t.start))); box(g, 330, 626, 850, 7, 3.5, "rgba(255,255,255,.14)"); if (f > .01) box(g, 330, 626, 850 * f, 7, 3.5, "#f0cd92"); } }
    else text(g, st === "offline" ? "Offline right now" : "Not doing anything in particular right now", 168, 560, 28, "#ccd8d9");
  }
  function photo(g, src, slot) { const im = pic(src); if (im) img(g, im, 0, 0, W, H, 0); else paint(g, W, H, slot); }
  function sides() {
    const l = api.dirtyL, r = api.dirtyR; api.dirtyL = api.dirtyR = false;
    if (l) own.left ? photo(gl, own.left, -1) : editor(gl);
    if (r) own.right ? photo(gr, own.right, 1) : server(gr);
    return { l, r };
  }
  for (const k of ["presence", "guild"]) on(k, () => { api.dirtyR = true; });
  return api;
}
