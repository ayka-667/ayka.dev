import { repoStats, esc, ago } from "../live.js";
import { projects } from "./content.js";
import { ic } from "../icons.js";

export default {
  id: "projects", title: "Projects", w: 820, h: 500, key: "2", pin: true, desk: true, words: "work code apps steamtools sysdvr yourstake folder explorer",
  mount(el) {
    const list = projects();
    el.innerHTML = `<div class="files">
      <div class="path">${ic("desk")}<span>ayka</span><i>›</i><b>Projects</b><em>${list.length} items</em></div>
      <div class="split"><div class="tbl" role="listbox" aria-label="Projects">
        <div class="hd" aria-hidden="true"><span>Name</span><span>Type</span><span>Stars</span><span>Updated</span></div>
        ${list.map((p, i) => `<button type="button" role="option" class="row" data-i="${i}" aria-selected="false"><span class="nm"><i class="k-${esc(p.kind)}">${ic(p.kind === "web" ? "globe" : "code")}</i>${esc(p.name)}</span><span>${p.kind === "web" ? "Website" : "GitHub repo"}</span><span class="st">…</span><span class="up">…</span></button>`).join("")}
      </div><div class="info" aria-live="polite"></div></div></div>`;
    const info = el.querySelector(".info"), stats = [];
    let cur = 0;
    const show = i => {
      cur = i; const p = list[i], s = stats[i];
      el.querySelectorAll(".row").forEach((r, k) => r.setAttribute("aria-selected", k === i));
      info.innerHTML = `<div class="big k-${esc(p.kind)}">${ic(p.kind === "web" ? "globe" : "code")}</div><h3>${esc(p.name)}</h3><p>${esc(p.desc)}</p>
        ${s ? `<dl class="rows">${s.langs.length ? `<dt>Written in</dt><dd>${esc(s.langs.join(", "))}</dd>` : ""}<dt>Updated</dt><dd>${ago(s.updated)}</dd>${s.count > 1 ? `<dt>Repos</dt><dd>${s.count}</dd>` : ""}</dl>` : ""}
        <div class="acts"><a class="btn main" href="${esc(p.url)}" target="_blank" rel="noopener">${p.kind === "web" ? "Open the site" : "Open on GitHub"}${ic("out")}</a>${p.kind === "web" && (p.src || s) ? `<a class="btn" href="${esc(p.src || s.url)}" target="_blank" rel="noopener">Source code</a>` : ""}</div>`;
    };
    el.querySelectorAll(".row").forEach((r, i) => {
      r.onclick = () => show(i);
      r.ondblclick = () => window.open(list[i].url, "_blank", "noopener");
      r.onkeydown = e => { const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; if (!d) return; e.preventDefault(); const n = el.querySelectorAll(".row")[(i + d + list.length) % list.length]; n.focus(); n.click(); };
      repoStats(list[i].repos).then(s => {
        stats[i] = s;
        r.querySelector(".st").innerHTML = s ? ic("star") + s.stars : "–"; r.querySelector(".up").textContent = s ? ago(s.updated) : "–";
        if (cur === i) show(i);
      });
    });
    show(0);
  }
};
