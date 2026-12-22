/* Two rooms: the SteamTools server, through Discord's own widget (or the live chat once WidgetBot is set up,
   see data-chat in index.html), and my profile with what I'm doing right now. */
import { on, live, esc, avatarUrl, nameStyle, actImage, musicApp, customStatus, STATUS, VERB, PROFILE_URL, SERVER, mmss, dur } from "../live.js";
import { ic } from "../icons.js";
let off = [], timer = 0;
const bar = (s, e) => `<div class="prog js" data-s="${s}" data-e="${e}"><i><b></b></i><span></span><span></span></div>`;
function tick(el) {
  el.querySelectorAll(".prog.js").forEach(p => { const s = +p.dataset.s, e = +p.dataset.e, n = Math.min(Date.now(), e), sp = p.querySelectorAll("span"); p.querySelector("b").style.transform = `scaleX(${Math.max(0, Math.min(1, (n - s) / (e - s)))})`; sp[0].textContent = mmss(n - s); sp[1].textContent = mmss(e - s); });
  el.querySelectorAll("[data-since]").forEach(d => { d.textContent = "For " + dur(Date.now() - d.dataset.since); });
  el.querySelectorAll("[data-until]").forEach(d => { d.textContent = mmss(d.dataset.until - Date.now()) + " left"; });
}
const num = v => v.toLocaleString("en-GB");
const act = (img, lbl, title, l2, l3, time, extra) => `<div class="act card"><i>${img ? `<img src="${esc(img)}" alt="">` : ic("play")}</i><div><small>${lbl}</small><b>${title}</b>${l2 ? `<p>${l2}</p>` : ""}${l3 ? `<p class="soft">${l3}</p>` : ""}${time || ""}${extra || ""}</div></div>`;

function profile(p) {
  if (!p) return `<p class="soft">Live presence isn't available right now.</p>`;
  const u = p.discord_user || {}, st = p.discord_status || "offline", g = u.primary_guild, c = customStatus(p), em = c && c.emoji;
  const deco = u.avatar_decoration_data && u.avatar_decoration_data.asset ? `https://cdn.discordapp.com/avatar-decoration-presets/${u.avatar_decoration_data.asset}.png?size=160&passthrough=true` : "";
  const tag = g && g.tag && g.identity_enabled ? `<span class="tag" title="Server tag">${g.badge ? `<img src="https://cdn.discordapp.com/guild-tag-badges/${g.identity_guild_id}/${g.badge}.png?size=16" alt="">` : ""}${esc(g.tag)}</span>` : "";
  const dev = [p.active_on_discord_desktop && "desktop", p.active_on_discord_mobile && "mobile", p.active_on_discord_web && "web"].filter(Boolean);
  let acts = "";
  if (p.listening_to_spotify && p.spotify) { const s = p.spotify, t = s.timestamps || {}; acts += act(s.album_art_url, "Listening on Spotify", `<a href="https://open.spotify.com/track/${esc(s.track_id || "")}" target="_blank" rel="noopener">${esc(s.song)}</a>`, "by " + esc(s.artist), s.album && "on " + esc(s.album), t.start && t.end ? bar(t.start, t.end) : "", `<button type="button" class="btn sm" data-open="music">Listen along</button>`); }
  (p.activities || []).forEach(a => {
    if (a.type === 4 || (a.type === 2 && a.name === "Spotify" && p.spotify)) return;
    const t = a.timestamps || {}, m = a.type === 2, app = m && musicApp(a);
    const time = m && t.start && t.end ? bar(t.start, t.end) : t.end ? `<p class="soft" data-until="${t.end}"></p>` : t.start ? `<p class="soft" data-since="${t.start}"></p>` : "";
    acts += m ? act(actImage(a), app ? "Listening on " + esc(app) : "Listening to", esc(a.details || a.name), a.state && "by " + esc(a.state), a.assets && a.assets.large_text && "on " + esc(a.assets.large_text), time, a.details ? `<button type="button" class="btn sm" data-open="music">Listen along</button>` : "")
      : act(actImage(a), VERB[a.type] || "Playing", esc(a.name), esc(a.details || ""), esc(a.state || ""), time);
  });
  return `<div class="who"><a class="face av" href="${PROFILE_URL}" target="_blank" rel="noopener" title="Open my Discord profile"><img src="${esc(avatarUrl(u, 256))}" data-gif="${u.avatar && u.avatar.startsWith("a_") ? esc(avatarUrl(u, "gif")) : ""}" alt="Avatar">${deco ? `<img class="deco" src="${esc(deco)}" alt="">` : ""}<span class="dot ${st}"></span></a>
    <div><h3><span style="${nameStyle(u)}">${esc(u.global_name || u.display_name || u.username || "ayka")}</span>${tag}</h3><p class="soft">@${esc(u.username || "")}, ${(STATUS[st] || st).toLowerCase()}${dev.length ? ` on ${dev.join(" and ")}` : ""}</p>
    ${c ? `<p class="custom">${em ? (em.id ? `<img src="https://cdn.discordapp.com/emojis/${esc(em.id)}.${em.animated ? "gif" : "webp"}?size=32" alt="${esc(em.name || "")}"> ` : esc(em.name) + " ") : ""}${esc(c.state || "")}</p>` : ""}</div></div>
    ${acts || `<p class="soft">${st === "offline" ? "Offline right now. Leave me a message and I'll see it later." : "Not doing anything in particular right now."}</p>`}
    <div class="acts"><a class="btn main" href="${PROFILE_URL}" target="_blank" rel="noopener">Open profile${ic("out")}</a><button type="button" class="btn cp">${ic("copy")}Copy username</button></div>`;
}

