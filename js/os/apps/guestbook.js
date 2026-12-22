import { on, live, esc, isAdmin, signBook, pinMessage, hideMessage, loadBook } from "../live.js";
import { ic } from "../icons.js";
const HUES = ["#c4553b", "#d98a2b", "#7f9a5c", "#5f8a86", "#a8743f", "#b0703f"];
const hue = s => HUES[[...s].reduce((a, c) => (a * 31 + c.codePointAt(0)) >>> 0, 7) % HUES.length];
const when = at => { const d = new Date(at); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); };
let off = [];
export default {
  id: "guestbook", title: "Guestbook", w: 560, h: 560, key: "5", pin: true, desk: true, words: "messages sign comments book visitors",
  mount(el, arg, os) {
    el.innerHTML = `<div class="book"><ul class="msgs" tabindex="0" aria-label="Messages"><li class="soft">Loading messages…</li></ul>
      <form autocomplete="off"><input class="who" maxlength="24" placeholder="Your name" aria-label="Your name" spellcheck="false">
        <div class="write"><textarea class="msg" maxlength="200" rows="1" placeholder="Leave a message" aria-label="Your message" required></textarea><button type="submit" class="btn main" aria-label="Send">${ic("send")}<span>Send</span></button></div>
        <input class="hp" name="website" tabindex="-1" aria-hidden="true"><p class="state" role="status"></p></form></div>`;
    const list = el.querySelector(".msgs"), form = el.querySelector("form"), who = el.querySelector(".who"), msg = el.querySelector(".msg"), state = el.querySelector(".state"), send = form.querySelector("button");
    try { who.value = localStorage.getItem("ayka-gb-name") || ""; } catch (e) {}
    const say = (t, bad) => { state.textContent = t; state.classList.toggle("bad", !!bad); };
    let first = true;
    off = [on("book", l => {
      if (l.error) { list.innerHTML = `<li class="soft">The guestbook can't be loaded right now. It retries by itself every minute.</li>`; return; }
      if (!l.length) { list.innerHTML = `<li class="soft">No messages yet. Write the first one.</li>`; return; }
      const y = list.scrollTop;
      list.innerHTML = l.map(m => `<li data-id="${m.id}" class="${m.pinned ? "pinned" : ""}${m.isNew ? " new" : ""}"><i style="background:${hue(m.name)}" aria-hidden="true">${esc([...m.name][0] || "?").toUpperCase()}</i><div><p class="h"><b>${esc(m.name)}</b><time>${when(m.at)}</time>${m.pinned ? `<span class="pinmark">${ic("pin")}Pinned</span>` : ""}</p><p class="t">${esc(m.msg)}</p>${isAdmin() ? `<p class="adm"><button type="button" data-a="pin" data-on="${m.pinned ? 0 : 1}">${m.pinned ? "Unpin" : "Pin"}</button><button type="button" data-a="hide">Hide</button></p>` : ""}</div></li>`).join("");
      l.forEach(m => { delete m.isNew; });
      list.scrollTop = first ? 0 : y; first = false;
    })];
    const grow = () => { msg.style.height = "auto"; msg.style.height = Math.min(96, msg.scrollHeight) + "px"; };
    msg.addEventListener("input", () => { grow(); const n = 200 - msg.value.length; say(n <= 40 ? n + " characters left" : ""); });
    msg.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
    form.addEventListener("submit", e => {
      e.preventDefault();
      const name = who.value.trim(), m = msg.value.replace(/\s+/g, " ").trim();
      if (m.length < 2) { say("Write a message first.", true); msg.focus(); return; }
      send.disabled = true; say("Sending…");
      signBook(name, m, el.querySelector(".hp").value).then(() => { msg.value = ""; grow(); say("Sent. Thanks!"); list.scrollTop = 0; try { localStorage.setItem("ayka-gb-name", name); } catch (e) {} setTimeout(() => { if (state.textContent === "Sent. Thanks!") say(""); }, 3000); }, err => { const t = err.message || "The message could not be sent."; say(t[0].toUpperCase() + t.slice(1) + (/[.!?)]$/.test(t) ? "" : "."), true); }).then(() => { send.disabled = false; });
    });
    list.addEventListener("click", e => {
      const b = e.target.closest("[data-a]"); if (!b || !isAdmin()) return;
      const id = b.closest("li").dataset.id;
      (b.dataset.a === "pin" ? pinMessage(id, b.dataset.on === "1") : hideMessage(id)).catch(err => os.toast(err.message, true));
    });
    loadBook();
  },
  unmount() { off.forEach(f => f()); }
};
