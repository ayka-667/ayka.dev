/* What the three monitors show. Each screen is a small canvas used as a texture.
   left   : what I'm up to (Discord status, music)     centre : the eye     right : my time, weather, last push
   Live values come from window.AykaLive, refreshed on "ayka-live" events. */
import { FONT } from "./props.js";
import { createEye } from "../eye.js";

const W = 1024, H = 576;
const C = { bg: "#080503", fg: "#e9dcc6", hi: "#fff3dc", dim: "#8d7350", line: "#4a3820", amber: "#ffb547", deep: "#ff8a3d", off: "#2a1e10" };
const STATUS = { online: "online", idle: "idle", dnd: "do not disturb", offline: "offline" };
const VERB = { 0: "playing", 1: "streaming", 3: "watching", 5: "competing in" };

function board() {
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  return cv;
}
const mmss = ms => { const s = Math.max(0, ms / 1000 | 0); return (s / 60 | 0) + ":" + ("0" + s % 60).slice(-2); };

/* a sheet of text: soft phosphor background, box-drawing frame, title */
function sheet(g, title) {
  const r = g.createRadialGradient(W * .5, H * .45, 40, W * .5, H * .5, W * .7);
  r.addColorStop(0, "#1b1107"); r.addColorStop(1, C.bg);
  g.fillStyle = r; g.fillRect(0, 0, W, H);
  g.strokeStyle = C.line; g.lineWidth = 3;
  g.strokeRect(34, 44, W - 68, H - 82);
  g.font = `700 34px ${FONT}`; g.textBaseline = "middle"; g.textAlign = "left";
  const w = g.measureText(title).width;
  g.fillStyle = "#130c05"; g.fillRect(66, 28, w + 76, 34);
  g.fillStyle = C.line; g.fillText("[", 74, 45); g.fillText("]", 74 + w + 42, 45);
  g.fillStyle = C.amber; g.fillText(title, 74 + 32, 45);
}
/* one line, cut with an ellipsis when it is too long */
function line(g, txt, x, y, size, color, bold, max) {
  g.font = `${bold ? 700 : 400} ${size}px ${FONT}`; g.fillStyle = color;
  let s = String(txt);
  if (max) while (s.length > 1 && g.measureText(s).width > max) s = s.slice(0, -2).trimEnd() + "…";
  g.fillText(s, x, y);
  return g.measureText(s).width;
}

function nowPlaying(p) {
  if (!p) return null;
  if (p.listening_to_spotify && p.spotify) {
    const t = p.spotify.timestamps || {};
    return { title: p.spotify.song, by: p.spotify.artist, s: t.start, e: t.end };
  }
  const a = (p.activities || []).find(x => x.type === 2 && x.details);
  if (!a) return null;
  const t = a.timestamps || {};
  return { title: a.details, by: a.state || "", s: t.start, e: t.end };
}

function drawLeft(g, live, avatar) {
  const p = live.presence;
  sheet(g, "ayka");
  if (!p) { line(g, "ayka@dev:~$", 78, 150, 38, C.dim); line(g, "independent developer", 78, 220, 46, C.hi, true); return; }
  const st = p.discord_status || "offline", u = p.discord_user || {};
  let x = 78;
  if (avatar) {
    g.save(); g.beginPath(); g.arc(150, 162, 66, 0, 7); g.clip();
    g.filter = "grayscale(1) contrast(1.1)"; g.drawImage(avatar, 84, 96, 132, 132); g.filter = "none";
    g.globalCompositeOperation = "multiply"; g.fillStyle = "#ffb85a"; g.fillRect(84, 96, 132, 132);
    g.restore();
    x = 246;
  }
  line(g, u.global_name || u.username || "ayka", x, 138, 52, C.hi, true, W - x - 80);
  g.fillStyle = st === "offline" ? C.dim : st === "online" ? "#ffcf7d" : C.deep;
  g.beginPath(); g.arc(x + 11, 193, 10, 0, 7); g.fill();
  line(g, STATUS[st] || st, x + 34, 194, 32, C.fg);

  g.strokeStyle = C.line; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(78, 268); g.lineTo(W - 78, 268); g.stroke(); g.setLineDash([]);
  const t = nowPlaying(p), game = (p.activities || []).find(a => a.type !== 2 && a.type !== 4);
  if (t) {
    line(g, "listening to", 78, 318, 30, C.dim);
    line(g, t.title, 78, 372, 48, C.amber, true, W - 156);
    line(g, t.by, 78, 426, 34, C.fg, false, W - 156);
    if (t.s && t.e) {
      const f = Math.min(1, Math.max(0, (Date.now() - t.s) / (t.e - t.s)));
      g.fillStyle = C.off; g.fillRect(78, 478, W - 420, 10);
      g.fillStyle = C.amber; g.fillRect(78, 478, (W - 420) * f, 10);
      line(g, mmss(Math.min(Date.now(), t.e) - t.s) + " / " + mmss(t.e - t.s), W - 312, 484, 30, C.dim);
    }
  } else if (game) {
    line(g, VERB[game.type] || "playing", 78, 318, 30, C.dim);
    line(g, game.name, 78, 372, 48, C.amber, true, W - 156);
    if (game.details) line(g, game.details, 78, 426, 34, C.fg, false, W - 156);
  } else {
    line(g, st === "offline" ? "offline right now," : "not doing anything", 78, 340, 40, C.fg);
    line(g, st === "offline" ? "leave a message." : "in particular right now.", 78, 392, 40, C.fg);
  }
}

