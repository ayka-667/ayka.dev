import { esc } from "../live.js";
import { gear } from "./content.js";
import { ic } from "../icons.js";
const ICON = { Rig: "chip", Desk: "desk", Code: "code", Create: "brush", Daily: "sun" };
let last = 0;
export default {
  id: "setup", title: "My setup", w: 740, h: 470, key: "3", pin: true, desk: true, words: "uses gear hardware pc rig software tools specs",
  mount(el) {
    const g = gear();
    el.innerHTML = `<div class="sys"><div class="side" role="tablist" aria-label="Categories">${g.map((s, i) => `<button type="button" role="tab" data-i="${i}">${ic(ICON[s.name] || "info")}${esc(s.name)}</button>`).join("")}</div><div class="pane" role="tabpanel"></div></div>`;
    const tabs = [...el.querySelectorAll("[role=tab]")];
    const show = i => {
      last = i;
      tabs.forEach((t, k) => { t.setAttribute("aria-selected", k === i); t.tabIndex = k === i ? 0 : -1; });
      el.querySelector(".pane").innerHTML = `<h3>${esc(g[i].name)}</h3><dl class="spec">${g[i].rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
    };
    tabs.forEach((t, i) => { t.onclick = () => show(i); t.onkeydown = e => { const d = /Down|Right/.test(e.key) ? 1 : /Up|Left/.test(e.key) ? -1 : 0; if (!d || !e.key.startsWith("Arrow")) return; e.preventDefault(); const n = (i + d + g.length) % g.length; show(n); tabs[n].focus(); }; });
    show(Math.min(last, g.length - 1));
  }
};
