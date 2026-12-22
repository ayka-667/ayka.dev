import { live, esc, ago, currentTrack, doing, EMAIL } from "../live.js";
import { bio, facts, projects, gear, links } from "./content.js";
const past = []; let at = 0;
const row = (k, v) => `<span class="k">${esc(k.padEnd(12))}</span>${v}`;
const link = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t || u)}</a>`;

export default {
  id: "terminal", title: "Terminal", w: 700, h: 430, key: "t", dock: 2, words: "shell bash command console prompt",
  mount(el, arg, os) {
    el.innerHTML = `<div class="term"><div class="out"></div><form autocomplete="off"><label><span class="ps">ayka@dev</span><span class="pa">~</span><span class="d">$</span></label><input data-autofocus aria-label="Command" spellcheck="false" autocapitalize="off" autocomplete="off"></form></div>`;
    const box = el.firstElementChild, out = el.querySelector(".out"), input = el.querySelector("input");
    const print = h => { const d = document.createElement("div"); d.innerHTML = h; out.append(d); };
    const names = () => os.apps.filter(a => !a.hidden).map(a => a.id);
    const CMD = {
      help: ["what you can type", () => Object.keys(CMD).filter(k => CMD[k][0]).map(k => row(k, esc(CMD[k][0]))).join("\n")],
      whoami: ["who I am", () => esc(bio()) + "\n" + facts().map(([k, v]) => row(k.toLowerCase(), esc(v))).join("\n") + (live.presence ? "\n" + row("status", esc(doing(live.presence))) : "")],
      git: ["git log: my last push and the year in numbers", a => {
        if (a[0] !== "log") return "usage: git log";
        const c = live.calendar || [], p = live.push;
        return (p ? row("last push", `${link(p.url, p.name)}, ${ago(p.at)}`) : "no recent push found") + (c.length ? "\n" + row("this year", c.reduce((s, d) => s + d.count, 0) + " contributions") : "");
      }],
      tree: ["tree ~/projects: what I build", () => projects().map(p => `${link(p.url, p.name)}\n  ${esc(p.desc)}`).join("\n")],
      cat: ["cat setup.conf, cat contact.txt", a => {
        const f = (a[0] || "").split("/").pop();
        if (f === "setup.conf") return gear().map(g => `<span class="h">${esc(g.name.toLowerCase())}</span>\n` + g.rows.map(([k, v]) => row(k.toLowerCase(), esc(v))).join("\n")).join("\n");
        if (f === "contact.txt") return row("mail", link("mailto:" + EMAIL, EMAIL)) + "\n" + links().map(l => row(l.name.toLowerCase(), link(l.url, l.label))).join("\n");
        return f ? `cat: ${esc(a[0])}: no such file. Try setup.conf or contact.txt` : "usage: cat setup.conf";
      }],
      tail: ["tail music, tail guestbook.log", a => {
        const f = (a[a.length - 1] || "").split("/").pop();
        if (f === "music") { const t = currentTrack(live.presence), h = Array.isArray(live.history) ? live.history : []; return (t ? row("now", esc(`${t.title} by ${t.by}`)) + "\n" : "") + (h.map(x => row(ago(x.seen).replace(" ago", ""), esc(`${x.title} by ${x.artist}`))).join("\n") || "nothing yet"); }
        if (f === "guestbook.log") { const b = Array.isArray(live.book) ? live.book : []; return b.slice(0, 8).map(m => row(m.name.slice(0, 11), esc(m.msg))).join("\n") || "no messages yet"; }
        return "usage: tail music, or tail guestbook.log";
      }],
      ls: ["list the apps", () => names().join("  ")],
      open: ["open <app>", a => !a[0] ? "usage: open <app>. Type ls to see them" : os.open(a[0].toLowerCase()) ? "" : `open: ${esc(a[0])}: no such app. Type ls to see them`],
      lite: ["switch lite mode on or off", () => { const v = !os.hooks.isLite(); setTimeout(() => os.hooks.setLite(v), 50); return "lite mode " + (v ? "on" : "off"); }],
      replay: ["play the intro again", () => { if (!os.hooks.canLeave()) return "the intro needs the 3D desk, which this device or lite mode turned off"; os.hooks.replay(); return ""; }],
      clear: ["empty this window", () => { out.replaceChildren(); return null; }],
      exit: ["step back to the desk", () => { if (os.hooks.canLeave()) os.hooks.leave(); else os.wm.close("terminal"); return ""; }],
      cd: ["", () => ""], pwd: ["", () => "/home/ayka"], echo: ["", a => esc(a.join(" "))], sudo: ["", () => "ayka is not in the sudoers file. This incident will be reported."]
    };
    const run = line => {
      print(`<span class="ps">ayka@dev</span> <span class="pa">~</span> <span class="d">$</span> ${esc(line)}`);
      const a = line.trim().split(/\s+/), c = a.shift().toLowerCase();
      if (!c) return;
      const f = Object.prototype.hasOwnProperty.call(CMD, c) && CMD[c], r = f ? f[1](a) : `${esc(c)}: command not found. Type help`;
      if (r) print(r);
      if (r === null) return;
      box.scrollTop = box.scrollHeight;
    };
    print(`Type <b>help</b> to see the commands, or <b>open music</b> to start an app.`);
    el.querySelector("form").onsubmit = e => { e.preventDefault(); const v = input.value; input.value = ""; if (v.trim()) { past.push(v); at = past.length; } run(v); box.scrollTop = box.scrollHeight; };
    input.onkeydown = e => {
      if (e.key === "ArrowUp" && at > 0) { e.preventDefault(); input.value = past[--at]; }
      else if (e.key === "ArrowDown") { e.preventDefault(); at = Math.min(past.length, at + 1); input.value = past[at] || ""; }
      else if (e.key === "Tab" && input.value) {
        const p = input.value.split(" "), last = p.pop(), pool = !p.length ? Object.keys(CMD).filter(k => CMD[k][0]) : p[0] === "open" ? names() : p[0] === "cat" ? ["setup.conf", "contact.txt"] : p[0] === "tail" ? ["music", "guestbook.log"] : p[0] === "git" ? ["log"] : p[0] === "tree" ? ["~/projects"] : [];
        const m = last && pool.filter(x => x.startsWith(last)); if (m && m.length) { e.preventDefault(); if (m.length === 1) input.value = [...p, m[0]].join(" "); else print(m.join("  ")); box.scrollTop = box.scrollHeight; }
      }
    };
    box.addEventListener("click", e => { if (!e.target.closest("a") && !String(getSelection())) input.focus(); });
  }
};
