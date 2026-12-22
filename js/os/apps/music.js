import { on, live, esc, mmss, ago, currentTrack, trackLink } from "../live.js";
import { player, onPlayer, startListen, stopListen, setVol, toggleMute, resume, ytSearch } from "../listen.js";
import { ic } from "../icons.js";

const SAY = { search: "Looking it up on YouTube…", load: "Syncing…", sync: "In sync with ayka", paused: "ayka paused. It resumes when they do.", idle: "ayka stopped the music. Waiting for the next song…", blocked: "Your browser blocked the sound. Press play to start.", miss: "YouTube doesn't have this one. The next song will start by itself.", down: "The search isn't working right now. The YouTube Music button still does." };
let off = [], timer = 0;

export default {
  id: "music", title: "Music", w: 800, h: 580, key: "5", dock: 1, side: true, words: "songs listening history player spotify youtube volume",
  mount(el) {
    el.innerHTML = `<div class="split music">
      <div class="side np"><div class="cover"><img alt="" hidden><div class="none">${ic("note")}</div><div class="video"></div><button type="button" class="unblock" hidden>${ic("play")}Start the sound</button></div>
        <div class="meta"><h3></h3><p class="by"></p><p class="al"></p><div class="prog" hidden><i><b></b></i><span></span><span></span></div></div>
        <div class="acts"><button type="button" class="btn main go"></button><a class="btn yt" target="_blank" rel="noopener" hidden>YouTube Music${ic("out")}</a></div>
        <p class="say" role="status"></p>
        <div class="vol"><button type="button" class="mute"></button><input type="range" min="0" max="100" step="1" aria-label="Volume"><output></output></div>
      </div>
      <div class="page past"><h3>Recently played</h3><ul></ul></div></div>`;
    const $ = s => el.querySelector(s), img = $(".cover img"), go = $(".go"), range = $(".vol input");
    const now = () => currentTrack(live.presence);

    function draw() {
      const t = now(), h = Array.isArray(live.history) && live.history[0], s = t || (h && { title: h.title, by: h.artist, album: h.album, art: h.art, artist: h.artist, link: h.link, old: h.seen });
      $(".np").classList.toggle("live", !!t);
      $(".meta h3").textContent = s ? s.title : "Nothing playing yet"; $(".by").textContent = s ? s.by : ""; $(".al").textContent = s ? (s.old ? "Last played " + ago(s.old) : s.album || "") : "";
      if (s && s.art) { if (img.getAttribute("src") !== s.art) img.src = s.art; img.hidden = false; } else img.hidden = true;
      $(".none").hidden = !img.hidden;
      const y = $(".yt"); y.hidden = !s; if (s) y.href = s.link || ytSearch(s);
      go.hidden = !t && !player.on;
      ticks();
    }
    function ticks() {
      const t = now(), p = $(".prog"); p.hidden = !(t && t.start && t.end); if (p.hidden) return;
      const n = Math.min(Date.now(), t.end); p.querySelector("b").style.transform = `scaleX(${Math.max(0, Math.min(1, (n - t.start) / (t.end - t.start)))})`;
      const sp = p.querySelectorAll("span"); sp[0].textContent = mmss(n - t.start); sp[1].textContent = mmss(t.end - t.start);
    }
    img.onerror = () => { img.hidden = true; $(".none").hidden = false; };
    go.onclick = () => player.on ? stopListen() : startListen($(".video"));
    $(".unblock").onclick = resume; $(".mute").onclick = toggleMute;
    range.oninput = () => setVol(+range.value);
    range.addEventListener("wheel", e => { e.preventDefault(); setVol((player.muted ? 0 : player.vol) + (e.deltaY < 0 ? 5 : -5)); }, { passive: false });
    off = [
      on("presence", draw),
      on("history", l => {
        const ul = $(".past ul");
        if (l.error) ul.innerHTML = `<li class="soft">The history can't be loaded right now.</li>`;
        else if (!l.length) ul.innerHTML = `<li class="soft">Nothing yet. It fills up as I listen.</li>`;
        else ul.innerHTML = l.map((t, i) => { const on = i === 0 && Date.now() - t.seen < 150000; return `<li><a href="${esc(trackLink(t))}" target="_blank" rel="noopener" title="${esc(t.title + " by " + t.artist + (t.album ? ", " + t.album : "") + (t.app ? ", on " + t.app : ""))}"><i>${t.art ? `<img src="${esc(t.art)}" alt="" loading="lazy">` : ic("note")}</i><span><b>${esc(t.title)}</b>${esc(t.artist)}</span><time${on ? ' class="on"' : ""}>${on ? "Now" : ago(t.seen)}</time></a></li>`; }).join("");
        ul.querySelectorAll("img").forEach(m => { m.onerror = () => { m.parentElement.innerHTML = ic("note"); }; });
        draw();
      }),
      onPlayer(p => {
        go.innerHTML = p.on ? ic("stop") + "Stop listening" : ic("play") + "Listen along"; go.classList.toggle("main", !p.on);
        $(".say").textContent = p.on ? SAY[p.state] || "" : "";
        el.querySelector(".music").classList.toggle("playing", p.on && !["miss", "down", "search"].includes(p.state)); el.querySelector(".music").classList.toggle("square", p.cover);
        $(".unblock").hidden = p.state !== "blocked";
        const v = p.muted ? 0 : p.vol; range.value = v; range.style.setProperty("--p", v + "%"); range.setAttribute("aria-valuetext", p.muted ? "Muted" : v + "%");
        $(".vol output").textContent = p.muted ? "Muted" : v + "%"; $(".mute").innerHTML = ic(p.muted ? "mute" : "vol"); $(".mute").setAttribute("aria-label", p.muted ? "Unmute" : "Mute");
        draw();
      })
    ];
    timer = setInterval(ticks, 1000);
  },
  unmount() { off.forEach(f => f()); clearInterval(timer); if (player.on) stopListen(); }
};
