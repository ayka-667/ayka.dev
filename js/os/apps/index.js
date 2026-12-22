/* The apps, in the order of the desktop. Texts come from <main id="content"> in index.html: edit them there.
   { id, title, w, h, key, pin, desk, words, mount(el, arg, os), receive?(el, arg), shown?(el), unmount?(el) } */
import about from "./about.js";
import projects from "./projects.js";
import setup from "./setup.js";
import music from "./music.js";
import guestbook from "./guestbook.js";
import contact from "./contact.js";
import discord from "./discord.js";
import terminal from "./terminal.js";
import settings from "./settings.js";
export const APPS = [about, projects, setup, music, guestbook, contact, discord, terminal, settings];
