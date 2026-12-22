import { EMAIL, esc } from "../live.js";
import { links } from "./content.js";
import { ic } from "../icons.js";
const ICON = { github: "code", discord: "person", "guns.lol": "globe" };
export default {
  id: "contact", title: "Contact", w: 520, h: 440, key: "8", dock: 1, words: "mail email github discord guns.lol links social",
  mount(el, arg, os) {
    el.innerHTML = `<div class="page contact"><div class="mail"><p>The fastest way to reach me is by email.</p><strong>${EMAIL}</strong><div class="acts"><button type="button" class="btn main copy">${ic("copy")}Copy address</button><a class="btn" href="mailto:${EMAIL}">${ic("mail")}Write an email</a></div></div>
      <ul class="card">${links().map(l => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener"><i>${ic(ICON[l.name.toLowerCase()] || "globe")}</i><span><b>${esc(l.name)}</b>${esc(l.label)}</span>${ic("out")}</a></li>`).join("")}</ul></div>`;
    el.querySelector(".copy").onclick = () => os.copy(EMAIL, "Email address copied");
  }
};
