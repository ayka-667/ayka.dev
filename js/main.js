/* Front door. The small script in <head> already chose between the 3D setup and going straight in
   (phones, lite mode, no WebGL, direct link to a section); this file runs the setup. */
const root = document.documentElement, $ = id => document.getElementById(id);
const setup = $("setup"), door = $("screen-btn"), log = $("boot-log"), bar = $("boot-bar"), back = $("to-setup");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

let scene = null, loading = null, open = false, gone = false;

/* ---------- waiting screen ---------- */
const lines = [];
function step(label, k) {
  if (lines.length) lines[lines.length - 1].ok = true;
  if (k < 1) lines.push({ label, ok: false });
  log.replaceChildren(...lines.map(l => {
    const d = document.createElement("div"), b = document.createElement("b"), i = document.createElement("i");
    b.textContent = l.ok ? "[ ok ] " : "[ .. ] "; i.textContent = l.label;
    d.append(b, i); return d;
  }));
  bar.firstElementChild.style.transform = "scaleX(" + k + ")";
  bar.setAttribute("aria-valuenow", Math.round(k * 100));
}

function load() {
  if (loading) return loading;
  step("ayka@dev, 3d setup", .05);
  loading = import("./setup/scene.js")
    .then(m => m.createScene({
      canvas: $("setup-cv"), still, step, aborted: () => gone,
      rect: r => { door.style.width = r.w + "px"; door.style.height = r.h + "px"; door.style.transform = `translate(${r.x}px,${r.y}px)`; }
    }))
    .then(s => { scene = window.aykaScene = s; setup.classList.add("ready"); return s; });
  return loading;
}

/* ---------- in and out ---------- */
function tell(v) { dispatchEvent(new CustomEvent("ayka-setup", { detail: v })); }

function show() {
  open = true; gone = false;
  root.dataset.view = "setup";
  setup.classList.remove("leaving");
  tell(true);
  load().then(s => { if (open) { s.resize(); s.start(); } }, fail);
}
function enter() {
  if (!open) return;
  open = false;
  gone = !scene;                  // still loading: give up, it starts again if the visitor comes back
  if (gone) { loading = null; lines.length = 0; }
  const leave = () => {
    if (open) return;
    if (scene) scene.stop();
    root.dataset.view = "site";
    tell(false);
  };
  if (still || !scene) return leave();
  setup.classList.add("leaving");
  setTimeout(leave, 360);
}
/* no 3D after all (driver, memory, network): the site works without it */
function fail(e) {
  if (e && e.message === "aborted") return;
  console.warn("3D setup unavailable:", e);
  loading = null; back.hidden = true;
  if (open) { open = false; root.dataset.view = "site"; tell(false); }
}

/* ---------- pointer: look around, click the screen ---------- */
let from = null, moved = 0;
setup.addEventListener("pointermove", e => {
  if (!scene) return;
  scene.point(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  if (!from) return;
  const dx = e.clientX - from.x, dy = e.clientY - from.y;
  moved += Math.abs(dx) + Math.abs(dy); from = { x: e.clientX, y: e.clientY };
  if (moved > 6) { setup.classList.add("dragging"); scene.drag(dx, dy); }
});
setup.addEventListener("pointerdown", e => { if (e.button === 0) { from = { x: e.clientX, y: e.clientY }; moved = 0; if (scene) scene.press(1); } });
const release = () => { from = null; setup.classList.remove("dragging"); if (scene) scene.press(0); };
addEventListener("pointerup", release); addEventListener("pointercancel", release);

door.addEventListener("click", e => { if (e.detail === 0 || moved <= 6) enter(); });
door.addEventListener("pointerenter", () => scene && scene.hover(true));
door.addEventListener("pointerleave", () => scene && scene.hover(false));
door.addEventListener("focus", () => scene && door.matches(":focus-visible") && scene.hover(true));
door.addEventListener("blur", () => scene && scene.hover(false));
$("su-skip").addEventListener("click", enter);
back.addEventListener("click", show);

/* ---------- keyboard ---------- */
const ARROWS = { ArrowLeft: [-40, 0], ArrowRight: [40, 0], ArrowUp: [0, 30], ArrowDown: [0, -30] };
addEventListener("keydown", e => {
  if (!open || !$("game").hidden) return;
  e.stopPropagation();                       // the page underneath has its own shortcuts
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const onButton = e.target.closest && e.target.closest("button");
  if (e.key === "Escape" || (e.key === "Enter" && !onButton)) { e.preventDefault(); enter(); }
  else if (ARROWS[e.key] && scene) { e.preventDefault(); scene.drag(...ARROWS[e.key]); }
  else if (e.key === "Home" && scene) scene.recentre();
}, true);
for (const t of ["wheel", "touchstart", "touchmove", "touchend"])
  addEventListener(t, e => { if (open && $("game").hidden) e.stopPropagation(); }, { capture: true, passive: true });

/* ---------- nothing to draw when nobody is looking ---------- */
const wake = () => { if (!scene || !open) return; document.hidden || !$("game").hidden ? scene.stop() : scene.start(); };
document.addEventListener("visibilitychange", wake);
addEventListener("ayka-game", () => setTimeout(wake, 0));
addEventListener("resize", () => { if (scene && open) scene.resize(); });
$("setup-cv").addEventListener("webglcontextlost", e => { e.preventDefault(); scene = null; fail(new Error("context lost")); });

back.hidden = root.dataset.can3d !== "1";
if (root.dataset.view === "setup") show();
