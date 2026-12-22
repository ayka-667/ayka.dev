import { on, live } from "../live.js";
import { paint, WALLPAPERS } from "../wallpaper.js";
import { ic } from "../icons.js";
let off = [], stop = null;
export default {
  id: "settings", title: "Settings", w: 620, h: 520, desk: true, words: "lite mode background wallpaper shortcuts keyboard performance about intro",
  mount(el, arg, os) {
    el.innerHTML = `<div class="set">
      <section><h3>Background</h3><div class="walls" role="radiogroup" aria-label="Background">${Object.entries(WALLPAPERS).map(([k, n]) => `<button type="button" role="radio" data-w="${k}"><canvas width="320" height="180"></canvas>${n}</button>`).join("")}</div></section>
      <section class="line"><div><h3>Lite mode</h3><p>Turns off the 3D desk, blur and animations. Good for older machines and small batteries.</p></div><button type="button" class="sw lite" role="switch" aria-label="Lite mode"></button></section>
      <section class="line intro"><div><h3>Intro</h3><p>Go back to the desk and arrive again.</p></div><button type="button" class="btn rp">${ic("replay")}Replay intro</button></section>
      <section class="kb"><h3>Keyboard</h3><dl class="keys"><div><dt><kbd>1</kbd> to <kbd>6</kbd></dt><dd>Open an app</dd></div><div><dt><kbd>T</kbd></dt><dd>Terminal</dd></div><div class="d3"><dt><kbd>0</kbd></dt><dd>Back to the desk</dd></div><div><dt><kbd>Esc</kbd></dt><dd>Close the window</dd></div><div class="d3"><dt><kbd>R</kbd></dt><dd>Replay the intro</dd></div><div><dt>Arrows</dt><dd>Move the window when its title bar is selected, with Shift to resize</dd></div></dl></section>
      <section class="colo"><p>ayka.dev <span class="yr">${new Date().getFullYear()}</span><span class="vs"></span></p></section></div>`;
    const walls = [...el.querySelectorAll("[data-w]")], lite = el.querySelector(".lite");
    walls.forEach(b => { paint(b.firstElementChild.getContext("2d"), 320, 180, b.dataset.w, 0); b.onclick = () => os.setWall(b.dataset.w); });
    const sel = () => walls.forEach(b => b.setAttribute("aria-checked", b.dataset.w === os.wall));
    const lt = () => { lite.setAttribute("aria-checked", os.hooks.isLite()); el.querySelectorAll(".intro, .d3").forEach(x => { x.hidden = !os.hooks.canLeave(); }); };
    sel(); lt();
    addEventListener("ayka-wall", sel); addEventListener("ayka-lite", lt);
    stop = () => { removeEventListener("ayka-wall", sel); removeEventListener("ayka-lite", lt); };
    lite.onclick = () => os.hooks.setLite(!os.hooks.isLite());
    el.querySelector(".rp").onclick = () => os.hooks.replay();
    off = [on("visitors", v => { el.querySelector(".vs").textContent = `, ${v.toLocaleString("en-GB")} visitors so far`; })];
  },
  unmount() { off.forEach(f => f()); if (stop) stop(); }
};
