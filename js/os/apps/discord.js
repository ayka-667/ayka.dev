import { on, live, esc, avatarUrl, nameStyle, actImage, musicApp, customStatus, STATUS, VERB, PROFILE_URL, mmss, dur } from "../live.js";
import { ic } from "../icons.js";
let off = [], timer = 0;
const bar = (s, e) => `<div class="prog js" data-s="${s}" data-e="${e}"><i><b></b></i><span></span><span></span></div>`;
function tick(el) {
  el.querySelectorAll(".prog.js").forEach(p => { const s = +p.dataset.s, e = +p.dataset.e, n = Math.min(Date.now(), e), sp = p.querySelectorAll("span"); p.querySelector("b").style.transform = `scaleX(${Math.max(0, Math.min(1, (n - s) / (e - s)))})`; sp[0].textContent = mmss(n - s); sp[1].textContent = mmss(e - s); });
  el.querySelectorAll("[data-since]").forEach(d => { d.textContent = "For " + dur(Date.now() - d.dataset.since); });
  el.querySelectorAll("[data-until]").forEach(d => { d.textContent = mmss(d.dataset.until - Date.now()) + " left"; });
}
export default {
  id: "discord", title: "Discord", w: 420, h: 510, desk: true, words: "status presence profile online activity chat",
  mount(el, arg, os) {
    el.innerHTML = `<div class="disc"><p class="soft pad">Live presence isn't available right now.</p></div>`;
    const box = el.firstElementChild;
    const act = (img, lbl, title, l2, l3, time, extra) => `<div class="act"><i>${img ? `<img src="${esc(img)}" alt="">` : ic("play")}</i><div><small>${lbl}</small><b>${title}</b>${l2 ? `<p>${l2}</p>` : ""}${l3 ? `<p class="soft">${l3}</p>` : ""}${time || ""}${extra || ""}</div></div>`;
    off = [on("presence", p => {
      const u = p.discord_user || {}, st = p.discord_status || "offline", g = u.primary_guild, c = customStatus(p);
      const av = avatarUrl(u, 256), deco = u.avatar_decoration_data && u.avatar_decoration_data.asset ? `https://cdn.discordapp.com/avatar-decoration-presets/${u.avatar_decoration_data.asset}.png?size=160&passthrough=true` : "";
      const tag = g && g.tag && g.identity_enabled ? `<span class="tag" title="Server tag">${g.badge ? `<img src="https://cdn.discordapp.com/guild-tag-badges/${g.identity_guild_id}/${g.badge}.png?size=16" alt="">` : ""}${esc(g.tag)}</span>` : "";
      const on = [p.active_on_discord_desktop && "desktop", p.active_on_discord_mobile && "mobile", p.active_on_discord_web && "web"].filter(Boolean);
      const em = c && c.emoji;
      let acts = "";
      if (p.listening_to_spotify && p.spotify) { const s = p.spotify, t = s.timestamps || {}; acts += act(s.album_art_url, "Listening on Spotify", `<a href="https://open.spotify.com/track/${esc(s.track_id || "")}" target="_blank" rel="noopener">${esc(s.song)}</a>`, "by " + esc(s.artist), s.album && "on " + esc(s.album), t.start && t.end ? bar(t.start, t.end) : "", `<button type="button" class="btn sm" data-go="music">Listen along</button>`); }
      (p.activities || []).forEach(a => {
        if (a.type === 4 || (a.type === 2 && a.name === "Spotify" && p.spotify)) return;
        const t = a.timestamps || {}, m = a.type === 2, app = m && musicApp(a);
        const time = m && t.start && t.end ? bar(t.start, t.end) : t.end ? `<p class="soft" data-until="${t.end}"></p>` : t.start ? `<p class="soft" data-since="${t.start}"></p>` : "";
        acts += m ? act(actImage(a), app ? "Listening on " + esc(app) : "Listening to", esc(a.details || a.name), a.state && "by " + esc(a.state), a.assets && a.assets.large_text && "on " + esc(a.assets.large_text), time, a.details ? `<button type="button" class="btn sm" data-go="music">Listen along</button>` : "")
          : act(actImage(a), VERB[a.type] || "Playing", esc(a.name), esc(a.details || ""), esc(a.state || ""), time);
      });
      box.innerHTML = `<div class="hero"></div><div class="id"><a class="av" href="${PROFILE_URL}" target="_blank" rel="noopener" title="Open my Discord profile"><img src="${esc(av)}" data-gif="${u.avatar && u.avatar.startsWith("a_") ? esc(avatarUrl(u, "gif")) : ""}" alt="Avatar">${deco ? `<img class="deco" src="${esc(deco)}" alt="">` : ""}<span class="dot ${st}"></span></a>
        <h3><span style="${nameStyle(u)}">${esc(u.global_name || u.display_name || u.username || "ayka")}</span>${tag}</h3><p class="soft">@${esc(u.username || "")}</p><p>${STATUS[st] || esc(st)}${on.length ? ` on ${on.join(" and ")}` : ""}</p>
        ${c ? `<p class="custom">${em ? (em.id ? `<img src="https://cdn.discordapp.com/emojis/${esc(em.id)}.${em.animated ? "gif" : "webp"}?size=32" alt="${esc(em.name || "")}"> ` : esc(em.name) + " ") : ""}${esc(c.state || "")}</p>` : ""}</div>
        <div class="feed">${acts || `<p class="soft">${st === "offline" ? "Offline right now. Leave me a message and I'll see it later." : "Not doing anything in particular right now."}</p>`}</div>
        <div class="acts"><a class="btn main" href="${PROFILE_URL}" target="_blank" rel="noopener">Open profile${ic("out")}</a><button type="button" class="btn cp">${ic("copy")}Copy username</button></div>`;
      const a = box.querySelector(".av img"); if (a.dataset.gif) { a.parentElement.onmouseenter = () => { a.src = a.dataset.gif; }; a.parentElement.onmouseleave = () => { a.src = av; }; }
      box.querySelector(".cp").onclick = () => os.copy(u.username || "", "Username copied");
      box.querySelectorAll(".act img").forEach(m => { m.onerror = () => { m.parentElement.innerHTML = ic("play"); }; });
      tick(box);
    })];
    box.addEventListener("click", e => { if (e.target.closest("[data-go]")) os.open("music"); });
    timer = setInterval(() => tick(box), 1000);
  },
  unmount() { off.forEach(f => f()); clearInterval(timer); }
};