export default {
  id: "discord", title: "Discord", w: 880, h: 580, key: "4", dock: 1, side: true, words: "status presence profile online activity chat server steamtools community",
  mount(el, arg, os) {
    el.innerHTML = `<div class="split disc"><aside class="side"><h4>Discord</h4><div role="tablist" aria-label="Rooms"><button type="button" role="tab" class="it big" data-r="server"><i class="sic">${ic("users")}</i><span>SteamTools<small class="on1"></small></span></button><button type="button" role="tab" class="it big" data-r="me"><i class="mic">${ic("person")}</i><span>ayka<small class="on2"></small></span></button></div></aside><div class="room" role="tabpanel"></div></div>`;
    const room = el.querySelector(".room"), tabs = [...el.querySelectorAll("[role=tab]")];
    let cur = "";
    /* the server page is built once: rebuilding it would reload Discord's widget */
    const srv = document.createElement("div"), me = document.createElement("div"); me.className = "page me-page";
    srv.className = "srv" + (SERVER.live ? " chat" : "");
    srv.innerHTML = SERVER.live ? `<iframe src="${esc(SERVER.live)}" title="SteamTools chat on Discord" allow="clipboard-write; fullscreen"></iframe>`
      : `<div class="page"><div class="banner"></div><div class="gh"><img alt="" hidden><div><h3>SteamTools</h3><p class="cnt soft"></p></div></div><p class="gt"></p><div class="acts"><a class="btn main" href="${esc(SERVER.invite)}" target="_blank" rel="noopener">Join the server${ic("out")}</a></div></div><iframe src="${esc(SERVER.widget)}" title="Who is online on the SteamTools server" sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts"></iframe>`;
    const show = r => {
      if (cur === r) return; cur = r; tabs.forEach(t => t.setAttribute("aria-selected", t.dataset.r === r));
      if (!srv.isConnected) room.append(srv, me);
      srv.hidden = r !== "server"; me.hidden = r !== "me";
    };
    tabs.forEach(t => { t.onclick = () => show(t.dataset.r); });
    off = [
      on("guild", g => {
        el.querySelector(".on1").textContent = num(g.online) + " online"; if (g.icon) el.querySelector(".sic").innerHTML = `<img src="${esc(g.icon)}" alt="">`;
        if (SERVER.live) return;
        const im = srv.querySelector(".gh img"); if (g.icon) { im.src = g.icon; im.hidden = false; }
        if (g.banner) srv.querySelector(".banner").style.backgroundImage = `url("${g.banner}")`;
        srv.querySelector("h3").textContent = g.name; srv.querySelector(".cnt").innerHTML = `<span class="dot online"></span>${num(g.online)} online, ${num(g.members)} members`; srv.querySelector(".gt").textContent = g.text;
      }),
      on("presence", p => {
        const u = p.discord_user || {}; el.querySelector(".on2").textContent = STATUS[p.discord_status] || "Offline"; if (u.avatar) el.querySelector(".mic").innerHTML = `<img src="${esc(avatarUrl(u, 64))}" alt="">`;
        me.innerHTML = profile(p);
        const a = me.querySelector(".av"), im = a && a.querySelector("img"); if (im && im.dataset.gif) { const still = im.src; a.onmouseenter = () => { im.src = im.dataset.gif; }; a.onmouseleave = () => { im.src = still; }; }
        const cp = me.querySelector(".cp"); if (cp) cp.onclick = () => os.copy(u.username || "", "Username copied");
        me.querySelectorAll(".act img").forEach(m => { m.onerror = () => { m.parentElement.innerHTML = ic("play"); }; });
        tick(me);
      })
    ];
    if (!live.presence) me.innerHTML = profile(null);
    show(arg === "me" ? "me" : "server");
    timer = setInterval(() => tick(me), 1000);
  },
  unmount() { off.forEach(f => f()); clearInterval(timer); }
};
