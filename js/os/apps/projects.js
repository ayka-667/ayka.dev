import { repoStats, esc, ago } from "../live.js";
import { projects } from "./content.js";
import { refuses } from "./browser.js";
import { ic } from "../icons.js";
let show = null;
export default {
  id: "projects", title: "Projects", w: 820, h: 500, key: "2", dock: 1, side: true, words: "work code apps steamtools sysdvr yourstake",
  mount(el, arg) {
    const list = projects(), stats = [];
    let cur = 0;
    el.innerHTML = `<div class="split"><aside class="side"><h4>Projects</h4><div role="tablist" aria-label="Projects">${list.map((p, i) => `<button type="button" role="tab" class="it" data-i="${i}">${ic(p.kind === "web" ? "globe" : "code")}<span>${esc(p.name)}</span></button>`).join("")}</div></aside><div class="page proj" role="tabpanel"></div></div>`;
    const main = el.querySelector(".proj"), tabs = [...el.querySelectorAll("[role=tab]")];
    show = i => {
      cur = i; const p = list[i], s = stats[i], inside = p.kind === "web" && !refuses(p.url);
      tabs.forEach((t, k) => { t.setAttribute("aria-selected", k === i); t.tabIndex = k === i ? 0 : -1; });
      main.innerHTML = `<h3>${esc(p.name)}</h3><p class="lead">${esc(p.desc)}</p>
        <div class="stats">${s ? `<div class="card"><b>${s.stars}</b><span>${s.stars === 1 ? "star" : "stars"} on GitHub</span></div>${s.langs.length ? `<div class="card"><b>${esc(s.langs[0])}</b><span>${s.langs.length > 1 ? "with " + esc(s.langs.slice(1).join(", ")) : "main language"}</span></div>` : ""}<div class="card"><b>${ago(s.updated).replace(" ago", "")}</b><span>since the last update</span></div>` : ""}</div>
        <div class="acts">${inside ? `<button type="button" class="btn main" data-open="browser" data-arg="${esc(p.url)}">Open the site</button>` : `<a class="btn main" href="${esc(p.url)}" target="_blank" rel="noopener">${p.kind === "web" ? "Open the site" : "Open on GitHub"}${ic("out")}</a>`}${p.kind === "web" && (p.src || s) ? `<a class="btn" href="${esc(p.src || s.url)}" target="_blank" rel="noopener">Source code${ic("out")}</a>` : ""}</div>`;
    };
    tabs.forEach((t, i) => { t.onclick = () => show(i); t.onkeydown = e => { const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; if (!d) return; e.preventDefault(); const n = (i + d + list.length) % list.length; show(n); tabs[n].focus(); }; });
    list.forEach((p, i) => repoStats(p.repos).then(s => { stats[i] = s; if (cur === i && el.isConnected) show(i); }));
    this.receive(el, arg); if (arg == null) show(0);
  },
  receive(el, arg) { if (arg == null) return; const i = projects().findIndex(p => p.name === arg); show(Math.max(0, i)); }
};
