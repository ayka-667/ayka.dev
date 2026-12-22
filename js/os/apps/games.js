/* The library of games made for this site. They live in /arcade.js, loaded when one is started;
   the secret code on the keyboard still opens the full-screen arcade. */
import { esc } from "../live.js";
import { ic } from "../icons.js";
import { art } from "../art.js";

const LIST = [
  { id: "bughunt", name: "Bughunt", kind: "Shooter", text: "Shoot the bugs before they crash the site. Waves, bosses and a few power-ups to keep you alive.", keys: [["Move", "Arrows, WASD, ZQSD or drag"], ["Fire", "Automatic"], ["Pause", "P"]], hi: "ayka-game-hi" },
  { id: "serpent", name: "Serpent", kind: "Snake", text: "Eat, grow, don't bite yourself. Walls, portals and a multiplier for the fast ones.", keys: [["Move", "Arrows, WASD, ZQSD or swipe"], ["Pause", "P"]] },
  { id: "breaker", name: "Breaker", kind: "Brick breaker", text: "Break the wall, keep the ball. Lasers and multiball drop from the bricks.", keys: [["Move", "Arrows, mouse or drag"], ["Launch", "Space or click"], ["Pause", "P"]] },
  { id: "typerush", name: "Type Rush", kind: "Typing", text: "Type the commands before they reach the ground. It gets fast.", keys: [["Type", "The word locks by itself"], ["Fix", "Backspace"]] },
  { id: "runner", name: "Runner", kind: "Endless runner", text: "Over the roofs at dusk. Jump the crates, mind the gaps, hold the key to jump higher.", keys: [["Jump", "Space, up or tap"], ["Duck", "Down or swipe down"], ["Pause", "P"]] },
  { id: "idle", name: "Idle.exe", kind: "Idle game", text: "Compile forever. It keeps going while you're away.", keys: [["Compile", "Click or Space"], ["Buy", "Click, or keys 1 to 8"]], idle: true }
];
/* the window each game likes, when the screen allows it */
const SIZE = { bughunt: [660, 700], serpent: [840, 640], breaker: [660, 700], typerush: [760, 680], runner: [980, 560], idle: [960, 680] };
const read = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const best = g => +(read(g.hi || "ayka-arc-hi-" + g.id) || 0);
let last = 0, refresh = null;

export default {
  id: "games", title: "Games", w: 900, h: 560, key: "6", dock: 1, side: true, words: "arcade steam library play bughunt serpent breaker type rush runner idle fun",
  mount(el, arg, os) {
    el.innerHTML = `<div class="split lib"><aside class="side"><h4>Library</h4><div role="tablist" aria-label="Games">${LIST.map((g, i) => `<button type="button" role="tab" class="it big" data-i="${i}"><canvas width="96" height="96"></canvas><span>${g.name}<small>${g.kind}</small></span></button>`).join("")}</div></aside><div class="game" role="tabpanel"></div></div>`;
    const tabs = [...el.querySelectorAll("[role=tab]")], main = el.querySelector(".game");
    tabs.forEach((t, i) => { const c = document.createElement("canvas"); c.width = 420; c.height = 200; art(c.getContext("2d"), 420, 200, LIST[i].id); t.querySelector("canvas").getContext("2d").drawImage(c, 220, 0, 200, 200, 0, 0, 96, 96); });
    const start = i => { [play.w, play.h] = SIZE[LIST[i].id]; os.open("play", LIST[i].id); };
    const show = i => {
      last = i; const g = LIST[i], b = best(g);
      tabs.forEach((t, k) => { t.setAttribute("aria-selected", k === i); t.tabIndex = k === i ? 0 : -1; });
      main.innerHTML = `<div class="hero"><canvas></canvas><h3>${g.name}</h3></div><div class="under"><div class="launch"><button type="button" class="btn main xl play">${ic("play")}Play</button>${g.idle ? (read("ayka-idle") ? `<p class="soft">Your progress is saved in this browser</p>` : "") : `<p class="hs">${ic("trophy")}<span><b>${b ? b.toLocaleString("en-GB") : "No score yet"}</b>${b ? "your best score" : "set the first one"}</span></p>`}</div>
        <p class="lead">${g.text}</p><dl class="rows card">${g.keys.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl></div>`;
      const c = main.querySelector("canvas"), k = Math.min(2, window.devicePixelRatio || 1); c.width = 1100 * k; c.height = 400 * k; art(c.getContext("2d"), c.width, c.height, g.id);
      main.querySelector(".play").onclick = () => start(i);
    };
    refresh = () => { if (el.isConnected) show(last); };
    tabs.forEach((t, i) => { t.onclick = () => show(i); t.ondblclick = () => start(i); t.onkeydown = e => { const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; if (!d) return; e.preventDefault(); const n = (i + d + LIST.length) % LIST.length; show(n); tabs[n].focus(); }; });
    show(last);
  },
  unmount() { refresh = null; }
};

// ------------------------------------------------------------------ the window a game runs in
const root = document.getElementById("game");
let loading = null, shut = null;
function arcade() {
  /* the audio context has to be born in the click that starts the game */
  try { if (!window.__aykaAC) { const A = window.AudioContext || window.webkitAudioContext; if (A) window.__aykaAC = new A(); } } catch (e) {}
  if (window.AykaArcade) return Promise.resolve(window.AykaArcade);
  return loading = loading || new Promise((ok, no) => { const s = document.createElement("script"); s.src = "/arcade.js?v=4"; s.onload = () => ok(window.AykaArcade); s.onerror = () => { loading = null; no(); }; document.head.append(s); });
}
export const play = {
  id: "play", icon: "games", title: "Game", w: 660, h: 600, hidden: true,
  mount(el, id, os) {
    el.innerHTML = `<div class="stage"><p class="soft">Loading…</p></div>`;
    shut = e => { if (!e.detail && os.wm.isOpen("play") && !el.dataset.swap) os.wm.close("play"); };
    addEventListener("ayka-game", shut);
    this.receive(el, id);
  },
  receive(el, id) {
    if (!id && this.now) return;                 // back to the window from the dock: the game goes on
    this.now = id;
    const g = LIST.find(x => x.id === id) || LIST[last]; this.title = g.name;
    const th = document.createElement("canvas"); th.width = 264; th.height = 120; art(th.getContext("2d"), 264, 120, g.id); const sq = document.createElement("canvas"); sq.width = sq.height = 120; sq.getContext("2d").drawImage(th, -140, 0); this.thumb = sq.toDataURL();
    const w = el.closest(".win"); w.querySelector("h2").textContent = g.name; w.setAttribute("aria-label", g.name);
    arcade().then(a => { if (!el.isConnected) return; el.dataset.swap = "1"; a.close(); delete el.dataset.swap; el.firstElementChild.replaceChildren(root); root.classList.add("inwin"); a.open(g.id); }, () => { el.querySelector(".stage").innerHTML = `<p class="soft">The game could not be loaded. Check your connection and try again.</p>`; });
  },
  wake(on) { if (window.AykaArcade) window.AykaArcade.nap(!on); },
  unmount() { this.now = ""; removeEventListener("ayka-game", shut); if (window.AykaArcade) window.AykaArcade.close(); root.classList.remove("inwin"); document.body.append(root); if (refresh) refresh(); }
};
