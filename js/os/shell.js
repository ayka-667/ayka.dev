/* The desktop: wallpaper, bar, dock, widgets, search, control panel, lock screen, shortcuts. */
import { createWM } from "./wm.js";
import { appIcon, ic, sky, LOGO } from "./icons.js";
import { paint } from "./wallpaper.js";
import { live, on, esc, ago, mmss, avatarUrl, STATUS, doing, currentTrack, parisTime, parisDate, versusYou, asleep, EMAIL } from "./live.js";
import { player, onPlayer, setVol, toggleMute } from "./listen.js";
import { projects, links } from "./apps/content.js";
import { APPS } from "./apps/index.js";

const byId = Object.fromEntries(APPS.map(a => [a.id, a]));
/* the names of the old sections still work: ayka.dev/#whoami, `open uses`... */
const ALIAS = { whoami: "about", uses: "setup", mail: "contact", safari: "browser", web: "browser", steam: "games", arcade: "games" };
export const resolve = n => byId[n] ? n : byId[ALIAS[n]] ? ALIAS[n] : null;

/* hooks: leave() back to the desk, replay(), canLeave(), setLite(bool), isLite() */
export function createOS(el, hooks) {
  el.innerHTML = `
    <canvas class="wall" aria-hidden="true"></canvas>
    <div class="desk">
      <div class="widgets" aria-label="Widgets">
        <button type="button" class="wg wg-time glass" data-panel="cc"></button>
        <button type="button" class="wg wg-music glass" data-open="music" hidden></button>
        <button type="button" class="wg wg-git glass" data-open="about" hidden></button>
        <button type="button" class="wg wg-disc glass" data-open="discord" data-arg="server" hidden></button>
      </div>
      <ul class="home" aria-label="Apps"></ul>
    </div>
    <header class="bar">
      <div class="isle glass"><button type="button" class="logo" aria-haspopup="dialog" aria-label="Search and apps">${LOGO}</button><b class="here">Desktop</b></div>
      <div class="isle glass"><button type="button" class="b-music" data-open="music" hidden></button><button type="button" class="b-me" data-open="discord" data-arg="me" aria-label="Discord"><img alt="" hidden><span class="dot"></span></button><button type="button" class="b-cc" aria-haspopup="dialog" aria-expanded="false"><span class="b-wx"></span><time></time></button></div>
    </header>
    <nav class="dock glass" aria-label="Dock"></nav>
    <div class="find panel glass" role="dialog" aria-label="Search and apps" hidden><label>${ic("search")}<input type="text" placeholder="Search apps, projects or the web" aria-label="Search apps, projects or the web" spellcheck="false" autocomplete="off"></label><div class="hits"></div></div>
    <div class="cc panel" role="dialog" aria-label="Control panel" hidden></div>
    <div class="ctx panel glass" role="menu" hidden></div>
    <div class="toasts" role="status" aria-live="polite"></div>
    <div class="lock" aria-hidden="true"><canvas></canvas><div class="lk-time"><b></b><span></span></div><div class="lk-me"><i></i><strong>ayka</strong></div></div>`;
  const $ = s => el.querySelector(s), desk = $(".desk"), wall = $(".wall"), lock = $(".lock"), find = $(".find"), cc = $(".cc"), ctx = $(".ctx"), dock = $(".dock"), home = $(".home");
  const small = () => el.clientWidth < 700;

  let grown = 1;                      // how much the page enlarges the whole desktop (main.js)
  function drawWall() {
    const k = Math.min((window.devicePixelRatio || 1) * grown, 2.5), w = Math.round(el.clientWidth * k), h = Math.round(el.clientHeight * k);
    if (!w || !h || (wall.width === w && wall.height === h)) return;
    wall.width = w; wall.height = h; paint(wall.getContext("2d"), w, h, 0);
    const c = lock.querySelector("canvas"); c.width = Math.min(w, 1280); c.height = Math.round(c.width * h / w); c.getContext("2d").drawImage(wall, 0, 0, c.width, c.height);
  }

  // ---------------------------------------------------------------- windows, dock
  const os = { open(n, arg) { const id = resolve(n); if (!id) return false; shut(); wm.open(byId[id], arg); return true; }, toast, copy, hooks, apps: APPS, byId };
  const wm = createWM(desk, { os, changed, empty: () => { if (!el.inert && !small()) $(".logo").focus({ preventScroll: true }); } });
  os.wm = wm;
  function changed(wins, active) {
    const a = APPS.filter(x => x.dock), b = APPS.filter(x => !x.dock && wins.has(x.id)), ids = a.concat(b).map(x => x.id + (x.thumb ? x.title : "")).join();
    if (dock.dataset.ids !== ids) {
      dock.dataset.ids = ids;
      const btn = x => `<button type="button" data-id="${x.id}">${x.thumb ? `<img src="${x.thumb}" alt="">` : appIcon(x.icon || x.id)}<span class="tip">${x.title}</span></button>`;
      dock.innerHTML = a.filter(x => x.dock === 1).map(btn).join("") + "<i></i>" + a.filter(x => x.dock === 2).map(btn).join("") + b.map(btn).join("");
    }
    dock.querySelectorAll("button").forEach(d => { const id = d.dataset.id, w = wins.get(id); d.classList.toggle("run", !!w); d.classList.toggle("on", active === id); d.setAttribute("aria-label", byId[id].title + (active === id ? ", active" : w ? ", open" : "")); });
    $(".here").textContent = active ? byId[active].title : "Desktop";
    el.classList.toggle("busy", !!active);
  }
  changed(new Map(), null);
  dock.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; shut(); if (wm.active === b.dataset.id) wm.minimise(b.dataset.id); else os.open(b.dataset.id); });
  home.innerHTML = APPS.filter(a => !a.hidden).map(a => `<li><button type="button" data-open="${a.id}">${appIcon(a.icon || a.id)}<span>${a.title}</span></button></li>`).join("");
  el.addEventListener("click", e => { const b = e.target.closest("[data-open]"); if (b) os.open(b.dataset.open, b.dataset.arg); });

  // ---------------------------------------------------------------- search: apps first, then projects, links, actions, the web
  const ACTIONS = [
    { name: "Copy my email", ico: "copy", run: () => copy(EMAIL, "Email address copied") },
    { name: "Back to the desk", ico: "desk", if: () => hooks.canLeave(), run: () => hooks.leave() },
    { name: "Replay the intro", ico: "replay", if: () => hooks.canLeave(), run: () => hooks.replay() },
    { name: "Lite mode on or off", ico: "bolt", run: () => hooks.setLite(!hooks.isLite()) }
  ];
  const input = find.querySelector("input"), hits = find.querySelector(".hits");
  let found = [], cur = 0;
  function search() {
    const q = input.value.trim(), s = q.toLowerCase(), has = t => t.toLowerCase().includes(s);
    if (!s) {
      found = []; hits.innerHTML = `<div class="apps">${APPS.filter(a => !a.hidden).map(a => `<button type="button" data-open="${a.id}">${appIcon(a.icon || a.id)}<span>${a.title}</span></button>`).join("")}</div>`;
      return;
    }
    found = [
      ...APPS.filter(a => !a.hidden && has(a.title + " " + a.id + " " + (a.words || ""))).map(a => ({ name: a.title, svg: appIcon(a.icon || a.id), sub: "App", run: () => os.open(a.id) })),
      ...projects().filter(p => has(p.name + " " + p.desc)).map(p => ({ name: p.name, ico: "code", sub: "Project", run: () => os.open("projects", p.name) })),
      ...links().filter(l => has(l.name)).map(l => ({ name: l.name, ico: "out", sub: l.label, run: () => window.open(l.url, "_blank", "noopener") })),
      ...ACTIONS.filter(a => has(a.name) && (!a.if || a.if())).map(a => ({ name: a.name, ico: a.ico, sub: "Action", run: a.run }))
    ];
    /* names that start with what was typed, then names that contain it, then everything else */
    const rank = f => { const n = f.name.toLowerCase(); return n.startsWith(s) ? 2 : n.includes(s) ? 1 : 0; };
    found = found.map((f, i) => [f, i]).sort((a, b) => rank(b[0]) - rank(a[0]) || a[1] - b[1]).map(x => x[0]).slice(0, 7);
    found.push({ name: `Search the web for “${q}”`, ico: "globe", sub: "Browser", run: () => os.open("browser", q) });
    cur = 0; mark();
  }
  function mark() { hits.innerHTML = `<div class="list">${found.map((f, i) => `<button type="button" data-n="${i}" class="${i === cur ? "cur" : ""}"><i>${f.svg || ic(f.ico)}</i><b>${esc(f.name)}</b><span>${esc(f.sub)}</span></button>`).join("")}</div>`; }
  input.addEventListener("input", search);
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") { if (found[cur]) { const f = found[cur]; shut(); f.run(); } else if (!input.value) shut(); }
    else if (found.length && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); cur = (cur + (e.key === "ArrowDown" ? 1 : -1) + found.length) % found.length; mark(); }
  });
  hits.addEventListener("click", e => { const b = e.target.closest("[data-n]"); if (b) { const f = found[+b.dataset.n]; shut(); f.run(); } });
  function openFind() { const o = find.hidden; shut(); if (!o) return; input.value = ""; search(); find.hidden = false; $(".logo").setAttribute("aria-expanded", "true"); if (!small()) input.focus({ preventScroll: true }); }
  $(".logo").onclick = openFind;

  // ---------------------------------------------------------------- control panel
  function drawCC() {
    const w = live.weather, p = live.push, v = live.visitors, lite = hooks.isLite(), pr = live.presence, u = pr && pr.discord_user;
    cc.innerHTML = `
      <button type="button" class="glass cc-me" data-open="discord" data-arg="me">${u ? `<img src="${esc(avatarUrl(u, 128))}" alt="">` : `<i>${ic("person")}</i>`}<span><b>${esc((u && (u.global_name || u.username)) || "ayka")}</b><small>${esc(pr ? doing(pr) : "Independent developer")}</small></span></button>
      <div class="glass cc-time"><strong>${parisTime()}</strong><p>${parisDate(null, true)} in Paris</p><p class="soft">${versusYou()}${asleep() ? ", so I'm probably asleep" : ""}</p>
        <dl>${w ? `<dt>Weather</dt><dd>${w.temp}°C, ${w.text.toLowerCase()}</dd>` : ""}${p ? `<dt>Last push</dt><dd><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a>, ${ago(p.at)}</dd>` : ""}${v ? `<dt>Visitors</dt><dd>${v.toLocaleString("en-GB")}</dd>` : ""}</dl></div>
      <div class="glass cc-vol"><button type="button" class="mute" aria-label="Mute">${ic(player.muted ? "mute" : "vol")}</button><input type="range" min="0" max="100" aria-label="Volume" value="${player.muted ? 0 : player.vol}" style="--p:${player.muted ? 0 : player.vol}%"></div>
      <div class="cc-row">
        <button type="button" class="glass" data-c="lite" role="switch" aria-checked="${lite}">${ic("bolt")}<span>Lite mode</span></button>
        <button type="button" class="glass" data-c="mail">${ic("copy")}<span>Copy email</span></button>
        ${hooks.canLeave() ? `<button type="button" class="glass" data-c="replay">${ic("replay")}<span>Replay intro</span></button><button type="button" class="glass" data-c="leave">${ic("desk")}<span>Back to the desk</span></button>` : `<button type="button" class="glass" data-open="settings">${ic("info")}<span>Settings</span></button>`}
      </div>`;
    const r = cc.querySelector("input"); r.oninput = () => { setVol(+r.value); r.style.setProperty("--p", r.value + "%"); }; cc.querySelector(".mute").onclick = () => { toggleMute(); drawCC(); };
  }
  cc.addEventListener("click", e => {
    const b = e.target.closest("[data-c]"); if (!b) return; const k = b.dataset.c; shut();
    if (k === "lite") hooks.setLite(!hooks.isLite()); if (k === "mail") copy(EMAIL, "Email address copied"); if (k === "leave") hooks.leave(); if (k === "replay") hooks.replay();
  });
  function openCC() { const o = cc.hidden; shut(); if (!o) return; drawCC(); cc.hidden = false; el.classList.add("cc-open"); $(".b-cc").setAttribute("aria-expanded", "true"); }
  $(".b-cc").onclick = openCC; $(".wg-time").onclick = openCC;

  // ---------------------------------------------------------------- bar and widgets
  function tick() {
    const t = parisTime(), w = live.weather;
    $(".b-cc time").textContent = parisDate() + "  " + t; $(".b-cc").setAttribute("aria-label", `${t} in Paris, ${versusYou()}. Control panel`);
    $(".lk-time b").textContent = t; $(".lk-time span").textContent = parisDate(null, true);
    $(".wg-time").innerHTML = `<strong>${t}</strong><span>${parisDate(null, true)}</span><small>${w ? sky(w) + w.temp + "°C in Paris" : "Paris"}</small>`;
  }
  tick(); setInterval(tick, 5000);
  on("weather", w => { $(".b-wx").innerHTML = sky(w) + w.temp + "°"; tick(); });
  function song() {
    const t = currentTrack(live.presence), b = $(".b-music"), g = $(".wg-music"); b.hidden = g.hidden = !t; if (!t) return;
    b.innerHTML = ic("note") + `<span>${esc(t.title)}</span>`; b.setAttribute("aria-label", `Now playing: ${t.title} by ${t.by}`);
    const k = t.title + t.by; if (g.dataset.k !== k) { g.dataset.k = k; g.innerHTML = `${t.art ? `<img src="${esc(t.art)}" alt="">` : `<i>${ic("note")}</i>`}<span><small>ayka is listening to</small><b>${esc(t.title)}</b><em>${esc(t.by)}</em></span><div class="line"><u></u></div>`; }
    if (t.start && t.end) g.querySelector("u").style.transform = `scaleX(${Math.max(0, Math.min(1, (Date.now() - t.start) / (t.end - t.start)))})`;
  }
  on("presence", p => {
    const u = p.discord_user || {}, st = p.discord_status || "offline", img = $(".b-me img");
    if (u.avatar) { const s = avatarUrl(u, 64); if (img.src !== s) img.src = s; img.hidden = false; $(".lk-me i").style.backgroundImage = `url("${avatarUrl(u, 128)}")`; }
    $(".b-me .dot").className = "dot " + st; $(".b-me").setAttribute("aria-label", `Discord, ${STATUS[st] || st}`); $(".b-me").title = doing(p);
    $(".lk-me strong").textContent = u.global_name || u.username || "ayka"; song();
  });
  setInterval(song, 1000);
  on("calendar", c => {
    const today = new Date().toISOString().slice(0, 10), l = c.filter(d => d.date <= today), first = new Date(l[0].date + "T12:00:00Z").getUTCDay(), cells = [...Array(first).fill(null), ...l].slice(-(7 * 20) - ((first + l.length) % 7 || 7) + 7);
    const g = $(".wg-git"); g.hidden = false; g.innerHTML = `<span><b>${l.reduce((s, d) => s + d.count, 0).toLocaleString("en-GB")}</b> GitHub contributions this year</span><div class="mini">${cells.map(d => `<i class="l${d ? d.level : 0}"></i>`).join("")}</div>`;
  });
  on("guild", s => { const g = $(".wg-disc"); g.hidden = false; g.innerHTML = `${s.icon ? `<img src="${esc(s.icon)}" alt="">` : `<i>${ic("chat")}</i>`}<span><b>${esc(s.name)}</b><em><u class="dot online"></u>${s.online.toLocaleString("en-GB")} online</em></span>`; });

  // ---------------------------------------------------------------- panels: one at a time
  function shut(back) {
    const was = !find.hidden ? $(".logo") : !cc.hidden ? $(".b-cc") : !ctx.hidden ? desk : null;
    find.hidden = cc.hidden = ctx.hidden = true; el.classList.remove("cc-open"); $(".logo").setAttribute("aria-expanded", "false"); $(".b-cc").setAttribute("aria-expanded", "false");
    if (was && back && was.focus) was.focus();
    return !!was;
  }
  el.addEventListener("pointerdown", e => { if (!e.target.closest(".panel, .logo, .b-cc, .wg-time")) shut(); });
  desk.addEventListener("contextmenu", e => {
    if (e.target.closest(".win")) return;
    e.preventDefault(); shut();
    ctx.innerHTML = [["find", "search", "Search"], ["terminal", "code", "Open terminal"], ["tidy", "min", "Show the desktop"], ...(hooks.canLeave() ? [["leave", "desk", "Back to the desk"]] : [])].map(([k, i, t]) => `<button type="button" role="menuitem" data-c="${k}">${ic(i)}${t}</button>`).join("");
    ctx.hidden = false;
    const o = el.getBoundingClientRect(); ctx.style.left = Math.min((e.clientX - o.left) / grown, el.clientWidth - ctx.offsetWidth - 8) + "px"; ctx.style.top = Math.min((e.clientY - o.top) / grown, el.clientHeight - ctx.offsetHeight - 8) + "px";
  });
  ctx.addEventListener("click", e => { const b = e.target.closest("[data-c]"); if (!b) return; shut(); const k = b.dataset.c; if (k === "find") openFind(); if (k === "terminal") os.open("terminal"); if (k === "tidy") wm.minimiseAll(); if (k === "leave") hooks.leave(); });

  // ---------------------------------------------------------------- toasts, clipboard
  function toast(txt, bad) { const d = document.createElement("div"); d.className = "toast" + (bad ? " bad" : ""); d.textContent = txt; $(".toasts").append(d); setTimeout(() => { d.classList.add("bye"); setTimeout(() => d.remove(), 250); }, 2600); }
  function copy(txt, ok) { const no = () => toast(txt, true); return navigator.clipboard ? navigator.clipboard.writeText(txt).then(() => toast(ok || "Copied"), no) : no(); }

  // ---------------------------------------------------------------- keyboard: 0 desk, 1-9 apps, T terminal, / search, Esc closes
  const typing = t => t && t.closest && !!t.closest("input, textarea, [contenteditable]");
  function key(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openFind(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.key === "Escape") {
      if (shut(true)) return;
      if (typing(e.target) && !e.target.closest(".win-terminal")) { e.target.blur(); return; }
      if (!wm.closeActive()) hooks.leave();
      return;
    }
    if (typing(e.target) || e.repeat) return;
    const k = e.key.toLowerCase(), app = APPS.find(a => a.key === k);
    if (app) { e.preventDefault(); os.open(app.id); }
    else if (k === "/") { e.preventDefault(); openFind(); }
    else if (k === "0") { if (hooks.canLeave()) hooks.leave(); else wm.minimiseAll(); }
    else if (k === "r" && hooks.canLeave()) hooks.replay();
  }

  return Object.assign(os, { el, key, resize(k) { grown = k || 1; drawWall(); wm.relayout(); }, locked: true, lock() { this.locked = true; lock.classList.remove("open"); }, unlock() { this.locked = false; lock.classList.add("open"); } });
}
