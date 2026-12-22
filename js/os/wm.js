/* Window manager: open, focus, move, resize, snap, maximise, minimise, close. Mouse, touch and keyboard. */
import { appIcon, ic } from "./icons.js";

export const BAR = 48;                       // height of the taskbar
const MIN_W = 300, MIN_H = 200;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("lite");

export function createWM(desk, hooks) {
  const wins = new Map();
  let top = 10, active = null, count = 0;
  const ghost = document.createElement("div"); ghost.className = "snap-ghost"; ghost.hidden = true; desk.append(ghost);

  const area = () => ({ w: desk.clientWidth, h: desk.clientHeight - BAR });
  const small = () => desk.clientWidth < 700;
  const changed = () => hooks.changed(wins, active);

  function place(w) {
    const a = area(), s = w.el.style;
    let r;
    if (w.max || small()) r = { x: 0, y: 0, w: a.w, h: a.h };
    else if (w.snap) r = { x: w.snap === "right" ? Math.ceil(a.w / 2) : 0, y: 0, w: Math.floor(a.w / 2), h: a.h };
    else {
      w.w = Math.max(MIN_W, Math.min(w.w, a.w)); w.h = Math.max(MIN_H, Math.min(w.h, a.h));
      w.x = Math.max(80 - w.w, Math.min(w.x, a.w - 80)); w.y = Math.max(0, Math.min(w.y, a.h - 40));
      r = w;
    }
    s.left = Math.round(r.x) + "px"; s.top = Math.round(r.y) + "px"; s.width = Math.round(r.w) + "px"; s.height = Math.round(r.h) + "px";
    const full = w.max || small();
    w.el.classList.toggle("full", full); w.el.classList.toggle("snapped", !full && !!w.snap);
    const b = w.el.querySelector(".c-max");
    b.innerHTML = ic(full ? "restore" : "max"); b.setAttribute("aria-label", full ? "Restore" : "Maximise"); b.hidden = small();
  }

  function focus(id, quiet) {
    const w = wins.get(id); if (!w) return;
    if (w.min) { w.min = false; w.el.hidden = false; anim(w, [{ opacity: 0, transform: "translateY(24px) scale(.94)" }, { opacity: 1, transform: "none" }], 170); if (w.app.shown) w.app.shown(w.body); }
    w.el.style.zIndex = ++top; active = id;
    wins.forEach((o, k) => o.el.classList.toggle("active", k === id));
    if (!quiet && !w.el.contains(document.activeElement)) (w.el.querySelector("[data-autofocus]") || w.el).focus({ preventScroll: true });
    changed();
  }
  function anim(w, frames, ms, done) {
    if (calm() || !w.el.animate) { if (done) done(); return; }
    const a = w.el.animate(frames, { duration: ms, easing: "cubic-bezier(.2,.8,.2,1)" });
    if (done) a.onfinish = done;
  }
  /* the highest window left, or the desktop */
  function next() {
    let best = null;
    wins.forEach((w, k) => { if (!w.min && (!best || +w.el.style.zIndex > +wins.get(best).el.style.zIndex)) best = k; });
    active = null;
    if (best) focus(best); else { wins.forEach(o => o.el.classList.remove("active")); changed(); hooks.empty(); }
  }

  function open(app, arg) {
    if (wins.has(app.id)) { focus(app.id); if (app.receive) app.receive(wins.get(app.id).body, arg); return; }
    const a = area(), el = document.createElement("section");
    const w = { app, el, max: false, snap: null, min: false, w: Math.min(app.w, a.w - 40), h: Math.min(app.h, a.h - 28) };
    const n = count++ % 5;
    w.x = Math.max(0, Math.min(a.w - w.w, (a.w - w.w) / 2 + (n - 1) * 26)); w.y = Math.max(0, Math.min(a.h - w.h, (a.h - w.h) / 2 - 6 + (n - 1) * 22));
    el.className = "win win-" + app.id; el.tabIndex = -1;
    el.setAttribute("role", "dialog"); el.setAttribute("aria-label", app.title);
    el.innerHTML = `<header class="tbar" tabindex="0" role="group" aria-label="${app.title} title bar. Arrow keys move the window, Shift and arrows resize it."><span class="t-ico">${appIcon(app.id)}</span><h2>${app.title}</h2>
      <div class="ctl"><button type="button" class="c-min" aria-label="Minimise">${ic("min")}</button><button type="button" class="c-max" aria-label="Maximise"></button><button type="button" class="c-close" aria-label="Close">${ic("close")}</button></div></header>
      <div class="wbody"></div>${["n", "s", "e", "w", "ne", "nw", "se", "sw"].map(d => `<i class="rz rz-${d}" data-d="${d}"></i>`).join("")}`;
    w.body = el.querySelector(".wbody");
    wins.set(app.id, w); desk.append(el); place(w);
    app.mount(w.body, arg, hooks.os);
    wire(w);
    focus(app.id);
    anim(w, [{ opacity: 0, transform: "scale(.95) translateY(8px)" }, { opacity: 1, transform: "none" }], 180);
  }
  function close(id) {
    const w = wins.get(id); if (!w) return;
    wins.delete(id);
    if (w.app.unmount) w.app.unmount(w.body);
    anim(w, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.96)" }], 120, () => w.el.remove());
    if (active === id) next(); else changed();
  }
  function minimise(id) {
    const w = wins.get(id); if (!w || w.min) return;
    w.min = true;
    anim(w, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(40px) scale(.9)" }], 150, () => { if (w.min) w.el.hidden = true; });
    if (active === id) next(); else changed();
  }
  function toggleMax(id) { const w = wins.get(id); if (!w || small()) return; if (w.snap) { w.snap = null; w.max = true; } else w.max = !w.max; place(w); }

  function wire(w) {
    const id = w.app.id, bar = w.el.querySelector(".tbar");
    w.el.addEventListener("pointerdown", () => { if (active !== id) focus(id, true); }, true);
    w.el.addEventListener("focusin", () => { if (active !== id && wins.has(id)) focus(id, true); });
    w.el.querySelector(".c-min").onclick = () => minimise(id);
    w.el.querySelector(".c-max").onclick = () => toggleMax(id);
    w.el.querySelector(".c-close").onclick = () => close(id);
    bar.addEventListener("dblclick", e => { if (!e.target.closest(".ctl")) toggleMax(id); });

    // ---- move
    bar.addEventListener("pointerdown", e => {
      if (e.button || e.target.closest(".ctl") || small()) return;
      const o = desk.getBoundingClientRect(); let sx = e.clientX, sy = e.clientY, x0 = w.x, y0 = w.y, moving = false, snap = null;
      bar.setPointerCapture(e.pointerId);
      const move = ev => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moving) {
          if (Math.abs(dx) + Math.abs(dy) < 5) return;
          moving = true; w.el.classList.add("moving");
          if (w.max || w.snap) {                     // pulled off an edge: back to its own size, under the pointer
            const r = w.el.getBoundingClientRect(), k = (ev.clientX - r.left) / r.width;
            w.max = false; w.snap = null; x0 = ev.clientX - o.left - w.w * k; y0 = ev.clientY - o.top - 18; sx = ev.clientX; sy = ev.clientY;
            w.x = x0; w.y = y0; place(w); return;
          }
        }
        w.x = x0 + ev.clientX - sx; w.y = Math.max(0, y0 + ev.clientY - sy); place(w);
        const px = ev.clientX - o.left, py = ev.clientY - o.top, a = area();
        snap = py < 6 ? "max" : px < 10 ? "left" : px > a.w - 10 ? "right" : null;
        ghost.hidden = !snap;
        if (snap) Object.assign(ghost.style, { left: snap === "right" ? "50%" : "0", width: snap === "max" ? "100%" : "50%", height: a.h + "px", zIndex: top });
      };
      const up = () => {
        bar.removeEventListener("pointermove", move); bar.removeEventListener("pointerup", up); bar.removeEventListener("pointercancel", up);
        w.el.classList.remove("moving"); ghost.hidden = true;
        if (snap) { w.x = x0; w.y = y0; if (snap === "max") w.max = true; else w.snap = snap; place(w); }
      };
      bar.addEventListener("pointermove", move); bar.addEventListener("pointerup", up); bar.addEventListener("pointercancel", up);
    });
    bar.addEventListener("keydown", e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.target !== bar || small()) return;
      if (e.key === "Enter") { e.preventDefault(); toggleMax(id); return; }
      if (!d) return;
      e.preventDefault(); e.stopPropagation();
      const r = w.el, was = w.max || w.snap;
      if (was) { w.max = false; w.snap = null; }
      if (e.shiftKey) { w.w = r.offsetWidth + d[0] * 24; w.h = r.offsetHeight + d[1] * 24; if (was) { w.x = r.offsetLeft; w.y = r.offsetTop; } } else { w.x += d[0] * 24; w.y += d[1] * 24; }
      place(w);
    });

    // ---- resize
    w.el.querySelectorAll(".rz").forEach(h => h.addEventListener("pointerdown", e => {
      if (e.button) return;
      e.preventDefault(); h.setPointerCapture(e.pointerId);
      const d = h.dataset.d, s = { x: w.el.offsetLeft, y: w.el.offsetTop, w: w.el.offsetWidth, h: w.el.offsetHeight }, sx = e.clientX, sy = e.clientY;
      w.snap = null; w.max = false; w.el.classList.add("moving");
      const move = ev => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        w.x = s.x; w.y = s.y; w.w = s.w; w.h = s.h;
        if (d.includes("e")) w.w = Math.max(MIN_W, s.w + dx);
        if (d.includes("s")) w.h = Math.max(MIN_H, s.h + dy);
        if (d.includes("w")) { w.w = Math.max(MIN_W, s.w - dx); w.x = s.x + s.w - w.w; }
        if (d.includes("n")) { w.h = Math.max(MIN_H, Math.min(s.y + s.h, s.h - dy)); w.y = s.y + s.h - w.h; }
        place(w);
      };
      const up = () => { h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); w.el.classList.remove("moving"); };
      h.addEventListener("pointermove", move); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
    }));
  }

  return {
    open, close, focus, minimise, toggleMax,
    get active() { return active; },
    isOpen: id => wins.has(id),
    closeActive() { if (!active) return false; close(active); return true; },
    minimiseAll() { [...wins.keys()].forEach(minimise); },
    relayout() { wins.forEach(place); }
  };
}
