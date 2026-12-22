import { on } from "../live.js";
import { ic } from "../icons.js";
let off = [], stop = null;
export default {
  id: "settings", title: "Settings", w: 560, h: 500, dock: 2, words: "lite mode shortcuts keyboard performance about intro transparency",
  mount(el, arg, os) {
    el.innerHTML = `<div class="page set">
      <section class="card line"><div><h4>Lite mode</h4><p class="soft">Turns off the 3D desk, transparency and animations. Good for older machines and small batteries.</p></div><button type="button" class="sw lite" role="switch" aria-label="Lite mode"></button></section>
      <section class="card line intro"><div><h4>Intro</h4><p class="soft">Go back to the desk and arrive again.</p></div><button type="button" class="btn rp">${ic("replay")}Replay</button></section>
      <section class="card kb"><h4>Keyboard</h4><dl class="keys"><div><dt><kbd>/</kbd></dt><dd>Search</dd></div><div><dt><kbd>1</kbd> to <kbd>9</kbd></dt><dd>Open an app</dd></div><div><dt><kbd>T</kbd></dt><dd>Terminal</dd></div><div class="d3"><dt><kbd>0</kbd></dt><dd>Back to the desk</dd></div><div><dt><kbd>Esc</kbd></dt><dd>Close the window</dd></div><div class="d3"><dt><kbd>R</kbd></dt><dd>Replay the intro</dd></div><div><dt>Arrows</dt><dd>Move the window when its title bar is selected, with Shift to resize</dd></div></dl></section>
      <p class="soft colo">ayka.dev ${new Date().getFullYear()}<span class="vs"></span></p></div>`;
    const lite = el.querySelector(".lite"), lt = () => { lite.setAttribute("aria-checked", os.hooks.isLite()); el.querySelectorAll(".intro, .d3").forEach(x => { x.hidden = !os.hooks.canLeave(); }); };
    lt(); addEventListener("ayka-lite", lt); stop = () => removeEventListener("ayka-lite", lt);
    lite.onclick = () => os.hooks.setLite(!os.hooks.isLite()); el.querySelector(".rp").onclick = () => os.hooks.replay();
    off = [on("visitors", v => { el.querySelector(".vs").textContent = `, ${v.toLocaleString("en-GB")} visitors so far`; })];
  },
  unmount() { off.forEach(f => f()); if (stop) stop(); }
};
