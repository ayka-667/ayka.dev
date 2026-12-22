/* A real browser window: tabs, address bar, search. Pages are embedded, so a site that forbids that
   (GitHub, YouTube, most login pages) can only be opened in a new tab: those are listed in NO. */
import { esc } from "../live.js";
import { ic } from "../icons.js";

const NO = ["github.com", "gitlab.com", "yourstake.info", "guns.lol", "youtube.com", "music.youtube.com", "discord.com", "discord.gg", "x.com", "twitter.com", "instagram.com", "facebook.com", "tiktok.com", "reddit.com", "twitch.tv", "linkedin.com", "netflix.com", "amazon.com", "amazon.fr", "duckduckgo.com", "news.ycombinator.com", "developer.mozilla.org", "stackoverflow.com", "steampowered.com", "steamcommunity.com", "chatgpt.com", "openai.com", "claude.ai", "anthropic.com", "apple.com", "microsoft.com", "spotify.com", "paypal.com", "whatsapp.com", "telegram.org", "notion.so", "vercel.com", "cloudflare.com", "npmjs.com"];
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
export const refuses = u => { const h = host(u); if (/^(google)\./.test(h) || h.endsWith(".google.com")) return !/[?&]igu=1/.test(u); return NO.some(n => h === n || h.endsWith("." + n)) && !/youtube\.com\/embed\//.test(u); };

const FAVS = [
  ["SteamTools", "https://www.steamtools.app/", "#4d6272"], ["Google", "https://www.google.com/webhp?igu=1", "#5b86c4"], ["Wikipedia", "https://en.wikipedia.org/wiki/Special:Random", "#7d8a90"], ["three.js", "https://threejs.org/examples/", "#2b333a"],
  ["OpenStreetMap", "https://www.openstreetmap.org/export/embed.html?bbox=2.22,48.81,2.47,48.91&layer=mapnik", "#5c9a72"], ["Bing", "https://www.bing.com/", "#3f8f97"], ["YourStake", "https://www.yourstake.info/", "#b8562b"], ["GitHub", "https://github.com/ayka-667/", "#363f45"]
];
/* what was typed -> an address we can show */
function resolve(q) {
  q = q.trim();
  let u = /^https?:\/\//i.test(q) ? q : /^[^\s/]+\.[a-z]{2,}(\/|$|\?|#|:)/i.test(q) ? "https://" + q : "https://www.google.com/search?igu=1&q=" + encodeURIComponent(q);
  try {
    const x = new URL(u), h = host(u);
    const yt = h === "youtu.be" ? x.pathname.slice(1) : /(^|\.)youtube\.com$/.test(h) ? x.searchParams.get("v") || (x.pathname.match(/^\/(?:shorts|live)\/([\w-]{11})/) || [])[1] : "";
    if (yt) return "https://www.youtube.com/embed/" + encodeURIComponent(yt);
    if (/^google\.[a-z.]+$/.test(h) && !x.searchParams.has("igu")) { x.searchParams.set("igu", "1"); if (x.pathname === "/") x.pathname = "/webhp"; return x.href; }
    if (h === "ayka.dev") { x.searchParams.set("no3d", ""); return x.href; }      // the site inside the site: without the room
    return x.href;
  } catch (e) { return u; }
}
const nice = u => { if (!u) return ""; const g = u.match(/google\.com\/search\?.*?[?&]q=([^&]+)/); if (g) return decodeURIComponent(g[1].replace(/\+/g, " ")); return u.replace(/^https?:\/\/(www\.)?/, "").replace(/[?&]igu=1/, "").replace(/\/$/, ""); };

let api = null;
export default {
  id: "browser", title: "Browser", w: 940, h: 590, key: "3", dock: 1, bare: true, words: "web internet safari chrome firefox google search site page",
  mount(el, arg) {
    el.innerHTML = `<div class="web"><div class="tools" data-drag><button type="button" class="tb bk" aria-label="Back">${ic("back")}</button><button type="button" class="tb fw" aria-label="Forward">${ic("fwd")}</button>
      <form class="addr"><span class="lk"></span><input type="text" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Address or search" placeholder="Search or type an address"><button type="button" class="tb re" aria-label="Reload">${ic("replay")}</button></form>
      <a class="tb ex" target="_blank" rel="noopener" aria-label="Open this page in a new tab of your browser" title="Open in your browser">${ic("out")}</a><button type="button" class="tb nw" aria-label="New tab">${ic("plus")}</button></div>
      <div class="tabs" role="tablist" aria-label="Tabs"></div><div class="views"></div></div>`;
    const $ = s => el.querySelector(s), input = $(".addr input"), strip = $(".tabs"), views = $(".views");
    let tabs = [], cur = null, n = 0;

    function draw() {
      strip.hidden = tabs.length < 2;
      strip.innerHTML = tabs.map(t => `<div class="tab" role="tab" tabindex="0" data-t="${t.id}" aria-selected="${t === cur}"><span>${esc(t.url ? host(t.url) : "Start page")}</span><button type="button" aria-label="Close tab" data-x="${t.id}">${ic("close")}</button></div>`).join("");
      tabs.forEach(t => { t.view.hidden = t !== cur; });
      if (document.activeElement !== input) input.value = nice(cur.url);
      $(".lk").innerHTML = ic(cur.url ? "lock" : "search");
      $(".bk").disabled = cur.pos <= 0; $(".fw").disabled = cur.pos >= cur.hist.length - 1; $(".re").disabled = !cur.url;
      const x = $(".ex"); x.classList.toggle("off", !cur.url); if (cur.url) x.href = cur.url.replace(/([?&])igu=1&?/, "$1"); else x.removeAttribute("href");
    }
    function render(t) {
      t.view.replaceChildren();
      if (!t.url) {
        t.view.innerHTML = `<div class="start"><h3>Where to?</h3><div class="favs">${FAVS.map(([a, u, c]) => `<button type="button" data-go="${esc(u)}"><i style="background:${c}">${a[0]}</i>${a}</button>`).join("")}</div><p class="soft">Some sites, like GitHub, don't allow being shown inside another page. They open in your own browser instead.</p></div>`;
      } else if (refuses(t.url)) {
        t.view.innerHTML = `<div class="nope">${ic("lock")}<h3>${esc(host(t.url))} can't be shown here</h3><p class="soft">The site asks not to be displayed inside another page.</p><a class="btn main" href="${esc(t.url)}" target="_blank" rel="noopener">Open in your browser${ic("out")}</a></div>`;
      } else {
        const f = document.createElement("iframe");
        f.title = host(t.url); f.referrerPolicy = "strict-origin-when-cross-origin"; f.allow = "fullscreen; clipboard-write; encrypted-media; picture-in-picture";
        f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox");   // no way for a page to replace ours
        t.view.classList.add("loading"); f.onload = () => t.view.classList.remove("loading");
        f.src = t.url; t.view.append(f);
      }
    }
    function go(q, t = cur) { const u = q ? resolve(q) : ""; t.hist = t.hist.slice(0, t.pos + 1).concat(u); t.pos++; t.url = u; render(t); draw(); }
    function add(q) { const t = { id: ++n, url: "", hist: [], pos: -1, view: document.createElement("div") }; t.view.className = "view"; views.append(t.view); tabs.push(t); if (tabs.length > 8) drop(tabs[0]); cur = t; go(q || "", t); if (!q) setTimeout(() => { if (matchMedia("(pointer:fine)").matches) input.focus({ preventScroll: true }); }, 0); }
    function drop(t) { const i = tabs.indexOf(t); t.view.remove(); tabs.splice(i, 1); if (!tabs.length) { add(); return; } if (cur === t) cur = tabs[Math.max(0, i - 1)]; draw(); }
    const move = d => { cur.pos += d; cur.url = cur.hist[cur.pos]; render(cur); draw(); };

    $(".addr").onsubmit = e => { e.preventDefault(); const v = input.value; if (!v.trim()) return; input.blur(); go(v); };
    input.onfocus = () => { if (cur.url && !/google\.com\/search/.test(cur.url)) input.value = cur.url; input.select(); }; input.onblur = () => draw();
    $(".bk").onclick = () => move(-1); $(".fw").onclick = () => move(1); $(".re").onclick = () => render(cur); $(".nw").onclick = () => add();
    strip.onclick = e => { const x = e.target.closest("[data-x]"), t = e.target.closest("[data-t]"), by = id => tabs.find(k => k.id === +id); if (x) drop(by(x.dataset.x)); else if (t) { cur = by(t.dataset.t); draw(); } };
    strip.onkeydown = e => { if (e.key === "Enter" && e.target.dataset.t) e.target.click(); };
    views.onclick = e => { const b = e.target.closest("[data-go]"); if (b) go(b.dataset.go); };
    api = { add, get blank() { return cur && !cur.url; }, go };
    add(arg);
  },
  receive(el, arg) { if (arg) api.blank ? api.go(arg) : api.add(arg); }
};
