/* Front door. The small script in <head> already chose between the 3D desk and the plain desktop.
   data-view: "setup" sitting back, the whole desk     "screen" leaning in on the monitor     "os" no 3D */
import { createOS, resolve } from "./os/shell.js";
import { startLive } from "./os/live.js";

const root = document.documentElement, $ = id => document.getElementById(id);
const setup = $("setup"), osEl = $("os"), door = $("screen-btn"), bubble = $("bubble"), hint = $("su-hint"), bar = $("boot-bar"), log = $("boot-log");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
/* a game has the keyboard */
const playing = () => !!(window.AykaArcade && window.AykaArcade.busy());
const view = v => { if (v) { root.dataset.view = v; osEl.inert = v === "setup"; } return root.dataset.view; };

let scene = null, loading = null, wanted = false, coming = "";
let webgl = root.dataset.webgl === "1", lite = root.classList.contains("lite");

const os = createOS(osEl, {
  canLeave: () => webgl && !lite,
  leave: () => { if (view() === "screen") sitBack(); else if (view() === "os" && webgl && !lite) arrive(); },
  replay: () => { if (!webgl || lite) return; os.lock(); hint.textContent = ""; if (view() === "os") arrive(); else sitBack(true); },
  isLite: () => lite,
  setLite
});

// ------------------------------------------------------------------ how big the desktop is on the page
/* leaning in, the monitor fills most of the window but not all of it: its frame and the room stay in sight */
function size() {
  const vw = innerWidth, vh = innerHeight, r = 1920 / 1080;
  let h = Math.min(vh * .87, vw * .93 / r);
  h = Math.round(h); h -= (vh - h) % 2;
  let w = Math.round(h * r); w -= (vw - w) % 2;            // even margins: the text lands on whole pixels
  return { w, h };
}
/* on a big screen the whole desktop grows: it is laid out for about 880 pixels of height, then scaled up */
let grown = 1;
function grow(w, h) { const k = Math.min(h / 880, w / 1240); return k < 1.08 ? 1 : Math.min(2.5, Math.round(k * 20) / 20); }
function fit() {
  const s = view() === "os" ? { w: innerWidth, h: innerHeight } : size();
  grown = grow(s.w, s.h); osEl.style.setProperty("--k", grown);
  if (view() === "os") osEl.style.width = osEl.style.height = osEl.style.transform = "";
  else { osEl.style.width = s.w / grown + "px"; osEl.style.height = s.h / grown + "px"; }
  os.resize(grown);
}
function place(matrix, r, top, lean) {
  if (view() === "os") return;
  const s = size();
  osEl.style.transform = (matrix || `translate(${(innerWidth - s.w) / 2}px,${(innerHeight - s.h) / 2}px)`) + (grown === 1 ? "" : ` scale(${grown})`);
  osEl.style.opacity = scene ? Math.min(1, scene.power * 1.4) : 1;       // the panel lights up with the others
  if (view() === "screen" && coming && lean > .84) {        // close enough: the lock screen slides away, then the first window opens
    os.unlock();
    if (lean === 1) { const first = coming === "first"; coming = ""; if (first && !os.wm.active) os.open("about"); }
  }
  if (view() !== "setup") return;
  door.style.width = r.w + "px"; door.style.height = r.h + "px"; door.style.transform = `translate(${r.x}px,${r.y}px)`;
  bubble.style.transform = `translate(${top.x}px,${top.y - 16}px)`;
  bubble.style.opacity = Math.max(0, 1 - lean * 5);
}

