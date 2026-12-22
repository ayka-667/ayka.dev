import { on, live, esc, avatarUrl, doing, STATUS, ago } from "../live.js";
import { bio, facts } from "./content.js";
import { ic } from "../icons.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
let off = [], ro = null;

function year(el, all) {
  const box = el.querySelector(".year"), grid = el.querySelector(".cells"), months = el.querySelector(".months");
  const today = new Date().toISOString().slice(0, 10);
  all = all.filter(d => d.date <= today);
  const dow = s => new Date(s + "T12:00:00Z").getUTCDay();
  let weeks = [], w = null;
  all.forEach(d => { if (!w || dow(d.date) === 0) { w = Array(7).fill(null); weeks.push(w); } w[dow(d.date)] = d; });
  box.hidden = false;
  /* square cells sized to the window; the oldest weeks go first when it is narrow */
  const GAP = 3, avail = grid.parentElement.clientWidth, n = Math.max(8, Math.min(weeks.length, Math.floor((avail + GAP) / (8 + GAP)))), c = Math.max(8, Math.min(14, Math.floor((avail + GAP) / n - GAP)));
  weeks = weeks.slice(-n);
  grid.style.setProperty("--c", c + "px");
  grid.innerHTML = weeks.map(k => k.map(d => d ? `<i class="l${d.level}" title="${d.count ? d.count + " contribution" + (d.count === 1 ? "" : "s") : "No contributions"} on ${new Date(d.date + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })}"></i>` : `<i class="x"></i>`).join("")).join("");
  let m0 = -1, at = -9; months.innerHTML = "";
  weeks.forEach((k, i) => { const f = k.find(Boolean); if (!f) return; const m = +f.date.slice(5, 7) - 1; if (m === m0) return; m0 = m; if (i - at < 4 || i > weeks.length - 3) return; months.insertAdjacentHTML("beforeend", `<span style="left:${i * (c + GAP)}px">${MONTHS[m]}</span>`); at = i; });
  let longest = 0, run = 0, cur = 0;
  all.forEach(d => { run = d.count ? run + 1 : 0; longest = Math.max(longest, run); });
  for (let i = all.length - 1; i >= 0; i--) { if (all[i].count) cur++; else if (i !== all.length - 1) break; }     // today may still be empty
  const days = v => v + (v === 1 ? " day" : " days");
  el.querySelector(".sum").innerHTML = `<b>${all.reduce((s, d) => s + d.count, 0).toLocaleString("en-GB")}</b> contributions this year. Current streak <b>${days(cur)}</b>, longest <b>${days(longest)}</b>.`;
}

export default {
  id: "about", title: "About me", w: 760, h: 510, key: "1", pin: true, desk: true, words: "whoami profile bio ayka github activity",
  mount(el, arg, os) {
    el.innerHTML = `<div class="about">
      <aside><button type="button" class="face" aria-label="Open my Discord profile"><img alt="" hidden><span class="dot"></span></button><h3>ayka</h3><p class="now" hidden></p></aside>
      <div class="text"><p class="bio">${esc(bio())}</p>
        <dl class="rows">${facts().map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}<dt class="pushk" hidden>Last push</dt><dd class="push" hidden></dd></dl>
        <div class="year" hidden><h4>A year on GitHub</h4><div class="cal"><div class="months" aria-hidden="true"></div><div class="cells" role="img" aria-label="GitHub contributions over the last year"></div></div><p class="sum"></p></div>
        <div class="acts"><button type="button" class="btn main" data-go="projects">See my projects</button><button type="button" class="btn" data-go="contact">Get in touch</button></div>
      </div></div>`;
    el.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b) os.open(b.dataset.go); if (e.target.closest(".face")) os.open("discord"); });
    off = [
      on("presence", p => {
        const u = p.discord_user || {}, img = el.querySelector(".face img"), st = p.discord_status || "offline";
        if (u.avatar) { const s = avatarUrl(u, 256); if (img.src !== s) img.src = s; img.hidden = false; }
        el.querySelector(".face .dot").className = "dot " + st; el.querySelector(".face .dot").title = STATUS[st] || st;
        const n = el.querySelector(".now"); n.textContent = doing(p); n.hidden = false;
      }),
      on("push", p => { el.querySelector(".pushk").hidden = false; const d = el.querySelector(".push"); d.hidden = false; d.innerHTML = `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.name)}</a>, ${ago(p.at)}`; }),
      on("calendar", c => year(el, c))
    ];
    let t = 0;
    ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => { if (live.calendar && el.isConnected && el.clientWidth) year(el, live.calendar); }, 120); });
    ro.observe(el);
  },
  unmount() { off.forEach(f => f()); if (ro) ro.disconnect(); }
};
