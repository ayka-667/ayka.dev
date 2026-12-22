/* The apps, in order. Texts come from <main id="content"> in index.html: edit them there.
   { id, title, w, h, key, dock: 1 | 2 (side of the separator), words, side (has a sidebar), bare (no title: its own toolbar),
     hidden, mount(el, arg, os), receive?(el, arg), shown?(el), wake?(active, el), unmount?(el) } */
import about from "./about.js";
import projects from "./projects.js";
import browser from "./browser.js";
import discord from "./discord.js";
import music from "./music.js";
import games, { play } from "./games.js";
import guestbook from "./guestbook.js";
import contact from "./contact.js";
import setup from "./setup.js";
import terminal from "./terminal.js";
import settings from "./settings.js";
export const APPS = [about, projects, browser, discord, music, games, guestbook, contact, setup, terminal, settings, play];