// ------------------------------------------------------------------ the 3D desk
function step(label, k) { log.textContent = label; bar.firstElementChild.style.transform = `scaleX(${k})`; bar.setAttribute("aria-valuenow", Math.round(k * 100)); }
function load() {
  if (loading) return loading;
  step("Getting the room ready", .06);
  return loading = import("./setup/scene.js")
    .then(m => Promise.race([document.fonts ? Promise.all(['600 40px Geist', '400 17px "Geist Mono"'].map(f => document.fonts.load(f))) : 0, new Promise(r => setTimeout(r, 900))]).then(() => m))
    .then(m => m.createScene({ canvas: $("setup-cv"), still, left: setup.dataset.left, right: setup.dataset.right, size, place, step, aborted: () => !wanted }))
    .then(s => { scene = window.aykaScene = s; setup.classList.add("ready"); return s; });
}
function arrive() {
  wanted = true; view("setup"); fit(); say();
  load().then(s => { if (!wanted) return; s.resize(); s.focus(false); s.replay(); s.start(); }, fail);
}
function say() {
  bubble.firstElementChild.textContent = os.locked ? "Click to log in" : "Click to go back in";
  door.setAttribute("aria-label", bubble.firstElementChild.textContent + ": ayka's desktop");
  hint.textContent = "Drag to look around";
}
/* click on the monitor: lean in, and the lock screen slides away once we are close */
function leanIn(straight) {                 // straight: an app is about to open, no welcome
  if (view() !== "setup" || !scene) return;
  coming = straight ? "" : os.locked ? "first" : "again";
  if (straight) os.unlock();
  view("screen"); hint.textContent = "Click outside the screen to sit back";
  scene.focus(true);
}
function sitBack(again) {
  if (view() !== "screen") return;
  if (document.activeElement) document.activeElement.blur();
  coming = ""; view("setup"); say(); scene.focus(false);
  if (again) scene.replay();
}
/* the desktop on the whole page: phones, lite mode, no WebGL, or "Skip 3D" */
function plain() {
  wanted = false;
  if (scene) scene.stop(); else { loading = null; }
  view("os"); fit(); os.unlock();
}
function fail(e) {                         // driver, memory, network: the desktop works without the room
  if (e && e.message === "aborted") return;
  console.warn("3D desk unavailable:", e);
  scene = null; loading = null; webgl = false; plain();
}
function setLite(v) {
  lite = v;
  try { localStorage.setItem("ayka-lite", v === (root.dataset.auto === "1") ? "" : v ? "1" : "0"); } catch (e) {}
  root.classList.toggle("lite", v);
  dispatchEvent(new CustomEvent("ayka-lite"));
  if (v && view() !== "os") plain();
  os.toast(v ? "Lite mode is on" : "Lite mode is off");
}

// ------------------------------------------------------------------ pointer
let from = null, moved = 0;
addEventListener("pointermove", e => {
  if (!scene || view() === "os") return;
  scene.point(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  if (!from) return;
  const dx = e.clientX - from.x, dy = e.clientY - from.y;
  moved += Math.abs(dx) + Math.abs(dy); from = { x: e.clientX, y: e.clientY };
  if (moved > 6) { setup.classList.add("dragging"); scene.drag(dx, dy); }
});
const grab = e => { if (e.button || view() !== "setup") return; from = { x: e.clientX, y: e.clientY }; moved = 0; };
setup.addEventListener("pointerdown", grab); door.addEventListener("pointerdown", grab);
addEventListener("pointerdown", () => scene && scene.press(1));
const drop = () => { from = null; setup.classList.remove("dragging"); if (scene) scene.press(0); };
addEventListener("pointerup", drop); addEventListener("pointercancel", drop);

door.addEventListener("click", e => { if (e.detail === 0 || moved <= 6) leanIn(); });
for (const t of ["pointerenter", "focus"]) door.addEventListener(t, () => bubble.classList.add("hot"));
for (const t of ["pointerleave", "blur"]) door.addEventListener(t, () => bubble.classList.remove("hot"));
setup.addEventListener("click", e => { if (view() === "screen" && !e.target.closest("button")) sitBack(); });
$("su-skip").addEventListener("click", plain);

// ------------------------------------------------------------------ keyboard
const ARROWS = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, 30], ArrowDown: [0, -30] };
addEventListener("keydown", e => {
  if (playing()) return;
  if (view() !== "setup") return os.key(e);
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const onButton = e.target.closest && e.target.closest("button");
  if (!scene) { if (e.key === "Escape") plain(); return; }
  if (e.key === "Enter" && !onButton) { e.preventDefault(); leanIn(); }
  else if (/^[1-9t\/]$/i.test(e.key)) { leanIn(true); os.key(e); }
  else if (ARROWS[e.key]) { e.preventDefault(); scene.drag(...ARROWS[e.key]); }
  else if (e.key === "Home") scene.recentre();
  else if (e.key.toLowerCase() === "r" && !still) { os.lock(); say(); scene.replay(); }
});

// ------------------------------------------------------------------ housekeeping
const wake = () => { if (scene && view() !== "os") document.hidden || playing() && $("game").parentNode === document.body ? scene.stop() : scene.start(); };
document.addEventListener("visibilitychange", wake);
addEventListener("ayka-game", () => setTimeout(wake, 0));
addEventListener("resize", () => { fit(); if (scene && view() !== "os") scene.resize(); });
$("setup-cv").addEventListener("webglcontextlost", e => { e.preventDefault(); if (scene) scene.stop(); fail(new Error("context lost")); });
addEventListener("hashchange", () => { const id = resolve(location.hash.slice(1)); if (id) { if (view() === "setup") leanIn(true); os.unlock(); os.open(id); } });

startLive();
if (view() === "setup") arrive();
else { plain(); const id = resolve(location.hash.slice(1)); if (id) os.open(id); else if (innerWidth >= 700) os.open("about"); }
