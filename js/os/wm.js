/* Window manager: open, focus, move, resize, snap, maximise, minimise, close. Mouse, touch and keyboard. */
import { ic } from "./icons.js";

export const TOP = 42, DOCK = 74;             // kept free for the bar and the dock
const MIN_W = 300, MIN_H = 200;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("lite");

export function createWM(desk, hooks) {
  const wins = new Map();
  let top = 10, active = null, count = 0;
  const ghost = document.createElement("div"); ghost.className = "snap-ghost"; ghost.hidden = true; desk.append(ghost);

  const area = () => { const s = small(); return { w: desk.clientWidth, y: s ? 40 : TOP, h: desk.clientHeight - (s ? 40 : TOP + DOCK) }; };
  const small = () => desk.clientWidth < 700;
  /* the desktop can be scaled as a whole: pointer pixels -> desktop pixels */
  const zoom = () => desk.getBoundingClientRect().width / desk.offsetWidth || 1;
  const changed = () => hooks.changed(wins, active);

  function place(w) {
    const a = area(), s = w.el.style;
    let r;
    if (small()) r = { x: 0, y: a.y, w: a.w, h: a.h };
    else if (w.max) r = { x: 8, y: a.y, w: a.w - 16, h: a.h };
    else if (w.snap) r = { x: w.snap === "right" ? Math.ceil(a.w / 2) + 4 : 8, y: a.y, w: Math.floor(a.w / 2) - 12, h: a.h };
    else {
      w.w = Math.max(MIN_W, Math.min(w.w, a.w)); w.h = Math.max(MIN_H, Math.min(w.h, a.h + DOCK - 10));
      w.x = Math.max(80 - w.w, Math.min(w.x, a.w - 80)); w.y = Math.max(a.y, Math.min(w.y, desk.clientHeight - DOCK - 30));
      r = w;
    }
    s.left = Math.round(r.x) + "px"; s.top = Math.round(r.y) + "px"; s.width = Math.round(r.w) + "px"; s.height = Math.round(r.h) + "px";
    const full = w.max;
    w.el.classList.toggle("full", full); w.el.classList.toggle("phone", small());
    const b = w.el.querySelector(".c-max");
    b.innerHTML = ic(full ? "restore" : "max"); b.setAttribute("aria-label", full ? "Restore" : "Maximise"); b.hidden = small();
  }

  function focus(id, quiet) {
    const w = wins.get(id); if (!w) return;
    if (w.min) { w.min = false; w.el.hidden = false; anim(w, [{ opacity: 0, transform: "translateY(40px) scale(.92)" }, { opacity: 1, transform: "none" }], 170); if (w.app.shown) w.app.shown(w.body); }
    w.el.style.zIndex = ++top; active = id;
    wins.forEach((o, k) => { const on = k === id; if (o.app.wake && o.on !== on) o.app.wake(on, o.body); o.on = on; o.el.classList.toggle("active", on); });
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
    if (best) focus(best); else { wins.forEach(o => { o.on = false; o.el.classList.remove("active"); }); changed(); hooks.empty(); }
  }

  function open(app, arg) {
    if (wins.has(app.id)) { focus(app.id); if (app.receive) { app.receive(wins.get(app.id).body, arg); changed(); } return; }
    const a = area(), el = document.createElement("section");
    const w = { app, el, max: false, snap: null, min: false, w: Math.min(app.w, a.w - 40), h: Math.min(app.h, a.h - 6) };
    const n = count++ % 5, free = a.w > 980 && w.w <= a.w - 276 ? a.w - 256 : a.w;      // beside the widgets when there is room
    w.x = Math.max(8, Math.min(free - w.w - 8, (free - w.w) / 2 + (n - 2) * 28)); w.y = a.y + Math.max(0, Math.min(a.h - w.h, (a.h - w.h) / 2 + (n - 2) * 20));
    el.className = "win win-" + app.id + (app.side ? " has-side" : ""); el.tabIndex = -1;
    el.setAttribute("role", "dialog"); el.setAttribute("aria-label", app.title);
    el.innerHTML = `<div class="wbody"></div>
      <header class="tbar" tabindex="0" role="group" aria-label="${app.title} title bar. Arrow keys move the window, Shift and arrows resize it.">
      <div class="ctl"><button type="button" class="c-close" aria-label="Close">${ic("close")}</button><button type="button" class="c-min" aria-label="Minimise">${ic("min")}</button><button type="button" class="c-max" aria-label="Maximise"></button></div><h2>${app.bare ? "" : app.title}</h2></header>
      ${["n", "s", "e", "w", "ne", "nw", "se", "sw"].map(d => `<i class="rz rz-${d}" data-d="${d}"></i>`).join("")}`;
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
    if (w.app.wake) { w.app.wake(false, w.body); w.on = false; }
    anim(w, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(70px) scale(.8)" }], 190, () => { if (w.min) w.el.hidden = true; });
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
    /* the title bar, or any empty bit of a toolbar marked data-drag */
    const grip = t => t.closest(".tbar, [data-drag]") && !t.closest("button, input, a, select, textarea");
    w.el.addEventListener("dblclick", e => { if (grip(e.target)) toggleMax(id); });

    // ---- move
    w.el.addEventListener("pointerdown", e => {
      if (e.button || !grip(e.target) || small()) return;
      const o = desk.getBoundingClientRect(), z = zoom(); let sx = e.clientX, sy = e.clientY, x0 = w.x, y0 = w.y, moving = false, snap = null;
      const move = ev => {
        const dx = ev.clientX - sx, dy = ev.clientY - sy;
        if (!moving) {
          if (Math.abs(dx) + Math.abs(dy) < 5) return;
          moving = true; w.el.setPointerCapture(e.pointerId);      // only now: a captured pointer would steal the double click
          w.el.classList.add("moving"); desk.classList.add("dragging");
          if (w.max || w.snap) {                     // pulled off an edge: back to its own size, under the pointer
            const r = w.el.getBoundingClientRect(), k = (ev.clientX - r.left) / r.width;
            w.max = false; w.snap = null; x0 = (ev.clientX - o.left) / z - w.w * k; y0 = (ev.clientY - o.top) / z - 18; sx = ev.clientX; sy = ev.clientY;
            w.x = x0; w.y = y0; place(w); return;
          }
        }
        w.x = x0 + (ev.clientX - sx) / z; w.y = y0 + (ev.clientY - sy) / z; place(w);
        const px = (ev.clientX - o.left) / z, py = (ev.clientY - o.top) / z, a = area();
        snap = py < a.y - 14 ? "max" : px < 10 ? "left" : px > a.w - 10 ? "right" : null;
        ghost.hidden = !snap;
        if (snap) Object.assign(ghost.style, { left: snap === "right" ? "calc(50% + 4px)" : "8px", width: snap === "max" ? "calc(100% - 16px)" : "calc(50% - 12px)", top: a.y + "px", height: a.h + "px", zIndex: top });
      };
      const up = () => {
        w.el.removeEventListener("pointermove", move); w.el.removeEventListener("pointerup", up); w.el.removeEventListener("pointercancel", up); desk.classList.remove("dragging");
        w.el.classList.remove("moving"); ghost.hidden = true;
        if (snap) { w.x = x0; w.y = y0; if (snap === "max") w.max = true; else w.snap = snap; place(w); }
      };
      w.el.addEventListener("pointermove", move); w.el.addEventListener("pointerup", up); w.el.addEventListener("pointercancel", up);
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
      const d = h.dataset.d, s = { x: w.el.offsetLeft, y: w.el.offsetTop, w: w.el.offsetWidth, h: w.el.offsetHeight }, sx = e.clientX, sy = e.clientY, z = zoom();
      w.snap = null; w.max = false; w.el.classList.add("moving"); desk.classList.add("dragging");
      const move = ev => {
        const dx = (ev.clientX - sx) / z, dy = (ev.clientY - sy) / z;
        w.x = s.x; w.y = s.y; w.w = s.w; w.h = s.h;
        if (d.includes("e")) w.w = Math.max(MIN_W, s.w + dx);
        if (d.includes("s")) w.h = Math.max(MIN_H, s.h + dy);
        if (d.includes("w")) { w.w = Math.max(MIN_W, s.w - dx); w.x = s.x + s.w - w.w; }
        if (d.includes("n")) { w.h = Math.max(MIN_H, Math.min(s.y + s.h, s.h - dy)); w.y = s.y + s.h - w.h; }
        place(w);
      };
      const up = () => { h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up); w.el.classList.remove("moving"); desk.classList.remove("dragging"); };
      h.addEventListener("pointermove", move); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
    }));
  }

  /* a click inside an embedded page never reaches us, but the page loses focus to it: raise that window */
  addEventListener("blur", () => setTimeout(() => { const f = document.activeElement, w = f && f.tagName === "IFRAME" && f.closest(".win"); if (w) wins.forEach((o, k) => { if (o.el === w && k !== active) focus(k, true); }); }, 0));

  return {
    open, close, focus, minimise, toggleMax,
    get active() { return active; },
    isOpen: id => wins.has(id),
    closeActive() { if (!active) return false; close(active); return true; },
    minimiseAll() { [...wins.keys()].forEach(minimise); },
    relayout() { wins.forEach(place); }
  };
}
