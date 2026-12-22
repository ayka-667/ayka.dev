/* The desktop itself: wallpaper, icons, taskbar, start menu, clock panel, lock screen, toasts, shortcuts. */
import { createWM, BAR } from "./wm.js";
import { appIcon, ic, LOGO } from "./icons.js";
import { paint, WALLPAPERS } from "./wallpaper.js";
import { live, on, esc, ago, avatarUrl, STATUS, doing, currentTrack, parisTime, parisDate, versusYou, asleep, EMAIL } from "./live.js";
import { APPS } from "./apps/index.js";

const byId = Object.fromEntries(APPS.map(a => [a.id, a]));
/* the names of the old sections still work: ayka.dev/#whoami, `open uses`... */
export const ALIAS = { whoami: "about", home: "home", uses: "setup", guestbook: "guestbook", projects: "projects", music: "music", contact: "contact", mail: "contact" };
export const resolve = n => byId[n] ? n : byId[ALIAS[n]] ? ALIAS[n] : null;

/* hooks: leave() back to the desk, replay(), canLeave(), setLite(bool), isLite() */
export function createOS(el, hooks) {
  el.innerHTML = `
    <canvas class="wall" aria-hidden="true"></canvas>
    <div class="desk"><ul class="icons" aria-label="Desktop"></ul></div>
    <nav class="taskbar" aria-label="Taskbar">
      <button type="button" class="wx" aria-haspopup="dialog" hidden></button>
      <div class="tasks"><button type="button" class="start" aria-haspopup="dialog" aria-expanded="false" aria-label="Start">${LOGO}</button><div class="pins"></div></div>
      <div class="tray">
        <button type="button" class="t-music" hidden></button>
        <button type="button" class="t-me" aria-label="Discord"><img alt="" hidden><span class="dot"></span></button>
        <button type="button" class="clock" aria-haspopup="dialog" aria-expanded="false"><b></b><span></span></button>
      </div>
    </nav>
    <div class="startmenu panel" role="dialog" aria-label="Start" hidden></div>
    <div class="clockpanel panel" role="dialog" aria-label="Time in Paris" hidden></div>
    <div class="ctx panel" role="menu" hidden></div>
    <div class="toasts" role="status" aria-live="polite"></div>
    <div class="lock" aria-hidden="true"><canvas width="64" height="36"></canvas><div class="lk-time"><b></b><span></span></div><div class="lk-me"><i></i><strong>ayka</strong></div></div>`;
  const $ = s => el.querySelector(s), desk = $(".desk"), wall = $(".wall"), lock = $(".lock");
  const start = $(".startmenu"), clockPanel = $(".clockpanel"), ctx = $(".ctx");
  const small = () => el.clientWidth < 700;

  // ---------------------------------------------------------------- wallpaper
  let wallName = "dunes";
  try { const s = localStorage.getItem("ayka-wall"); if (WALLPAPERS[s]) wallName = s; } catch (e) {}
  function drawWall() {
    const k = Math.min(window.devicePixelRatio || 1, 1.5), w = Math.round(el.clientWidth * k), h = Math.round(el.clientHeight * k);
    if (!w || !h) return;
    if (wall.width === w && wall.height === h && wall.dataset.n === wallName) return;
    wall.width = w; wall.height = h; wall.dataset.n = wallName;
    paint(wall.getContext("2d"), w, h, wallName, 0);
    // the lock screen shows a tiny copy stretched out: blurred for free, even while the camera moves
    const lc = lock.querySelector("canvas"), g = lc.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(wall, 0, 0, lc.width, lc.height);
  }
  function setWall(n) { wallName = n; try { localStorage.setItem("ayka-wall", n); } catch (e) {} drawWall(); dispatchEvent(new CustomEvent("ayka-wall", { detail: n })); }

  // ---------------------------------------------------------------- windows and taskbar
  const os = {
    open: (n, arg) => { const id = resolve(n); if (!id) return false; shut(); wm.open(byId[id], arg); return true; },
    toast, setWall, get wall() { return wallName; }, copy, hooks, apps: APPS
  };
  const wm = createWM(desk, { os, changed: drawTasks, empty: () => { if (!el.inert) icons.querySelector("button").focus({ preventScroll: true }); } });
  os.wm = wm;

  const pins = $(".pins");
  function drawTasks(wins, active) {
    const ids = APPS.filter(a => a.pin || wins.has(a.id)).map(a => a.id);
    if (pins.dataset.ids !== ids.join()) {
      pins.dataset.ids = ids.join();
      pins.innerHTML = ids.map(id => `<button type="button" class="task" data-id="${id}" title="${byId[id].title}">${appIcon(id)}</button>`).join("");
    }
    pins.querySelectorAll(".task").forEach(b => {
      const id = b.dataset.id, w = wins.get(id);
      b.classList.toggle("run", !!w); b.classList.toggle("on", active === id);
      b.setAttribute("aria-label", byId[id].title + (w ? (active === id ? ", active" : ", open") : ""));
    });
  }
  drawTasks(new Map(), null);
  pins.addEventListener("click", e => {
    const b = e.target.closest(".task"); if (!b) return;
    shut();
    if (wm.active === b.dataset.id) wm.minimise(b.dataset.id); else os.open(b.dataset.id);
  });

  // ---------------------------------------------------------------- desktop icons
  const icons = $(".icons");
  icons.innerHTML = APPS.filter(a => a.desk).map((a, i) => `<li><button type="button" data-id="${a.id}" tabindex="${i ? -1 : 0}"><span>${appIcon(a.id)}</span>${a.title}</button></li>`).join("");
  let picked = null;
  const pickIcon = b => { icons.querySelectorAll(".sel").forEach(x => x.classList.remove("sel")); picked = b; if (b) b.classList.add("sel"); };
  /* one click selects and a second one opens, like on a real desktop; a tap or the keyboard opens at once */
  let how = "mouse";
  icons.addEventListener("pointerdown", e => { how = e.pointerType; });
  icons.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    const again = picked === b;
    pickIcon(b);
    if (e.detail === 0 || how !== "mouse" || e.detail >= 2 || (again && e.detail === 1)) { pickIcon(null); os.open(b.dataset.id); }
  });
  icons.addEventListener("keydown", e => {
    const l = [...icons.querySelectorAll("button")], i = l.indexOf(document.activeElement); if (i < 0) return;
    const r = document.activeElement.getBoundingClientRect(), dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (!dir) return;
    e.preventDefault();
    let best = null, bd = 1e9;
    l.forEach(b => { const q = b.getBoundingClientRect(), dx = q.left - r.left, dy = q.top - r.top, along = dx * dir[0] + dy * dir[1], off = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]); if (along > 4 && along + off * 2 < bd) { bd = along + off * 2; best = b; } });
    if (best) { l.forEach(b => b.tabIndex = -1); best.tabIndex = 0; best.focus(); pickIcon(best); }
  });

  // ---------------------------------------------------------------- start menu
  function drawStart(q) {
    const p = live.presence, u = p && p.discord_user;
    start.innerHTML = `
      <label class="find">${ic("search")}<input type="text" placeholder="Search apps" aria-label="Search apps" spellcheck="false" autocomplete="off"></label>
      <div class="grid"></div>
      <div class="quick">
        <button type="button" data-q="copy">${ic("copy")}Copy my email</button>
        <button type="button" data-q="replay" ${hooks.canLeave() ? "" : "hidden"}>${ic("replay")}Replay intro</button>
      </div>
      <footer><button type="button" data-q="me" class="me">${u ? `<img src="${esc(avatarUrl(u, 64))}" alt="">` : `<i>a</i>`}<span><b>${esc((u && (u.global_name || u.username)) || "ayka")}</b><small>${esc(p ? doing(p) : "Independent developer")}</small></span></button>
        <button type="button" data-q="leave" class="pw" ${hooks.canLeave() ? "" : "hidden"} title="Step back from the screen">${ic("power")}<span>Back to the desk</span></button></footer>`;
    const input = start.querySelector("input"), grid = start.querySelector(".grid");
    const fill = () => {
      const s = input.value.trim().toLowerCase(), l = APPS.filter(a => !s || (a.title + " " + a.id + " " + (a.words || "")).toLowerCase().includes(s));
      grid.innerHTML = l.map(a => `<button type="button" data-id="${a.id}">${appIcon(a.id)}<span>${a.title}</span></button>`).join("") || `<p class="none">No app matches “${esc(input.value)}”.</p>`;
    };
    fill();
    input.addEventListener("input", fill);
    input.addEventListener("keydown", e => { if (e.key === "Enter") { const b = grid.querySelector("button"); if (b) os.open(b.dataset.id); } });
  }
  start.addEventListener("click", e => {
    const a = e.target.closest("[data-id]"), q = e.target.closest("[data-q]");
    if (a) os.open(a.dataset.id);
    if (!q) return;
    const k = q.dataset.q; shut();
    if (k === "copy") copy(EMAIL, "Email address copied");
    if (k === "me") os.open("discord");
    if (k === "leave") hooks.leave();
    if (k === "replay") hooks.replay();
  });

  // ---------------------------------------------------------------- clock, weather, tray
  function drawClockPanel() {
    const w = live.weather, p = live.push, v = live.visitors;
    clockPanel.innerHTML = `<div class="cp-time">${parisTime()}</div><p>${parisDate(null, true)} in Paris</p><p class="soft">${versusYou()}${asleep() ? ", so I'm probably asleep" : ""}</p>
      <dl>${w ? `<dt>Weather</dt><dd>${w.temp}°C, ${w.text.toLowerCase()}</dd>` : ""}${p ? `<dt>Last push</dt><dd><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a>, ${ago(p.at)}</dd>` : ""}${v ? `<dt>Visitors</dt><dd>${v.toLocaleString("en-GB")}</dd>` : ""}</dl>`;
  }
  function tick() {
    const t = parisTime();
    $(".clock b").textContent = t; $(".clock span").textContent = parisDate();
    $(".clock").setAttribute("aria-label", `${t} in Paris. ${versusYou()}`);
    $(".lk-time b").textContent = t; $(".lk-time span").textContent = parisDate(null, true);
    if (!clockPanel.hidden) drawClockPanel();
  }
  tick(); setInterval(tick, 5000);
  on("weather", w => { const b = $(".wx"); b.hidden = false; b.innerHTML = `${ic("sun")}<span><b>${w.temp}°C</b>${w.text}</span>`; b.setAttribute("aria-label", `Weather in Paris: ${w.temp} degrees, ${w.text}`); });
  on("presence", p => {
    const u = p.discord_user || {}, st = p.discord_status || "offline", img = $(".t-me img"), t = currentTrack(p);
    if (u.avatar) { const s = avatarUrl(u, 64); if (img.src !== s) img.src = s; img.hidden = false; $(".lk-me i").style.backgroundImage = `url("${avatarUrl(u, 128)}")`; }
    $(".t-me .dot").className = "dot " + st;
    $(".t-me").title = `${u.global_name || "ayka"}: ${doing(p)}`; $(".t-me").setAttribute("aria-label", `Discord, ${STATUS[st] || st}`);
    $(".lk-me strong").textContent = u.global_name || u.username || "ayka";
    const m = $(".t-music"); m.hidden = !t;
    if (t) { m.innerHTML = ic("note") + `<span>${esc(t.title)}</span>`; m.title = `${t.title} by ${t.by}`; m.setAttribute("aria-label", `Now playing: ${t.title} by ${t.by}`); }
  });
  $(".t-me").onclick = () => os.open("discord");
  $(".t-music").onclick = () => os.open("music");

  // ---------------------------------------------------------------- panels: one at a time
  function shut(keepFocus) {
    let was = null;
    if (!start.hidden) { start.hidden = true; was = $(".start"); } if (!clockPanel.hidden) { clockPanel.hidden = true; was = $(".clock"); } if (!ctx.hidden) { ctx.hidden = true; was = was || desk; }
    $(".start").setAttribute("aria-expanded", "false"); $(".clock").setAttribute("aria-expanded", "false");
    if (was && keepFocus && was.focus) was.focus();
    return !!was;
  }
  function toggleStart() { const o = start.hidden; shut(); if (!o) return; drawStart(); start.hidden = false; $(".start").setAttribute("aria-expanded", "true"); if (!small()) start.querySelector("input").focus({ preventScroll: true }); }
  function toggleClock() { const o = clockPanel.hidden; shut(); if (!o) return; drawClockPanel(); clockPanel.hidden = false; $(".clock").setAttribute("aria-expanded", "true"); }
  $(".start").onclick = toggleStart; $(".clock").onclick = toggleClock; $(".wx").onclick = toggleClock;
  el.addEventListener("pointerdown", e => { if (!e.target.closest(".panel, .start, .clock, .wx")) shut(); if (!e.target.closest(".icons button")) pickIcon(null); });

  desk.addEventListener("contextmenu", e => {
    if (e.target.closest(".win")) return;
    e.preventDefault(); shut();
    ctx.innerHTML = [["wall", "image", "Next background"], ["terminal", "code", "Open terminal"], ["tidy", "desk", "Show desktop"], ...(hooks.canLeave() ? [["leave", "power", "Back to the desk"]] : [])].map(([k, i, t]) => `<button type="button" role="menuitem" data-c="${k}">${ic(i)}${t}</button>`).join("");
    ctx.hidden = false;
    const o = el.getBoundingClientRect();
    ctx.style.left = Math.min(e.clientX - o.left, el.clientWidth - ctx.offsetWidth - 8) + "px"; ctx.style.top = Math.min(e.clientY - o.top, el.clientHeight - ctx.offsetHeight - BAR - 8) + "px";
  });
  ctx.addEventListener("click", e => {
    const b = e.target.closest("[data-c]"); if (!b) return; shut();
    if (b.dataset.c === "wall") { const k = Object.keys(WALLPAPERS); setWall(k[(k.indexOf(wallName) + 1) % k.length]); }
    if (b.dataset.c === "terminal") os.open("terminal");
    if (b.dataset.c === "tidy") wm.minimiseAll();
    if (b.dataset.c === "leave") hooks.leave();
  });

  // ---------------------------------------------------------------- toasts, clipboard
  function toast(txt, bad) { const d = document.createElement("div"); d.className = "toast" + (bad ? " bad" : ""); d.textContent = txt; $(".toasts").append(d); setTimeout(() => { d.classList.add("bye"); setTimeout(() => d.remove(), 250); }, 2600); }
  function copy(txt, ok) { const no = () => toast(txt, true); return navigator.clipboard ? navigator.clipboard.writeText(txt).then(() => toast(ok || "Copied"), no) : no(); }

  // ---------------------------------------------------------------- keyboard: 0 desk, 1-6 apps, T terminal, Esc closes
  const typing = t => t && t.closest && !!t.closest("input, textarea, [contenteditable]");
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.key === "Escape") {
      if (shut(true)) return;
      if (typing(e.target) && !e.target.closest(".win-terminal")) { e.target.blur(); return; }
      if (!wm.closeActive()) hooks.leave();
      return;
    }
    if (typing(e.target) || e.repeat) return;
    const app = APPS.find(a => a.key === e.key.toLowerCase());
    if (app) { e.preventDefault(); os.open(app.id); }
    else if (e.key === "0") { if (hooks.canLeave()) hooks.leave(); else wm.minimiseAll(); }
    else if (e.key.toLowerCase() === "r" && hooks.canLeave()) hooks.replay();
  }

  return Object.assign(os, {
    el, key,
    resize() { drawWall(); wm.relayout(); },
    locked: true,
    lock() { this.locked = true; lock.classList.remove("open"); },
    unlock() { this.locked = false; lock.classList.add("open"); }
  });
}
