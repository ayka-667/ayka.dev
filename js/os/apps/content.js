/* reads the plain HTML version of the site */
const q = (s, r) => [...(r || document).querySelectorAll(s)];
const txt = n => n ? n.textContent.replace(/\s+/g, " ").trim() : "";
export const bio = () => txt(document.querySelector("#whoami .bio"));
export const facts = () => q("#whoami dt").map(d => [txt(d), txt(d.nextElementSibling)]);
export const projects = () => q("#projects article").map(a => { const l = a.querySelector("h3 a"); return { name: txt(l), url: l.href, kind: a.dataset.kind, desc: txt(a.querySelector("p")), repos: a.dataset.repos.split(","), src: a.dataset.src || "" }; });
export const gear = () => q("#uses section").map(s => ({ name: txt(s.querySelector("h3")), rows: q("dt", s).map(d => [txt(d), txt(d.nextElementSibling)]) }));
export const links = () => q("#contact li[data-url]").map(l => ({ name: l.dataset.name, url: l.dataset.url, label: l.dataset.label }));