function drawRight(g, live) {
  const d = new Date(), tz = "Europe/Paris";
  sheet(g, "paris");
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(d).toLowerCase().replace(",", "");
  g.save(); g.shadowColor = "rgba(255,160,60,.55)"; g.shadowBlur = 26;
  line(g, hm, 70, 190, 190, C.amber, true); g.restore();
  line(g, day + (live.weather ? "  " + live.weather : ""), 80, 322, 42, C.fg, false, W - 160);
  g.strokeStyle = C.line; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(78, 380); g.lineTo(W - 78, 380); g.stroke(); g.setLineDash([]);
  let y = 428;
  if (live.push) { const w = line(g, "last push ", 80, y, 32, C.dim); line(g, live.push, 80 + w, y, 32, C.fg, false, W - 160 - w); y += 54; }
  if (live.visitors) { const w = line(g, "visitors  ", 80, y, 32, C.dim); line(g, live.visitors, 80 + w, y, 32, C.fg); }
  if (!live.push && !live.visitors) line(g, "ayka@dev:~$ _", 80, y, 32, C.dim);
}

export function createScreens() {
  const left = board(), right = board(), centre = board();
  const gl = left.getContext("2d"), gr = right.getContext("2d"), gc = centre.getContext("2d", { alpha: false });
  const eye = createEye({ quality: 1 });
  eye.layout(W, H, 124, 1);
  let avatar = null, avatarUrl = "", caret = 0, hot = 0, hotTo = 0;

  function sides() {
    const live = window.AykaLive || {};
    const u = live.presence && live.presence.discord_user;
    const url = u && u.avatar ? "https://cdn.discordapp.com/avatars/" + u.id + "/" + u.avatar + ".png?size=256" : "";
    if (url && url !== avatarUrl) {
      avatarUrl = url;
      const im = new Image(); im.crossOrigin = "anonymous";
      im.onload = () => { avatar = im; sides(); api.dirty = true; };
      im.src = url;
    }
    drawLeft(gl, live, avatar);
    drawRight(gr, live);
  }

  /* the eye, plus the prompt that says the screen is a door */
  function front(dt) {
    eye.step(dt);
    caret += dt; hot += (hotTo - hot) * Math.min(1, dt * 9);
    gc.drawImage(eye.canvas, 0, 0);
    const t = eye.time;
    if (t > 1.6) {
      const a = Math.min(1, (t - 1.6) / .8), txt = "> click to log in", s = 34;
      gc.globalAlpha = a;
      gc.font = `700 ${s}px ${FONT}`; gc.textBaseline = "middle"; gc.textAlign = "left";
      const w = gc.measureText(txt + " _").width, x = (W - w) / 2, y = H - 52;
      gc.fillStyle = hot > .5 ? C.amber : "#0b0703"; gc.fillRect(x - 22, y - 28, w + 44, 56);
      gc.strokeStyle = C.amber; gc.lineWidth = 2; gc.strokeRect(x - 22, y - 28, w + 44, 56);
      gc.fillStyle = hot > .5 ? "#1d1306" : C.amber; gc.fillText(txt, x, y + 1);
      if (caret % 1 < .55) gc.fillRect(x + gc.measureText(txt + " ").width, y - 15, s * .6, 30);
      gc.globalAlpha = 1;
    }
  }

  const api = {
    left, right, centre, eye, sides, front, dirty: false,
    set hover(v) { hotTo = v ? 1 : 0; }
  };
  sides();
  return api;
}
