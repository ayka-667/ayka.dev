(function(){
/* ayka arcade: six small games, loaded on demand (the Games app, or the secret code on the keyboard).
   The field is a canvas, everything around it is HTML (styles: "arcade" in css/os.css). All sound is synthesized. */
"use strict";

var root = document.getElementById("game"), cv = document.getElementById("game-cv"), ctx = cv.getContext("2d");
var UI = '"Geist","Segoe UI",system-ui,sans-serif', MONO = '"Geist Mono","Cascadia Mono",Consolas,monospace';
var TAU = Math.PI * 2;
/* the colours of the desktop at night */
var C = { hi: "#fff6e2", fg: "#dfe8e6", dim: "#8ea0a3", green: "#7fd8b4", blue: "#82bdea", purple: "#a6dcd6",
	red: "#f0786a", yellow: "#f0cd92", orange: "#f2a65e", coral: "#ec8a6c", ink: "#0b1418" };

function load(k, d){ try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e){ return d; } }
function save(k, v){ try { localStorage.setItem(k, v); } catch (e){} }
var lite = function(){ return document.documentElement.classList.contains("lite"); };
var REDUCE = matchMedia("(prefers-reduced-motion: reduce)").matches;

function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
function lerp(a, b, k){ return a + (b - a) * k; }
function rnd(a, b){ return a + Math.random() * (b - a); }
function irnd(a, b){ return Math.floor(rnd(a, b + 1)); }
function pick(a){ return a[Math.floor(Math.random() * a.length)]; }
function num(n){ return Math.floor(n).toLocaleString("en-GB"); }
var SUFFIX = ["", "k", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
function fmt(n){
	if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : String(Math.floor(n));
	var i = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(n) / 3));
	var v = n / Math.pow(1000, i);
	return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + SUFFIX[i];
}

/* ================= sound ================= */
var AC = null, master, sfxBus, musIn, musBus, NB, LFO, muted = load("ayka-game-mute", "0") === "1";
function audio(){
	if (!AC){
		AC = window.__aykaAC || null;
		var A = window.AudioContext || window.webkitAudioContext;
		if (!AC && A) AC = new A();
		if (!AC) return;
		master = AC.createGain(); master.gain.value = muted ? 0 : 0.6; master.connect(AC.destination);
		sfxBus = AC.createGain(); sfxBus.gain.value = 0.65; sfxBus.connect(master);
		musBus = AC.createGain(); musBus.gain.value = 0.5; musBus.connect(master);
		/* everything melodic goes through a dark low-pass, like an old tape */
		var lp = AC.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2100; lp.Q.value = 0.6;
		musIn = AC.createGain(); musIn.gain.value = 1; musIn.connect(lp); lp.connect(musBus);
		NB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
		var d = NB.getChannelData(0);
		for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
		/* slow tape wobble shared by every note */
		LFO = AC.createGain(); LFO.gain.value = 7;
		var o = AC.createOscillator(); o.frequency.value = 0.45; o.connect(LFO); o.start();
	}
	if (AC.state === "suspended") AC.resume();
}
function mtof(n){ return 440 * Math.pow(2, (n - 69) / 12); }
function now(){ return AC ? AC.currentTime : 0; }
function tone(type, f0, f1, dur, vol, when, dest){
	if (!AC) return;
	var t = when || AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
	o.type = type;
	o.frequency.setValueAtTime(f0, t);
	if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
	g.gain.setValueAtTime(vol, t);
	g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
	o.connect(g); g.connect(dest || sfxBus);
	o.start(t); o.stop(t + dur + 0.03);
}
function noise(dur, vol, freq, when, dest, kind, q){
	if (!AC) return;
	var t = when || AC.currentTime, s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
	s.buffer = NB;
	f.type = kind || "lowpass";
	f.frequency.setValueAtTime(freq, t);
	if (q) f.Q.value = q;
	if (!kind) f.frequency.exponentialRampToValueAtTime(80, t + dur);
	g.gain.setValueAtTime(vol, t);
	g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
	s.connect(f); f.connect(g); g.connect(dest || sfxBus);
	s.start(t, Math.random() * Math.max(0, 1.9 - dur)); s.stop(t + dur + 0.03);
}
function arp(notes, gap, type, dur, vol){
	if (!AC) return;
	var t = AC.currentTime;
	notes.forEach(function(n, i){ tone(type || "square", mtof(n), 0, dur || 0.09, vol || 0.1, t + i * gap); });
}
/* electric piano: a tiny FM pair, soft attack, bell that fades into a round tone */
function ep(n, t, dur, vel, dest, bright){
	var f = mtof(n), car = AC.createOscillator(), mod = AC.createOscillator(), mg = AC.createGain(), g = AC.createGain();
	car.type = "sine"; mod.type = "sine";
	car.frequency.value = f; mod.frequency.value = f;
	car.detune.value = rnd(-6, 6);
	LFO.connect(car.detune);
	mg.gain.setValueAtTime(f * (bright || 1.4) * vel, t);
	mg.gain.exponentialRampToValueAtTime(f * 0.05 + 0.01, t + 0.7);
	mod.connect(mg); mg.connect(car.frequency);
	g.gain.setValueAtTime(0.0001, t);
	g.gain.linearRampToValueAtTime(0.085 * vel, t + 0.012);
	g.gain.setTargetAtTime(0.0001, t + dur, 0.12);
	car.connect(g); g.connect(dest || musIn);
	mod.start(t); car.start(t); mod.stop(t + dur + 0.8); car.stop(t + dur + 0.8);
}
var lastSfx = {};
function once(k, gap){ var t = now(); if (lastSfx[k] && t - lastSfx[k] < gap) return false; lastSfx[k] = t; return true; }
var SFX = {
	blip: function(){ tone("square", 660, 0, 0.05, 0.07); },
	move: function(){ tone("triangle", 520, 0, 0.04, 0.08); },
	select: function(){ arp([72, 79], 0.06, "square", 0.07, 0.08); },
	back: function(){ arp([67, 60], 0.06, "square", 0.07, 0.07); },
	type: function(){ tone("square", rnd(900, 1300), 0, 0.02, 0.03); },
	key: function(){ noise(0.025, 0.12, 4000, 0, 0, "bandpass", 1.5); tone("square", rnd(1500, 1800), 0, 0.012, 0.02); },
	err: function(){ tone("sawtooth", 140, 110, 0.12, 0.12); },
	shoot: function(){ if (once("shoot", 0.05)) tone("square", 1400, 500, 0.05, 0.03); },
	hit: function(){ if (once("hit", 0.04)) tone("square", 420, 180, 0.05, 0.06); },
	boom: function(){ noise(0.32, 0.4, 2600); tone("triangle", 170, 40, 0.26, 0.28); },
	bigboom: function(){ noise(1.1, 0.7, 4200); tone("sawtooth", 95, 22, 0.9, 0.26); },
	power: function(){ arp([72, 76, 79, 84, 88], 0.055, "square", 0.08, 0.09); },
	coin: function(){ arp([83, 88], 0.07, "square", 0.08, 0.07); },
	hurt: function(){ tone("sawtooth", 320, 55, 0.45, 0.22); noise(0.35, 0.32, 1600); },
	jump: function(){ tone("square", 300, 700, 0.12, 0.06); },
	land: function(){ noise(0.06, 0.12, 600); },
	bounce: function(p){ tone("triangle", p || 440, 0, 0.07, 0.14); },
	clink: function(){ tone("square", 1900, 1700, 0.05, 0.05); tone("triangle", 2600, 0, 0.12, 0.05); },
	eat: function(p){ tone("square", mtof(p || 72), mtof((p || 72) + 12), 0.08, 0.08); },
	level: function(){ arp([64, 68, 71, 76, 80, 83], 0.07, "square", 0.12, 0.08); },
	unlock: function(){
		arp([64, 66, 68, 71, 73, 76, 78, 80, 83, 88], 0.055, "square", 0.12, 0.08);
		var t = now() + 0.62;
		if (AC) [64, 68, 71, 75, 78].forEach(function(n, i){ ep(n, t + i * 0.025, 1.6, 0.9, sfxBus, 2); });
	},
	alarm: function(){ if (!AC) return; for (var i = 0; i < 6; i++) tone("square", i % 2 ? 660 : 880, 0, 0.16, 0.07, AC.currentTime + i * 0.2); },
	charge: function(){ tone("sawtooth", 90, 900, 1.0, 0.09); },
	laser: function(){ noise(0.8, 0.28, 1400); tone("sawtooth", 82, 70, 0.8, 0.18); },
	eshot: function(){ if (once("eshot", 0.05)) tone("triangle", 560, 260, 0.07, 0.045); },
	dive: function(){ tone("square", 900, 200, 0.25, 0.045); },
	over: function(){ if (!AC) return; var t = AC.currentTime + 0.45;
		[71, 67, 64, 59, 55].forEach(function(n, i){ ep(n, t + i * 0.22, 0.4, 0.9, sfxBus, 1.2); }); }
};

/* ================= music: lo-fi jazz loop, scheduled ahead on the audio clock ================= */
/* 8 bars in E: Emaj9 · D#m7 · G#m9 · C#9sus4 · F#m11 · B13 · Emaj7#11 · D#7#9 (borrowed and altered chords, no stock loop) */
var PROG = [
	{ b: 40, n: [56, 59, 63, 66] },
	{ b: 39, n: [54, 58, 61, 66] },
	{ b: 44, n: [54, 58, 59, 63] },
	{ b: 37, n: [54, 59, 61, 63] },
	{ b: 42, n: [52, 57, 59, 64] },
	{ b: 35, n: [51, 56, 57, 61] },
	{ b: 40, n: [56, 58, 63, 66] },
	{ b: 39, n: [55, 61, 66, 67] }
];
var COMP = [ [[0, 7], [7, 3], [10, 6]], [[0, 9], [11, 5]], [[2, 5], [7, 9]], [[0, 3], [3, 4], [10, 6]], [[0, 14]], [[0, 2], [6, 4], [12, 4]] ];
var PENTA = [64, 66, 68, 71, 73, 76, 78, 80, 83];
var BPM = 78, step = 0, nextT = 0, musTimer = 0, hiss = null, phrase = [];
function s16(){ return 60 / BPM / 4; }
function playStep(s, t){
	var bar = (s >> 4) % 8, i = s & 15, ch = PROG[bar], nx = PROG[(bar + 1) % 8], q = s16();
	if (i % 2) t += q * 0.3;                                   /* swing */
	t += rnd(-0.006, 0.006);                                   /* human */

	if (i === 0){
		ch.comp = pick(COMP);
		/* a short melodic answer now and then */
		phrase = [];
		if (bar % 2 === 1 && Math.random() < 0.55){
			var k = irnd(2, 5), at = irnd(2, 6), p = irnd(2, 6);
			for (var j = 0; j < k && at < 16; j++){ phrase.push([at, PENTA[p]]); at += pick([1, 2, 2, 3, 4]); p = clamp(p + pick([-2, -1, -1, 1, 1, 2]), 0, PENTA.length - 1); }
		}
	}
	/* keys (sometimes the next chord is pushed an eighth early, like a real player would) */
	function chord(c, len){
		var vel = rnd(0.55, 0.9);
		c.n.forEach(function(n, k){ ep(n, t + k * rnd(0.008, 0.02), q * len * 0.95, vel * (k === c.n.length - 1 ? 1 : 0.8)); });
	}
	(ch.comp || COMP[0]).forEach(function(c){ if (c[0] === i && !(i === 0 && ch.pushed)) chord(ch, c[1]); });
	if (i === 0) ch.pushed = false;
	if (i === 14 && Math.random() < 0.22){ nx.pushed = true; chord(nx, 4); }
	phrase.forEach(function(ph){ if (ph[0] === i) ep(ph[1], t, q * 2.2, rnd(0.45, 0.65), musIn, 2.2); });

	/* upright-ish bass */
	var bn = -1, bd = 0;
	if (i === 0){ bn = ch.b; bd = 6; }
	else if (i === 7 && Math.random() < 0.6){ bn = ch.b + pick([7, 12, 10]); bd = 3; }
	else if (i === 10){ bn = ch.b + pick([7, 0, 12]); bd = 3; }
	else if (i === 14 && Math.random() < 0.7){ bn = nx.b + pick([-1, 1, 2]); bd = 2; }
	if (bn > 0){
		var bt = AC.createOscillator(), bg = AC.createGain();
		bt.type = "triangle"; bt.frequency.value = mtof(bn); LFO.connect(bt.detune);
		bg.gain.setValueAtTime(0.0001, t); bg.gain.linearRampToValueAtTime(0.34, t + 0.02); bg.gain.setTargetAtTime(0.0001, t + q * bd * 0.9, 0.06);
		bt.connect(bg); bg.connect(musIn); bt.start(t); bt.stop(t + q * bd + 0.5);
	}

	/* boom bap */
	if (i === 0 || i === 10 || (i === 7 && Math.random() < 0.35)) tone("sine", 115, 42, 0.32, 0.62, t, musBus);
	if (i === 4 || i === 12){ noise(0.2, 0.22, 1800, t + 0.018, musBus, "bandpass", 0.9); tone("triangle", 200, 150, 0.08, 0.1, t + 0.018, musBus); }
	if (i % 2 === 0 || Math.random() < 0.22) noise(0.03, (i % 4 === 2 ? 0.07 : 0.045) * rnd(0.6, 1.1), 7500, t, musBus, "highpass");
	if (i === 14 && Math.random() < 0.3) noise(0.18, 0.04, 6000, t, musBus, "highpass");

	/* vinyl crackle */
	if (Math.random() < 0.35) noise(0.004, rnd(0.02, 0.09), 2500, t + rnd(0, q), musBus, "highpass");
}
function musicTick(){
	if (!AC) return;
	if (nextT < AC.currentTime) nextT = AC.currentTime + 0.05;
	while (nextT < AC.currentTime + 0.2){ playStep(step, nextT); nextT += s16(); step = (step + 1) % 128; }
}
function startMusic(){
	if (!AC || musTimer) return;
	nextT = AC.currentTime + 0.08;
	musTimer = setInterval(musicTick, 30);
	if (!hiss){
		hiss = AC.createBufferSource(); hiss.buffer = NB; hiss.loop = true;
		var f = AC.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 3200; f.Q.value = 0.4;
		var g = AC.createGain(); g.gain.value = 0.012;
		hiss.connect(f); f.connect(g); g.connect(musBus); hiss.start();
	}
}
function stopMusic(){
	clearInterval(musTimer); musTimer = 0;
	if (hiss){ try { hiss.stop(); } catch (e){} hiss = null; }
}
function toggleMute(){
	muted = !muted;
	save("ayka-game-mute", muted ? "1" : "0");
	if (master) master.gain.setTargetAtTime(muted ? 0 : 0.6, AC.currentTime, 0.02);
	drawSound();
}

/* ================= layout ================= */
/* world units: a game thinks in columns, cw is the size of one unit in pixels. RH is the height of a "row". */
var COLS = 56, FH = 60, RH = 2, DPR = 1, W = 1, H = 1, cw = 10, ox = 0, oy = 0, zoom = 1, BAR = 58, MW = .6;
function layout(g){
	g = g || MENU;
	zoom = root.offsetWidth ? root.getBoundingClientRect().width / root.offsetWidth || 1 : 1;       /* the desktop itself can be scaled */
	DPR = Math.min((devicePixelRatio || 1) * zoom, 2.5);
	W = root.clientWidth || innerWidth; H = root.clientHeight || innerHeight;
	cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
	/* a phone keyboard covers the bottom of the page: the words must stay above it */
	var vv = g.wantsText && window.visualViewport, hid = vv ? (root.getBoundingClientRect().bottom - vv.offsetTop - vv.height) / zoom : 0;
	var top = g.over ? 0 : BAR, side = g.over ? 0 : 12, room = H - top - (g.over ? 0 : 12) - (hid > 40 ? hid : 0);
	cw = Math.min((W - side * 2) / g.cols, room / g.minH);
	FH = Math.min(room / cw, g.maxH);
	COLS = g.wide ? clamp(W / cw, g.cols, g.wide) : g.cols;
	ox = (W - COLS * cw) / 2; oy = top + (room - FH * cw) * (g.wide ? 1 : .5);
	page(); ctx.font = "100px " + MONO; MW = ctx.measureText("M").width / 100 || .6;
	if (g.resize) g.resize();
}
/* world space for shapes, page space for text (fonts are only crisp there) */
function world(){ ctx.setTransform(DPR * cw, 0, 0, DPR * cw, DPR * (ox + sx), DPR * (oy + sy)); }
function page(){ ctx.setTransform(DPR, 0, 0, DPR, 0, 0); }
var sx = 0, sy = 0;

/* ================= drawing helpers ================= */
function label(s, x, y, size, col, o){
	o = o || {};
	ctx.save(); page();
	ctx.font = (o.w || 600) + " " + (size * cw).toFixed(2) + "px " + (o.mono ? MONO : UI);
	ctx.textAlign = o.align || "center"; ctx.textBaseline = "middle";
	if (o.a != null) ctx.globalAlpha = o.a;
	ctx.fillStyle = col; ctx.fillText(s, ox + sx + x * cw, oy + sy + y * cw);
	ctx.restore();
}
function disc(x, y, r, col){ ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
function oval(x, y, a, b, col, rot){ ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, a, b, rot || 0, 0, TAU); ctx.fill(); }
function rr(x, y, w, h, r){ r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function box(x, y, w, h, r, col){ rr(x, y, w, h, r); ctx.fillStyle = col; ctx.fill(); }
function line(pts, w, col){ ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = ctx.lineJoin = "round"; ctx.beginPath(); for (var i = 0; i < pts.length; i++) ctx[i ? "lineTo" : "moveTo"](pts[i][0], pts[i][1]); ctx.stroke(); }
function poly(pts, col){ ctx.fillStyle = col; ctx.beginPath(); for (var i = 0; i < pts.length; i++) ctx[i ? "lineTo" : "moveTo"](pts[i][0], pts[i][1]); ctx.closePath(); ctx.fill(); }
/* soft light: one small picture per colour, stretched and added */
var HALO = {};
function halo(x, y, r, col, a){
	if (lite()) return;
	var h = HALO[col];
	if (!h){
		h = HALO[col] = document.createElement("canvas"); h.width = h.height = 96;
		var g = h.getContext("2d"), q = g.createRadialGradient(48, 48, 0, 48, 48, 48), c = hex2rgb(col).join();
		q.addColorStop(0, "rgba(" + c + ",.9)"); q.addColorStop(.35, "rgba(" + c + ",.32)"); q.addColorStop(1, "rgba(" + c + ",0)");
		g.fillStyle = q; g.fillRect(0, 0, 96, 96);
	}
	var k = ctx.globalAlpha;
	ctx.globalAlpha = k * (a == null ? 1 : a); ctx.globalCompositeOperation = "lighter";
	ctx.drawImage(h, x - r, y - r, r * 2, r * 2);
	ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = k;
}
function hex2rgb(h){ var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function mix(a, b, k){
	var A = hex2rgb(a), B = hex2rgb(b);
	return "rgb(" + Math.round(lerp(A[0], B[0], k)) + "," + Math.round(lerp(A[1], B[1], k)) + "," + Math.round(lerp(A[2], B[2], k)) + ")";
}
/* the whole canvas, field or not */
function sheet(stops){
	page();
	var g = ctx.createLinearGradient(0, 0, 0, H);
	stops.forEach(function(s, i){ g.addColorStop(i / (stops.length - 1), s); });
	ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
	world();
}
/* the field as a panel */
function panel(col, rim, r){ rr(0, 0, COLS, FH, r || 1.4); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = rim || "rgba(255,255,255,.1)"; ctx.lineWidth = 1.2 / cw; ctx.stroke(); }

/* bonus signs, the same in every game. Drawn around 0,0 in a circle of radius 1 */
var SIGN = {
	spread: function(c){ [-1, 0, 1].forEach(function(k){ line([[k * .16, .5], [k * .62, -.46]], .2, c); }); },
	rapid: function(c){ [-.3, .3].forEach(function(d){ line([[-.42, d + .22], [0, d - .22], [.42, d + .22]], .2, c); }); },
	life: function(c){ heart(0, 0, .62, c); },
	bomb: function(c){ for (var i = 0; i < 8; i++){ var a = i * TAU / 8; line([[Math.cos(a) * .3, Math.sin(a) * .3], [Math.cos(a) * .62, Math.sin(a) * .62]], .17, c); } },
	multi: function(c){ disc(0, -.32, .23, c); disc(-.36, .28, .23, c); disc(.36, .28, .23, c); },
	wide: function(c){ line([[-.6, 0], [.6, 0]], .18, c); line([[-.36, -.27], [-.62, 0], [-.36, .27]], .18, c); line([[.36, -.27], [.62, 0], [.36, .27]], .18, c); },
	tiny: function(c){ line([[-.7, 0], [-.18, 0]], .18, c); line([[.7, 0], [.18, 0]], .18, c); line([[-.42, -.25], [-.16, 0], [-.42, .25]], .18, c); line([[.42, -.25], [.16, 0], [.42, .25]], .18, c); },
	laser: function(c){ poly([[.18, -.68], [-.42, .12], [-.04, .12], [-.18, .68], [.42, -.14], [.04, -.14]], c); },
	slow: function(c){ ctx.strokeStyle = c; ctx.lineWidth = .17; ctx.beginPath(); ctx.arc(0, 0, .52, 0, TAU); ctx.stroke(); line([[0, -.26], [0, .02], [.2, .14]], .16, c); }
};
function heart(x, y, s, col){
	ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y + s * .82);
	ctx.bezierCurveTo(x - s * 1.5, y - s * .1, x - s * .75, y - s * 1.05, x, y - s * .32);
	ctx.bezierCurveTo(x + s * .75, y - s * 1.05, x + s * 1.5, y - s * .1, x, y + s * .82); ctx.fill();
}
function token(x, y, sign, col, r){
	r = r || 1.45;
	halo(x, y, r * 2.1, col, .55);
	ctx.save(); ctx.translate(x, y); ctx.scale(r, r);
	disc(0, 0, 1, C.ink); ctx.globalAlpha *= .24; disc(0, 0, 1, col); ctx.globalAlpha /= .24;
	ctx.strokeStyle = col; ctx.lineWidth = .12; ctx.beginPath(); ctx.arc(0, 0, .94, 0, TAU); ctx.stroke();
	SIGN[sign](col); ctx.restore();
}

/* ================= shared fx ================= */
var FX = { parts: [], pops: [], shake: 0, flash: 0, warp: 0, stars: [] };
function burst(x, y, col, n, spd){
	if (lite() || REDUCE) n = Math.ceil(n / 3);
	for (var i = 0; i < n; i++){
		var a = Math.random() * TAU, v = rnd(0.2, 1) * spd, l = rnd(0.3, 0.9);
		FX.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: l, max: l, r: rnd(.14, .42), col: Math.random() < 0.3 ? C.hi : col });
	}
}
function pop(x, y, text, col){ FX.pops.push({ x: x, y: y, text: text, col: col || C.fg, life: 0.9 }); }
function shake(n){ if (!REDUCE) FX.shake = Math.max(FX.shake, n); }
function flash(n){ if (!REDUCE) FX.flash = Math.max(FX.flash, n); }
function clearFx(){ FX.parts = []; FX.pops = []; FX.shake = 0; FX.flash = 0; }
function updateFx(dt){
	FX.parts = FX.parts.filter(function(p){
		p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 2 * dt; p.vy *= 1 - 2 * dt;
		return (p.life -= dt) > 0;
	});
	FX.pops = FX.pops.filter(function(p){ p.y -= 5 * dt; return (p.life -= dt) > 0; });
	FX.shake = Math.max(0, FX.shake - dt * 30);
	FX.flash = Math.max(0, FX.flash - dt * 2.2);
}
function drawFx(){
	FX.parts.forEach(function(q){
		var k = q.life / q.max, r = q.r * (.4 + k * .6), v = .035;
		ctx.globalAlpha = Math.min(1, k * 1.6);
		line([[q.x - q.vx * v, q.y - q.vy * v], [q.x, q.y]], r * 2, q.col);
	});
	ctx.globalAlpha = 1;
	FX.pops.forEach(function(q){ label(q.text, clamp(q.x, 2.5, COLS - 2.5), q.y, 1.75, q.col, { a: Math.min(1, q.life * 2), w: 700 }); });
}
function newStar(y){ var l = Math.random(); var m = ox / cw; return { x: rnd(-m, COLS + m), y: y, l: l < 0.6 ? 0 : l < 0.9 ? 1 : 2, r: rnd(.7, 1.2) }; }
function updateStars(dt, speed){
	for (var i = FX.stars.length; i < 90; i++) FX.stars.push(newStar(Math.random() * 90));
	var sp = [3, 7, 15], boost = (speed || 1) * (1 + FX.warp * 8);
	FX.stars.forEach(function(s){ s.y += sp[s.l] * boost * dt; if (s.y > FH + 1){ s.x = newStar(0).x; s.y -= FH + 2 + Math.random() * 4; } });
	FX.warp = Math.max(0, FX.warp - dt * 0.7);
}
function drawStars(){
	FX.stars.forEach(function(s){
		if (s.y > FH + 1) return;
		ctx.globalAlpha = [.3, .5, .85][s.l];
		line([[s.x, s.y - FX.warp * (1 + s.l) * .9], [s.x, s.y]], [.14, .2, .28][s.l] * s.r, "#e6f1ef");
	});
	ctx.globalAlpha = 1;
}

/* ================= Bughunt: vertical shooter ================= */
var BUGHUNT = (function(){
	var G = {};
	var TYPES = {
		mite:   { w: 3, h: 2, col: C.green, hp: 1, pts: 100, speed: 9 },
		crawl:  { w: 4, h: 4, col: C.blue, hp: 2, pts: 200, speed: 6, shoot: 2.6 },
		dart:   { w: 3, h: 4, col: C.red, hp: 1, pts: 150, speed: 9 },
		glitch: { w: 3, h: 4, col: C.purple, hp: 3, pts: 300, speed: 5, shoot: 1.9 }
	};
	var PUPS = { S: { col: C.blue, name: "Spread shot", sign: "spread" }, R: { col: C.green, name: "Rapid fire", sign: "rapid" },
		"+": { col: C.red, name: "+1 life", sign: "life" }, B: { col: C.yellow, name: "Bomb", sign: "bomb" } };

	function start(){
		G.score = 0; G.wave = 0; G.lives = 3; G.combo = 0; G.comboT = 0;
		G.player = { x: COLS / 2 - 2.5, y: FH - 3 * RH - 4, w: 5, h: 3 * RH, inv: 1.5, dead: false };
		G.bullets = []; G.eb = []; G.enemies = []; G.pups = [];
		G.boss = null; G.queue = []; G.spawnT = 0; G.clearT = 0;
		G.spread = 0; G.rapid = 0; G.fireT = 0;
		FX.warp = 1;
		nextWave();
	}
	function nextWave(){
		G.wave++;
		G.clearT = 0;
		if (G.wave % 5 === 0){ spawnBoss(); return; }
		var n = Math.min(44, 6 + G.wave * 3), pool = ["mite", "mite", "mite"];
		if (G.wave >= 2) pool.push("crawl", "crawl");
		if (G.wave >= 3) pool.push("dart", "dart");
		if (G.wave >= 4) pool.push("glitch");
		if (G.wave >= 7) pool.push("glitch", "dart");
		G.queue = [];
		while (G.queue.length < n) G.queue.push(pick(pool));
		G.spawnT = 1.2;
		banner("Wave " + G.wave, C.hi, 1.6);
		SFX.level();
	}
	function spawnEnemy(type, x){
		var T = TYPES[type], w = T.w;
		var e = { type: type, T: T, w: w, h: T.h, hp: T.hp + Math.floor(G.wave / 6), t: 0,
			ph: Math.random() * 6.28, vx: (Math.random() < 0.5 ? -1 : 1) * rnd(4, 9), hitT: 0, jT: 0.8,
			sT: T.shoot ? T.shoot * rnd(0.4, 1.2) : 0, sp: T.speed * (1 + G.wave * 0.05) };
		e.x = x == null ? rnd(2, COLS - 2 - w) : x;
		e.x0 = e.x;
		e.y = -e.h - rnd(0, 2);
		e.ty = rnd(5, FH * 0.35);
		G.enemies.push(e);
		return e;
	}
	function spawnNext(){
		var type = G.queue.shift();
		if (type === "mite"){
			var x = rnd(7, COLS - 10);
			spawnEnemy("mite", x);
			for (var i = 1; i < 3 && G.queue[0] === "mite"; i++){ G.queue.shift(); spawnEnemy("mite", x).y -= i * RH * 1.6; }
		}
		else spawnEnemy(type);
	}
	function spawnBoss(){
		var n = G.wave / 5;
		G.boss = { x: COLS / 2 - 6.5, y: -5 * RH - 3, w: 13, h: 5 * RH, hp: 70 + 45 * (n - 1), t: 0, atkT: 2.4, atk: 0,
			hitT: 0, n: n, burst: 0, burstT: 0, laser: null, dying: 0, blinkT: 3 };
		G.boss.max = G.boss.hp;
		banner("The root bug is here", C.red, 2.6);
		SFX.alarm();
	}
	function eshot(x, y, vx, vy, col){ G.eb.push({ x: x, y: y, vx: vx, vy: vy, col: col || C.red }); }
	function aim(x, y, spd, da){
		var p = G.player, dx = p.x + p.w / 2 - x, dy = p.y + p.h / 2 - y, a = Math.atan2(dy, dx) + (da || 0);
		return [Math.cos(a) * spd, Math.sin(a) * spd];
	}
	function eSpeed(){ return 19 + G.wave * 0.6; }
	function playerFire(){
		var p = G.player, cx = p.x + 2, y = p.y - RH * 0.6;
		G.bullets.push({ x: cx, y: y, vx: 0, vy: -78 });
		if (G.spread > 0){
			G.bullets.push({ x: cx - 1, y: y + 0.5, vx: -16, vy: -74 });
			G.bullets.push({ x: cx + 1, y: y + 0.5, vx: 16, vy: -74 });
		}
		G.fireT = G.rapid > 0 ? 0.085 : 0.16;
		SFX.shoot();
	}
	function kill(e, noDrop){
		if (e.dead) return;
		e.dead = true;
		G.combo = G.comboT > 0 ? Math.min(8, G.combo + 1) : 1;
		G.comboT = 1.4;
		var pts = e.T.pts * G.combo, cx = e.x + e.w / 2, cy = e.y + e.h / 2;
		G.score += pts;
		pop(cx, e.y, "+" + num(pts), G.combo > 1 ? C.yellow : C.fg);
		burst(cx, cy, e.T.col, 18, 24);
		shake(2.5);
		SFX.boom();
		if (!noDrop && Math.random() < 0.075) drop(cx, cy);
	}
	function drop(x, y, k){ G.pups.push({ k: k || pick(["S", "R", "S", "R", "+", "B"]), x: x - 1.5, y: y, w: 3, h: RH, t: 0 }); }
	function hurt(){
		var p = G.player;
		if (p.inv > 0 || mode !== "play") return;
		G.lives--;
		p.inv = 2.2;
		G.spread = G.rapid = 0;
		shake(10); flash(0.45);
		burst(p.x + 2.5, p.y + p.h / 2, C.red, 30, 30);
		SFX.hurt();
		if (G.lives <= 0){
			p.dead = true;
			burst(p.x + 2.5, p.y + p.h / 2, C.orange, 60, 40);
			burst(p.x + 2.5, p.y + p.h / 2, C.hi, 30, 20);
			SFX.bigboom();
			gameOver(G.score);
		}
	}
	function bomb(){
		G.enemies.forEach(function(e){ kill(e, true); });
		G.eb = [];
		if (G.boss && !G.boss.dying){ G.boss.hp -= 18; G.boss.hitT = 0.2; if (G.boss.hp <= 0) bossDie(); }
		flash(1); shake(14);
		SFX.bigboom();
	}
	function collect(u){
		var P = PUPS[u.k];
		if (u.k === "S") G.spread = 12;
		else if (u.k === "R") G.rapid = 12;
		else if (u.k === "+") G.lives = Math.min(5, G.lives + 1);
		else bomb();
		G.score += 50;
		pop(u.x + 1.5, u.y - 1, P.name, P.col);
		SFX.power();
	}
	function bossDie(){
		var b = G.boss;
		b.dying = 1.8; b.laser = null;
		G.eb = [];
		G.score += 5000 * b.n;
		pop(b.x + 6, b.y, "+" + num(5000 * b.n), C.yellow);
		SFX.bigboom();
	}
	function hitRect(px, py, e, m){ m = m || 0; return px > e.x - m && px < e.x + e.w + m && py > e.y - m && py < e.y + e.h + m; }
	function overlap(a, b){ return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

	function update(dt){
		var p = G.player;
		updateStars(dt);
		var dx = (K.r ? 1 : 0) - (K.l ? 1 : 0), dy = (K.d ? 1 : 0) - (K.u ? 1 : 0);
		if (dx && dy){ dx *= 0.72; dy *= 0.72; }
		p.x = clamp(p.x + dx * 36 * dt, 0, COLS - p.w);
		p.y = clamp(p.y + dy * 32 * dt, FH * 0.3, FH - p.h - 0.5);
		p.tilt = lerp(p.tilt || 0, dx, Math.min(1, dt * 10));
		p.inv = Math.max(0, p.inv - dt);
		G.spread = Math.max(0, G.spread - dt);
		G.rapid = Math.max(0, G.rapid - dt);
		G.comboT = Math.max(0, G.comboT - dt);
		if (!G.comboT) G.combo = 0;
		if ((G.fireT -= dt) <= 0) playerFire();

		if (G.queue.length && (G.spawnT -= dt) <= 0){
			spawnNext();
			G.spawnT = Math.max(0.28, 1.05 - G.wave * 0.06) * rnd(0.7, 1.3);
		}

		G.enemies.forEach(function(e){
			e.t += dt; e.hitT -= dt;
			if (e.type === "mite"){ e.y += e.sp * dt; e.x = clamp(e.x0 + Math.sin(e.t * 2.2 + e.ph) * 5, 0, COLS - e.w); }
			else if (e.type === "crawl"){
				e.y += e.sp * dt; e.x += e.vx * dt;
				if (e.x < 0 || e.x > COLS - e.w){ e.vx *= -1; e.x = clamp(e.x, 0, COLS - e.w); }
			}
			else if (e.type === "glitch"){
				e.y += (e.y < e.ty ? e.sp * 2.4 : e.sp * 0.22) * dt;
				if ((e.jT -= dt) <= 0){
					e.jT = rnd(0.5, 1.1);
					burst(e.x + 1.5, e.y + e.h / 2, C.purple, 6, 10);
					e.x = clamp(e.x + rnd(-8, 8), 0, COLS - e.w);
				}
			}
			else if (e.type === "dart"){
				if (!e.dive){
					if (e.y < e.ty) e.y += e.sp * 2 * dt;
					else if ((e.wait = (e.wait || 0) + dt) > 0.55){
						e.dive = true;
						var v = aim(e.x + 1.5, e.y + e.h / 2, 40);
						e.dvx = v[0]; e.dvy = v[1];
						SFX.dive();
					}
				}
				else { e.x += e.dvx * dt; e.y += e.dvy * dt; }
			}
			if (e.T.shoot && e.y > 0 && e.y < FH * 0.65 && (e.sT -= dt) <= 0){
				e.sT = e.T.shoot * rnd(0.7, 1.3) / (1 + G.wave * 0.04);
				var cx = e.x + e.w / 2 - 0.5, cy = e.y + e.h;
				if (e.type === "crawl"){ var a = aim(cx, cy, eSpeed()); eshot(cx, cy, a[0], a[1], C.blue); }
				else [-0.35, 0, 0.35].forEach(function(da){ eshot(cx, cy, Math.sin(da) * eSpeed(), Math.cos(da) * eSpeed(), C.purple); });
				SFX.eshot();
			}
			if (e.y > FH + 3 || e.x < -8 || e.x > COLS + 8 || e.y < -40) e.dead = true;
		});

		var b = G.boss;
		if (b){
			b.t += dt; b.hitT -= dt;
			if (b.dying){
				if (Math.random() < dt * 14){ burst(b.x + rnd(0, b.w), b.y + rnd(0, b.h), pick([C.purple, C.red, C.orange, C.hi]), 14, 22); shake(4); SFX.boom(); }
				if ((b.dying -= dt) <= 0){
					burst(b.x + b.w / 2, b.y + b.h / 2, C.purple, 80, 45);
					burst(b.x + b.w / 2, b.y + b.h / 2, C.hi, 40, 25);
					drop(b.x + b.w / 2, b.y + b.h / 2, "+"); drop(b.x + b.w / 2 + 4, b.y + b.h / 2, pick(["S", "R"]));
					G.boss = null; flash(0.8); shake(16);
					SFX.bigboom();
					banner("Root bug fixed", C.green, 2);
				}
			}
			else {
				var ty = 8;
				if (b.y < ty) b.y = Math.min(ty, b.y + 9 * dt);
				else {
					if (!b.laser) b.x = COLS / 2 - 6.5 + Math.sin(b.t * (0.55 + b.n * 0.08)) * (COLS / 2 - 9);
					if (b.burst > 0 && (b.burstT -= dt) <= 0){
						b.burst--; b.burstT = 0.13;
						[-0.18, 0, 0.18].forEach(function(da){ var a = aim(b.x + 6, b.y + b.h, eSpeed() + 4, da); eshot(b.x + 6, b.y + b.h, a[0], a[1], C.red); });
						SFX.eshot();
					}
					if (b.laser){
						var L = b.laser;
						L.t += dt;
						if (!L.fired && L.t > 1){ L.fired = true; SFX.laser(); shake(6); }
						if (L.t > 1 && L.t < 1.8 && Math.abs(G.player.x + G.player.w / 2 - (L.x + 0.5)) < 2) hurt();
						if (L.t > 1.85) b.laser = null;
					}
					else if ((b.atkT -= dt) <= 0){
						var kind = b.atk++ % 3, cx = b.x + 6, cy = b.y + b.h * 0.55;
						if (kind === 0){
							var k = 14 + b.n * 3;
							for (var i = 0; i < k; i++){ var an = i / k * 6.283 + b.t; eshot(cx, cy, Math.cos(an) * 15, Math.sin(an) * 12 + 4, C.purple); }
							SFX.eshot();
						}
						else if (kind === 1){ b.burst = 4 + b.n; b.burstT = 0; }
						else { b.laser = { t: 0, x: cx }; SFX.charge(); }
						b.atkT = Math.max(1.1, 2.3 - b.n * 0.25);
					}
				}
				if ((b.blinkT -= dt) < -0.14) b.blinkT = rnd(2, 4.5);
			}
		}

		G.bullets = G.bullets.filter(function(u){
			u.x += u.vx * dt; u.y += u.vy * dt;
			if (u.y < -2 || u.x < -2 || u.x > COLS + 2) return false;
			var px = u.x + 0.5, py = u.y + RH / 2;
			for (var i = 0; i < G.enemies.length; i++){
				var e = G.enemies[i];
				if (!e.dead && hitRect(px, py, e, 0.3)){
					e.hp--; e.hitT = 0.08;
					if (e.hp <= 0) kill(e); else SFX.hit();
					burst(px, py, C.hi, 3, 8);
					return false;
				}
			}
			if (G.boss && !G.boss.dying && G.boss.y > -2 && hitRect(px, py, { x: G.boss.x + 1, y: G.boss.y, w: 11, h: G.boss.h })){
				G.boss.hp--; G.boss.hitT = 0.06; G.score += 10;
				burst(px, py, C.purple, 3, 10);
				SFX.hit();
				if (G.boss.hp <= 0) bossDie();
				return false;
			}
			return true;
		});
		var hb = { x: p.x + 1.2, y: p.y + RH * 0.4, w: p.w - 2.4, h: p.h - RH * 0.8 };
		G.eb = G.eb.filter(function(u){
			u.x += u.vx * dt; u.y += u.vy * dt;
			if (u.y > FH + 2 || u.y < -6 || u.x < -2 || u.x > COLS + 2) return false;
			if (hitRect(u.x + 0.5, u.y + RH / 2, hb)){ hurt(); return false; }
			return true;
		});
		G.enemies.forEach(function(e){ if (!e.dead && overlap(e, hb)){ kill(e, true); hurt(); } });
		if (G.boss && !G.boss.dying && overlap({ x: G.boss.x + 2, y: G.boss.y, w: 9, h: G.boss.h }, hb)) hurt();
		G.enemies = G.enemies.filter(function(e){ return !e.dead; });

		G.pups = G.pups.filter(function(u){
			u.t += dt; u.y += 7 * dt;
			if (overlap(u, p)){ collect(u); return false; }
			return u.y < FH + 2;
		});

		if (mode === "play" && !G.queue.length && !G.enemies.length && !G.boss){
			if (!G.clearT) G.clearT = 1.3;
			else if ((G.clearT -= dt) <= 0) nextWave();
		}
	}


	/* ---- pictures. A bug looks down the screen, s is half its length */
	function legs(s, a, b, w, col, t){
		for (var i = -1; i < 2; i++) for (var k = -1; k < 2; k += 2){
			var m = Math.sin(t * 13 + i * 2 + k) * .13 * s;
			line([[k * a * s * .8, i * s * .34], [k * b * s * .8, i * s * .5 - .1 * s + m], [k * b * s, i * s * .62 + .12 * s + m]], w * s, col);
		}
	}
	var BUG = {
		mite: function(t, c){
			legs(1.35, .7, 1.16, .14, c[2], t);
			oval(0, 0, 1.02, 1.2, c[0]); disc(0, 1.1, .58, c[1]);
			line([[0, -1.1], [0, .7]], .12, c[1]); [[-.48, -.35], [.48, -.35], [-.45, .4], [.45, .4]].forEach(function(p){ disc(p[0], p[1], .2, c[1]); });
			disc(-.24, 1.3, .13, C.hi); disc(.24, 1.3, .13, C.hi);
		},
		crawl: function(t, c){
			legs(1.8, .72, 1.14, .12, c[2], t);
			line([[-.4, 1.6], [-.7, 2.35], [-.35, 2.6]], .2, c[1]); line([[.4, 1.6], [.7, 2.35], [.35, 2.6]], .2, c[1]);
			oval(0, -.2, 1.45, 1.75, c[0]); oval(0, 1.35, .95, .7, c[1]);
			ctx.save(); ctx.globalAlpha *= .22; oval(-.55, -.5, .5, 1, "#ffffff", .2); ctx.restore();
			line([[0, -1.9], [0, 1]], .13, c[1]); disc(-.4, 1.55, .17, C.hi); disc(.4, 1.55, .17, C.hi);
		},
		dart: function(t, c, e){
			var f = Math.sin(t * 40) * .25;
			ctx.save(); ctx.globalAlpha *= .5; oval(-1.05, -.5, .42, 1.25, C.hi, (e.dive ? .35 : .9) + f); oval(1.05, -.5, .42, 1.25, C.hi, -(e.dive ? .35 : .9) - f); ctx.restore();
			poly([[-.72, -1.1], [.72, -1.1], [.42, 1.2], [0, 2], [-.42, 1.2]], c[0]);
			line([[-.62, -.6], [.62, -.6]], .26, c[1]); line([[-.52, .15], [.52, .15]], .26, c[1]);
			disc(0, -1.35, .62, c[1]); disc(-.25, -1.5, .14, C.hi); disc(.25, -1.5, .14, C.hi);
		},
		glitch: function(t, c){
			for (var i = 0; i < 4; i++) for (var k = -1; k < 2; k += 2){
				var a = -.75 + i * .5, m = Math.sin(t * 9 + i * 1.7 + k) * .16;
				line([[0, 0], [k * 1.15, a - .55 + m], [k * 1.75, a * 1.5 + .4 + m]], .17, c[2]);
			}
			poly([[0, -1.5], [1.05, -.2], [0, 1.35], [-1.05, -.2]], c[0]); poly([[0, -.85], [.55, -.18], [0, .7], [-.55, -.18]], c[1]);
			disc(0, -.1, .22, C.hi);
		}
	};
	var SKIN = { mite: ["#7fd8b4", "#1f5a4a", "#55a98a"], crawl: ["#82bdea", "#24486b", "#5a90bd"], dart: ["#ec8a6c", "#7a3023", "#c4644a"], glitch: ["#c3ebe5", "#3f7f86", "#8fc9c6"], hit: ["#fff6e2", "#fff6e2", "#fff6e2"] };
	function drawBug(e){
		var sk = e.hitT > 0 ? SKIN.hit : SKIN[e.type], x = e.x + e.w / 2, y = e.y + e.h / 2;
		halo(x, y, 3.4, SKIN[e.type][0], .28);
		if (e.type === "glitch" && Math.sin(e.t * 7 + e.ph) > .75) [[-.5, C.red], [.5, C.blue]].forEach(function(o){ ctx.save(); ctx.globalAlpha = .45; ctx.translate(x + o[0], y); BUG.glitch(e.t, [o[1], o[1], o[1]]); ctx.restore(); });
		ctx.save(); ctx.translate(x, y);
		if (e.dive) ctx.rotate(Math.atan2(e.dvy, e.dvx) - Math.PI / 2);
		else if (e.type === "crawl") ctx.rotate(-e.vx * .03);
		BUG[e.type](e.t, sk, e); ctx.restore();
	}
	function drawBoss(b){
		var x = b.x + 6.5, y = b.y + 4.6, charge = b.laser && b.laser.t < 1.8, hot = charge ? clamp(b.laser.t, 0, 1) : 0, hit = b.hitT > 0;
		if (b.dying && Math.floor(T * 20) % 2) return;
		var shell = hit ? C.hi : "#4f8f8b", dark = hit ? C.hi : "#1d3f45", look = clamp((G.player.x + 2.5 - x) / 14, -1, 1);
		halo(x, y, 11, "#7fd8b4", .4);
		ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(b.t * 1.3) * .04);
		for (var i = -1; i < 2; i++) for (var k = -1; k < 2; k += 2){ var m = Math.sin(b.t * 5 + i * 2 + k) * .35; line([[k * 4, i * 1.9], [k * 6.3, i * 2.3 - .9 + m], [k * 7.4, i * 2.8 + 1.1 + m]], .5, hit ? C.hi : "#37696b"); }
		line([[-1.1, 3.6], [-2.2, 5.1], [-1, 6]], .62, hit ? C.hi : "#37696b"); line([[1.1, 3.6], [2.2, 5.1], [1, 6]], .62, hit ? C.hi : "#37696b");
		oval(0, -.6, 5.3, 4.6, shell); oval(0, 2.7, 3.1, 1.9, dark);
		ctx.save(); ctx.globalAlpha *= .2; oval(-2.2, -1.9, 1.5, 2.3, "#ffffff", .45); ctx.restore();
		line([[0, -5], [0, 1.2]], .28, dark); line([[-4.6, -2.2], [-1.5, -1.2]], .24, dark); line([[4.6, -2.2], [1.5, -1.2]], .24, dark); line([[-4.8, .4], [-1.6, .5]], .24, dark); line([[4.8, .4], [1.6, .5]], .24, dark);
		var ec = hot ? C.red : C.yellow, open = b.blinkT < 0 && !charge ? .12 : 1;
		[-1.35, 1.35].forEach(function(k){ halo(k, 2.9, 1.8 + hot * 3, ec, .8); oval(k, 2.9, .82, .82 * open, ec); if (open === 1) disc(k + look * .3, 3, .32, C.ink); });
		ctx.restore();
	}
	function drawShip(p){
		var x = p.x + 2.5, y = p.y + 3, f = .8 + Math.random() * .5, on = G.spread > 0 ? C.blue : G.rapid > 0 ? C.green : C.yellow;
		halo(x, y + 2.6, 3.6, C.orange, .6); halo(x, y, 4.6, C.yellow, .22);
		ctx.save(); ctx.translate(x, y); ctx.rotate((p.tilt || 0) * .22); ctx.scale(1 - Math.abs(p.tilt || 0) * .12, 1);
		poly([[-.6, 1.5], [.6, 1.5], [0, 2.6 + f * 1.4]], C.orange); poly([[-.32, 1.5], [.32, 1.5], [0, 2 + f * .8]], C.hi);
		poly([[0, -3.1], [-2.4, 2.2], [0, 1.1]], "#fff3d8"); poly([[0, -3.1], [2.4, 2.2], [0, 1.1]], "#d9bd8b");
		line([[-2.1, 2.1], [-2.1, .9]], .3, on); line([[2.1, 2.1], [2.1, .9]], .3, on);
		oval(0, -.35, .42, .85, "#22424a"); ctx.restore();
	}
	function draw(){
		var p = G.player;
		sheet(["#081116", "#112a33", "#0c1a20"]);
		halo(COLS * .82, FH * .22, 26, "#4fa394", .3); halo(COLS * .1, FH * .75, 22, "#3f7ea0", .2);
		drawStars();
		if (ox > 14){ ctx.globalAlpha = .1; line([[-.6, -2], [-.6, FH + 2]], 1.4 / cw, "#ffffff"); line([[COLS + .6, -2], [COLS + .6, FH + 2]], 1.4 / cw, "#ffffff"); ctx.globalAlpha = 1; }
		G.pups.forEach(function(u){ token(u.x + 1.5, u.y + 1, PUPS[u.k].sign, PUPS[u.k].col); });
		var b = G.boss;
		if (b && b.laser){
			var L = b.laser, lx = L.x + .5, top = b.y + b.h - 1;
			if (L.t < 1){ ctx.globalAlpha = .15 + L.t * .3; box(lx - 1.9 * (1 - L.t * .6), top, 3.8 * (1 - L.t * .6), FH, 0, C.red); ctx.globalAlpha = 1; }
			else if (L.t < 1.8){
				var w = 1.7 + Math.sin(T * 60) * .3, q = ctx.createLinearGradient(lx - w * 2, 0, lx + w * 2, 0);
				q.addColorStop(0, "rgba(240,120,106,0)"); q.addColorStop(.3, "rgba(240,120,106,.85)"); q.addColorStop(.5, "#fff6e2"); q.addColorStop(.7, "rgba(240,120,106,.85)"); q.addColorStop(1, "rgba(240,120,106,0)");
				ctx.fillStyle = q; ctx.fillRect(lx - w * 2, top, w * 4, FH);
			}
		}
		G.enemies.forEach(drawBug);
		if (b) drawBoss(b);
		G.bullets.forEach(function(u){ var k = 1.5 / Math.hypot(u.vx, u.vy), x = u.x + .5, y = u.y + 1; line([[x - u.vx * k, y - u.vy * k], [x, y]], .42, G.spread > 0 && u.vx ? C.blue : C.yellow); });
		G.eb.forEach(function(u){ var x = u.x + .5, y = u.y + 1; halo(x, y, 1.9, u.col, .75); disc(x, y, .58, u.col); disc(x, y, .27, C.hi); });
		if (!p.dead && !(p.inv > 0 && Math.floor(T * 14) % 2)) drawShip(p);
		drawFx();
	}
	function hud(){
		var b = G.boss, x = [];
		if (G.combo > 1) x.push(["Combo x" + G.combo, C.yellow]);
		if (G.spread > 0) x.push(["Spread shot " + Math.ceil(G.spread) + "s", C.blue]);
		if (G.rapid > 0) x.push(["Rapid fire " + Math.ceil(G.rapid) + "s", C.green]);
		return { score: G.score, mid: "Wave " + G.wave, lives: G.lives, tags: x, boss: b && !b.dying && b.y > -4 ? ["Root bug", b.hp / b.max] : null };
	}

	function ptr(type, x, y, dx, dy, o){
		if (type !== "move" || !o.down || !G.player) return;
		var p = G.player, s = o.touch ? 1.5 : 1;
		p.x = clamp(p.x + dx * s, 0, COLS - p.w);
		p.y = clamp(p.y + dy * s, FH * 0.3, FH - p.h - 0.5);
	}

	return {
		id: "bughunt", name: "Bughunt", cols: 56, minH: 60, maxH: 81, over: true, hiKey: "ayka-game-hi",
		hint: "Move with the arrows, WASD, ZQSD or by dragging. The ship fires by itself.",
		start: start, update: update, draw: draw, hud: hud, ptr: ptr,
		resize: function(){ if (G.player) G.player.y = clamp(G.player.y, FH * 0.3, FH - G.player.h - 0.5); },
		overLines: function(){ return ["Wave " + G.wave]; }
	};
})();

/* ================= Serpent: grid snake with levels, walls, portals ================= */
var SERPENT = (function(){
	var GW = 30, GH = 20, S = {};
	var EAT = [64, 66, 68, 71, 73, 76, 78, 80, 83, 85, 88];
	function X(c){ return c * 2; }
	function Y(r){ return r * RH; }
	function key(c, r){ return c + "," + r; }
	function onSnake(c, r, skipTail){
		for (var i = 0; i < S.snake.length - (skipTail ? 1 : 0); i++) if (S.snake[i].c === c && S.snake[i].r === r) return true;
		return false;
	}
	function isItem(c, r){
		return [S.food, S.gold, S.slow].some(function(it){ return it && it.c === c && it.r === r; }) ||
			(S.portals && S.portals.some(function(p){ return p.c === c && p.r === r; }));
	}
	function free(c, r){ return c > 0 && r > 0 && c < GW - 1 && r < GH - 1 && !S.blocks[key(c, r)] && !onSnake(c, r) && !isItem(c, r); }
	function rndFree(margin){
		var h = S.snake[0];
		for (var t = 0; t < 600; t++){
			var c = irnd(1, GW - 2), r = irnd(1, GH - 2);
			if (free(c, r) && Math.abs(c - h.c) + Math.abs(r - h.r) >= (margin || 0)) return { c: c, r: r, t: 0 };
		}
		return null;
	}
	function start(){
		S = { snake: [{ c: 9, r: 10 }, { c: 8, r: 10 }, { c: 7, r: 10 }, { c: 6, r: 10 }], dir: { x: 1, y: 0 }, q: [], tick: 0, iv: 0.12,
			level: 1, eaten: 0, score: 0, blocks: {}, food: null, gold: null, slow: null, slowT: 0, portals: null, grow: 0, dying: -1, streak: 0, lastEat: 0, t: 0 };
		S.food = rndFree(3);
		banner("Level 1", C.hi, 1.3);
	}
	function turn(x, y){
		var last = S.q.length ? S.q[S.q.length - 1] : S.dir;
		if ((x === -last.x && y === -last.y) || (x === last.x && y === last.y) || S.q.length > 2) return;
		S.q.push({ x: x, y: y });
		SFX.move();
	}
	function levelUp(){
		S.level++;
		S.iv = Math.max(0.055, S.iv * 0.9);
		var n = 2 + S.level;
		for (var i = 0; i < n; i++){
			var p = rndFree(6);
			if (!p) break;
			S.blocks[key(p.c, p.r)] = 1;
			if (Math.random() < 0.5){ var q = { c: p.c + pick([-1, 1]), r: p.r }; if (free(q.c, q.r)) S.blocks[key(q.c, q.r)] = 1; }
		}
		if (S.level >= 3){
			var a = rndFree(5), b = a && rndFree(5);
			if (a && b) S.portals = [a, b];
		}
		banner("Level " + S.level, C.green, 1.4);
		SFX.level();
		flash(0.25);
	}
	function eat(it, kind){
		var cx = X(it.c) + 1, cy = Y(it.r) + RH / 2;
		S.streak = S.t - S.lastEat < 3 ? S.streak + 1 : 0;
		S.lastEat = S.t;
		var mult = 1 + Math.min(4, S.streak) * 0.5;
		if (kind === "food"){
			var pts = Math.round(10 * S.level * mult);
			S.score += pts; S.eaten++; S.grow += 1;
			pop(cx, cy - 1, "+" + pts, S.streak ? C.yellow : C.fg);
			burst(cx, cy, C.yellow, 10, 14);
			SFX.eat(EAT[S.eaten % EAT.length]);
			S.food = rndFree(3);
			if (!S.gold && Math.random() < 0.22) S.gold = rndFree(6);
			if (!S.slow && S.level >= 2 && Math.random() < 0.08) S.slow = rndFree(6);
			if (S.eaten % 6 === 0) levelUp();
		}
		else if (kind === "gold"){
			var g = 60 * S.level;
			S.score += g; S.grow += 3; S.gold = null;
			pop(cx, cy - 1, "+" + g, C.orange);
			burst(cx, cy, C.orange, 22, 20);
			SFX.coin(); shake(3);
		}
		else {
			S.slowT = 7; S.slow = null;
			pop(cx, cy - 1, "Slow motion", C.blue);
			burst(cx, cy, C.blue, 16, 16);
			SFX.power();
		}
	}
	function die(){
		S.dying = 0;
		shake(8); flash(0.35);
		SFX.hurt();
	}
	function step(){
		if (S.q.length) S.dir = S.q.shift();
		var h = S.snake[0], c = h.c + S.dir.x, r = h.r + S.dir.y;
		if (S.portals){
			for (var i = 0; i < 2; i++){
				var p = S.portals[i];
				if (p.c === c && p.r === r){
					var o = S.portals[1 - i];
					c = o.c + S.dir.x; r = o.r + S.dir.y;
					burst(X(o.c) + 1, Y(o.r) + RH / 2, C.purple, 10, 12);
					SFX.blip();
					break;
				}
			}
		}
		if (c <= 0 || r <= 0 || c >= GW - 1 || r >= GH - 1 || S.blocks[key(c, r)] || onSnake(c, r, S.grow === 0)){ die(); return; }
		S.snake.unshift({ c: c, r: r });
		S.tail = null;
		if (S.grow > 0) S.grow--; else S.tail = S.snake.pop();
		if (S.food && S.food.c === c && S.food.r === r) eat(S.food, "food");
		else if (S.gold && S.gold.c === c && S.gold.r === r) eat(S.gold, "gold");
		else if (S.slow && S.slow.c === c && S.slow.r === r) eat(S.slow, "slow");
	}
	function update(dt){
		S.t += dt;
		if (S.dying >= 0){
			S.dying += dt;
			var n = Math.floor(S.dying / 0.035);
			while (S.snake.length && n > (S.boomed || 0)){
				var s = S.snake.shift();
				S.boomed = (S.boomed || 0) + 1;
				burst(X(s.c) + 1, Y(s.r) + RH / 2, skin(S.boomed / 30), 6, 14);
				if (S.boomed % 3 === 1) SFX.hit();
			}
			if (!S.snake.length && S.dying > 0.6 + (S.boomed || 0) * 0.035){ S.dying = -2; gameOver(S.score); }
			return;
		}
		if (S.dying === -2) return;
		S.slowT = Math.max(0, S.slowT - dt);
		var iv = S.iv * (S.slowT > 0 ? 1.7 : 1);
		S.tick += dt;
		while (S.tick >= iv && S.dying < 0){ S.tick -= iv; step(); }
		[["gold", 7], ["slow", 8]].forEach(function(k){ var it = S[k[0]]; if (it && (it.t += dt) > k[1]) S[k[0]] = null; });
	}	var SKN = ["#d6f3b6", "#9bd883", "#5fbf8f", "#3f9a92"];
	function skin(k){ k = clamp(k, 0, .999) * (SKN.length - 1); var i = Math.floor(k); return mix(SKN[i], SKN[i + 1], k - i); }
	function near(a, b){ return Math.abs(a.c - b.c) + Math.abs(a.r - b.r) === 1; }
	function bodyPath(){                          /* where the snake is between two steps, in world units */
		var s = S.snake, n = s.length, f = S.dying >= 0 ? 1 : clamp(S.tick / (S.iv * (S.slowT > 0 ? 1.7 : 1)), 0, 1), P = [];
		function at(c, r){ return [c * 2 + 1, r * 2 + 1]; }
		var h = s[0], b = s[1];
		if (b && near(h, b)) P.push(at(lerp(b.c, h.c, f), lerp(b.r, h.r, f)));
		else P.push(at(h.c - S.dir.x * (1 - f), h.r - S.dir.y * (1 - f)), null);
		for (var i = 1; i < n; i++){ if (i > 1 && !near(s[i], s[i - 1])) P.push(null); P.push(at(s[i].c, s[i].r)); }
		if (S.tail && n && near(S.tail, s[n - 1]) && f < 1) P.push(at(lerp(S.tail.c, s[n - 1].c, f), lerp(S.tail.r, s[n - 1].r, f)));
		return P;
	}
	function draw(){
		sheet(["#0b1713", "#14281f", "#0a1410"]);
		panel("#1d3a2d");
		box(2, 2, COLS - 4, FH - 4, .8, "#12241c");
		ctx.fillStyle = "rgba(190,235,205,.032)";
		for (var r = 1; r < GH - 1; r++) for (var c = 1 + r % 2; c < GW - 1; c += 2) ctx.fillRect(c * 2, r * 2, 2, 2);
		for (var bk in S.blocks){ var p = bk.split(","); box(p[0] * 2 + .12, p[1] * 2 + .12, 1.76, 1.76, .45, "#0a1511"); box(p[0] * 2 + .12, p[1] * 2 + .12, 1.76, 1.46, .45, "#476b5a"); box(p[0] * 2 + .4, p[1] * 2 + .32, 1.2, .3, .15, "rgba(255,255,255,.18)"); }
		if (S.portals) S.portals.forEach(function(p, i){
			var x = p.c * 2 + 1, y = p.r * 2 + 1; halo(x, y, 2.8, C.purple, .7); disc(x, y, .55, "#071210");
			for (var j = 0; j < 3; j++){ ctx.strokeStyle = C.purple; ctx.lineWidth = .2; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(x, y, .85, T * 3 * (i ? -1 : 1) + j * TAU / 3, T * 3 * (i ? -1 : 1) + j * TAU / 3 + 1.3); ctx.stroke(); }
		});
		function item(it, fn){ if (!it) return; ctx.save(); ctx.translate(it.c * 2 + 1, it.r * 2 + 1); fn(); ctx.restore(); }
		item(S.food, function(){ var s = 1 + Math.sin(T * 5) * .06; halo(0, 0, 2.6, C.orange, .55); ctx.scale(s, s); disc(0, .1, .74, "#ee9a4d"); oval(-.24, -.14, .2, .28, "rgba(255,255,255,.5)", .5); line([[0, -.6], [.1, -.98]], .15, "#7a4a22"); oval(.42, -.9, .34, .16, "#8fd08a", -.4); });
		if (S.gold && !(S.gold.t > 5 && Math.floor(T * 10) % 2)) item(S.gold, function(){ halo(0, 0, 3.4, C.yellow, .8); ctx.scale(Math.max(.18, Math.abs(Math.cos(T * 3))), 1); disc(0, 0, .95, "#c9964a"); disc(0, 0, .74, C.yellow); disc(0, 0, .36, "#c9964a"); });
		if (S.slow && !(S.slow.t > 6 && Math.floor(T * 10) % 2)) item(S.slow, function(){ token(0, 0, "slow", C.blue, .95); });

		if (S.snake.length){
			var P = bodyPath(), n = P.length, head = P[0];
			for (var pass = 0; pass < 2; pass++) for (var i = n - 1; i > 0; i--){
				if (!P[i] || !P[i - 1]){ if (pass && P[i] && !P[i + 1]) disc(P[i][0], P[i][1], .7, skin(i / Math.max(12, n))); continue; }
				var w = 1.5 * (i > n - 4 ? .55 + (n - i) * .13 : 1);
				if (!pass){ line([P[i], P[i - 1]], w + .34, "#0b1813"); continue; }
				for (var q = 0; q < 4; q++){ var A = P[i], Z = P[i - 1], k0 = q / 4, k1 = (q + 1) / 4; line([[lerp(A[0], Z[0], k0), lerp(A[1], Z[1], k0)], [lerp(A[0], Z[0], k1), lerp(A[1], Z[1], k1)]], w, skin((i - k1) / Math.max(12, n))); }
			}
			ctx.globalAlpha = .2; for (i = n - 2; i > 0; i--) if (P[i] && P[i - 1]) line([P[i], P[i - 1]], .28, "#ffffff"); ctx.globalAlpha = 1;
			var d = S.dir; halo(head[0], head[1], 3, "#9bd883", .4);
			ctx.save(); ctx.translate(head[0], head[1]); ctx.rotate(Math.atan2(d.y, d.x));
			if (S.dying < 0 && T % 1.6 < .28) line([[.8, 0], [1.5, 0], [1.85, .22]], .14, C.red);
			oval(.12, 0, 1.12, .98, "#0b1813"); oval(.12, 0, .98, .84, SKN[0]);
			[-1, 1].forEach(function(k){ if (S.dying >= 0) { line([[.2, k * .3], [.52, k * .56]], .12, C.ink); line([[.52, k * .3], [.2, k * .56]], .12, C.ink); } else { disc(.36, k * .43, .25, "#ffffff"); disc(.46, k * .43, .13, C.ink); } });
			ctx.restore();
		}
		drawFx();
	}
	function hud(){
		var x = [["Length " + (S.snake.length || S.boomed || 0), C.green]];
		if (S.slowT > 0) x.push(["Slow motion " + Math.ceil(S.slowT) + "s", C.blue]);
		if (S.streak > 0 && S.t - S.lastEat < 3) x.push(["x" + (1 + Math.min(4, S.streak) * .5).toFixed(1), C.yellow]);
		return { score: S.score, mid: "Level " + S.level, tags: x };
	}

	var sw = null;
	function ptr(type, x, y){
		if (type === "down") sw = { x: x, y: y };
		else if (type === "up") sw = null;
		else if (type === "move" && sw){
			var dx = x - sw.x, dy = (y - sw.y);
			if (Math.max(Math.abs(dx), Math.abs(dy)) > 2.5){
				if (Math.abs(dx) > Math.abs(dy)) turn(dx > 0 ? 1 : -1, 0); else turn(0, dy > 0 ? 1 : -1);
				sw = { x: x, y: y };
			}
		}
	}
	var DIRS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
	return {
		id: "serpent", name: "Serpent", cols: 60, minH: 40, maxH: 40,
		hint: "Turn with the arrows, WASD, ZQSD or a swipe. Eat fast to chain a multiplier.",
		start: start, update: update, draw: draw, hud: hud, ptr: ptr,
		key: function(e, down){ var d = DIRS[e.code]; if (d) e.preventDefault(); if (d && down && S.dying < 0){ turn(d[0], d[1]); return true; } return !!d; },
		overLines: function(){ return ["Level " + S.level + ", length " + (S.boomed || 0)]; }
	};
})();

/* ================= Breaker: paddle and ball ================= */
var BREAKER = (function(){
	var B = {}, NB = 11, BW = 5;
	var LEVELS = [
		["...........",
		 ".nnnnnnnnn.",
		 ".nnnnnnnnn.",
		 ".nnnnnnnnn.",
		 ".nnnnnnnnn."],
		["s.s.s.s.s.s",
		 "nnnnnnnnnnn",
		 ".nnnnnnnnn.",
		 "..nnnnnnn..",
		 "...nnennn..",
		 "....nnn...."],
		["xnnnnxnnnnx",
		 "nsssnnnsssn",
		 "nnennnnnenn",
		 "nsssnnnsssn",
		 "xnnnnxnnnnx"],
		["...sssss...",
		 ".ssnnnnnss.",
		 "snnn.e.nnns",
		 "snn.eee.nns",
		 "snnn.e.nnns",
		 ".ssnnnnnss.",
		 "...sssss..."],
		["nxnxnxnxnxn",
		 "nnnnnnnnnnn",
		 "sesesesesss",
		 "nnnnnnnnnnn",
		 "xnxnxnxnxnx",
		 "nnnnnnnnnnn"],
		["eeeeeeeeeee",
		 "sssssssssss",
		 "nnnnnnnnnnn",
		 "nnnnnnnnnnn",
		 "xx.xxxxx.xx",
		 "sssssssssss",
		 "nnnnnnnnnnn"]
	];
	var ROWC = ["#f0cd92", "#f2a65e", "#e98a56", "#dd7049", "#c95a45", "#a94a48", "#8d4351"];
	var PU = { M: { col: C.blue, name: "Multiball", sign: "multi" }, W: { col: C.green, name: "Wide paddle", sign: "wide" }, L: { col: C.red, name: "Laser", sign: "laser" },
		S: { col: C.blue, name: "Slow ball", sign: "slow" }, "+": { col: C.red, name: "+1 life", sign: "life" }, "-": { col: C.dim, name: "Tiny paddle", sign: "tiny" } };

	function top(){ return 3; }
	function brickRect(b){ return { x: 0.5 + b.c * BW, y: top() + b.r * RH * 1.15, w: BW, h: RH * 1.1 }; }
	function build(){
		var map = LEVELS[(B.level - 1) % LEVELS.length];
		B.bricks = [];
		map.forEach(function(row, r){
			for (var c = 0; c < NB; c++){
				var t = row[c];
				if (t === ".") continue;
				B.bricks.push({ c: c, r: r, t: t, hp: t === "s" ? 2 : t === "x" ? 1e9 : 1, col: ROWC[r % ROWC.length], hit: 0 });
			}
		});
	}
	function speed(){ return (30 + B.level * 2.2 + Math.min(14, B.hits * 0.12)) * (B.slowT > 0 ? 0.65 : 1); }
	function newBall(stuck){ return { x: B.px + B.pw / 2, y: B.py - RH * 0.6, vx: 0, vy: 0, stuck: stuck, off: rnd(-0.3, 0.3) }; }
	function pw(){ return B.wideT > 0 ? 13 : B.tinyT > 0 ? 6 : 9; }
	function start(){
		B = { level: 1, score: 0, lives: 3, hits: 0, chain: 0, pups: [], lasers: [], wideT: 0, tinyT: 0, laserT: 0, slowT: 0, fireT: 0, clearT: 0, autoT: 0 };
		B.pw = 9; B.px = COLS / 2 - 4.5; B.py = FH - 4;
		build();
		B.balls = [newBall(true)];
		banner("Level 1", C.hi, 1.4);
	}
	function launch(){
		B.balls.forEach(function(b){
			if (!b.stuck) return;
			b.stuck = false;
			var a = b.off * 0.9, v = speed();
			b.vx = Math.sin(a) * v; b.vy = -Math.cos(a) * v;
			SFX.bounce(520);
		});
	}
	function breakable(){ return B.bricks.some(function(b){ return b.t !== "x"; }); }
	function damage(b, chainOK){
		if (B.bricks.indexOf(b) < 0) return;
		if (b.t === "x"){ SFX.clink(); b.hit = 0.15; return; }
		b.hp--; b.hit = 0.12;
		var R = brickRect(b), cx = R.x + R.w / 2, cy = R.y + R.h / 2;
		if (b.hp > 0){ SFX.bounce(300 + (6 - b.r) * 40); return; }
		B.bricks.splice(B.bricks.indexOf(b), 1);
		if (chainOK) B.chain++;
		B.dry = 0;
		var pts = Math.round((b.t === "s" ? 25 : b.t === "e" ? 40 : 10) * B.level * (1 + Math.min(20, B.chain) * 0.1));
		B.score += pts;
		pop(cx, R.y, "+" + pts, B.chain > 4 ? C.yellow : C.fg);
		burst(cx, cy, b.col, 10, 16);
		tone("square", mtof(76 + (6 - b.r) * 2 + Math.min(12, B.chain)), 0, 0.07, 0.07);
		if (Math.random() < 0.14) B.pups.push({ k: pick(["M", "W", "L", "S", "M", "W", "+", "-"]), x: cx - 1.5, y: cy, w: 3, h: RH });
		if (b.t === "e"){
			shake(6); SFX.boom();
			burst(cx, cy, C.orange, 26, 24);
			B.bricks.filter(function(o){ return Math.abs(o.c - b.c) <= 1 && Math.abs(o.r - b.r) <= 1 && o.t !== "x"; })
				.forEach(function(o){ o.hp = 1; damage(o, true); });
		}
	}
	function hitBrick(x, y, r){
		for (var i = 0; i < B.bricks.length; i++){
			var R = brickRect(B.bricks[i]);
			if (x + r > R.x && x - r < R.x + R.w && y + r * 1.2 > R.y && y - r * 1.2 < R.y + R.h) return B.bricks[i];
		}
		return null;
	}
	function loseBall(){
		B.lives--;
		B.chain = 0;
		shake(8); flash(0.3);
		SFX.hurt();
		B.wideT = B.tinyT = B.laserT = B.slowT = 0;
		if (B.lives <= 0){ gameOver(B.score); return; }
		B.balls = [newBall(true)];
		B.autoT = 0;
	}
	function update(dt){
		B.wideT = Math.max(0, B.wideT - dt); B.tinyT = Math.max(0, B.tinyT - dt);
		B.laserT = Math.max(0, B.laserT - dt); B.slowT = Math.max(0, B.slowT - dt);
		var target = pw();
		B.pw += (target - B.pw) * Math.min(1, dt * 12);
		var mv = (K.r ? 1 : 0) - (K.l ? 1 : 0);
		B.px = clamp(B.px + mv * 62 * dt, 0, COLS - B.pw);
		B.py = FH - 4;
		B.bricks.forEach(function(b){ b.hit = Math.max(0, b.hit - dt); });

		if (B.clearT){
			if ((B.clearT -= dt) <= 0){
				B.clearT = 0; B.level++; B.hits = 0; B.chain = 0;
				build(); B.balls = [newBall(true)]; B.pups = []; B.lasers = [];
				banner("Level " + B.level, C.hi, 1.4);
			}
			return;
		}

		/* laser */
		if (B.laserT > 0 && (B.fireT -= dt) <= 0){
			B.fireT = 0.32;
			B.lasers.push({ x: B.px + 0.5, y: B.py - RH * 0.5 }, { x: B.px + B.pw - 1.5, y: B.py - RH * 0.5 });
			SFX.shoot();
		}
		B.lasers = B.lasers.filter(function(l){
			l.y -= 60 * dt;
			var b = hitBrick(l.x + 0.5, l.y + RH / 2, 0.2);
			if (b){ damage(b, false); return false; }
			return l.y > -RH;
		});

		var anyStuck = false;
		B.balls.forEach(function(b){
			if (b.stuck){ anyStuck = true; b.x = B.px + B.pw / 2 + b.off * B.pw * 0.4; b.y = B.py - RH * 0.6; return; }
			(b.trail = b.trail || []).push([b.x, b.y]); if (b.trail.length > 9) b.trail.shift();
			var v = speed(), cur = Math.hypot(b.vx, b.vy) || 1;
			b.vx *= v / cur; b.vy *= v / cur;
			var n = Math.ceil(v * dt / 0.35), sdt = dt / n, r = 0.45;
			for (var i = 0; i < n && !b.out; i++){
				b.x += b.vx * sdt;
				var hb = hitBrick(b.x, b.y, r);
				if (b.x < r || b.x > COLS - r){ b.vx = -b.vx; b.x = clamp(b.x, r, COLS - r); SFX.bounce(380); }
				else if (hb){ b.x -= b.vx * sdt; b.vx = -b.vx; damage(hb, true); }
				b.y += b.vy * sdt;
				hb = hitBrick(b.x, b.y, r);
				if (b.y < r){ b.vy = Math.abs(b.vy); SFX.bounce(380); }
				else if (hb){ b.y -= b.vy * sdt; b.vy = -b.vy; damage(hb, true); }
				/* paddle */
				if (b.vy > 0 && b.y + r * 1.2 >= B.py && b.y - r < B.py + RH * 0.8 && b.x > B.px - 0.6 && b.x < B.px + B.pw + 0.6){
					var off = clamp((b.x - (B.px + B.pw / 2)) / (B.pw / 2), -1, 1), dry = (B.dry || 0) > 5 ? 0.35 : 0.07, a = clamp(off * 1.05 + rnd(-dry, dry), -1.15, 1.15);
					b.vx = Math.sin(a) * v; b.vy = -Math.abs(Math.cos(a) * v);
					b.y = B.py - r * 1.2;
					B.hits++; B.chain = 0; B.dry = (B.dry || 0) + 1;
					SFX.bounce(440 + off * 120);
					burst(b.x, B.py, C.hi, 4, 8);
				}
				/* never get stuck flying flat */
				if (Math.abs(b.vy) < v * 0.22){ b.vy = (b.vy < 0 ? -1 : 1) * v * 0.22; }
				if (b.y > FH + 1) b.out = true;
			}
		});
		B.balls = B.balls.filter(function(b){ return !b.out; });
		if (!B.balls.length){ loseBall(); return; }
		if (anyStuck && (B.autoT += dt) > 4) launch();

		B.pups = B.pups.filter(function(u){
			u.y += 9 * dt;
			if (u.y + u.h > B.py && u.y < B.py + RH && u.x + u.w > B.px && u.x < B.px + B.pw){
				var P = PU[u.k];
				if (u.k === "M"){
					var src = B.balls[0];
					for (var i = 0; i < 2; i++){
						var nb = { x: src.x, y: src.y, vx: 0, vy: 0, stuck: false }, a = rnd(-0.9, 0.9);
						nb.vx = Math.sin(a) * speed(); nb.vy = -Math.cos(a) * speed();
						if (src.stuck){ nb.y = B.py - RH; }
						B.balls.push(nb);
					}
				}
				else if (u.k === "W"){ B.wideT = 15; B.tinyT = 0; }
				else if (u.k === "-"){ B.tinyT = 10; B.wideT = 0; }
				else if (u.k === "L"){ B.laserT = 10; }
				else if (u.k === "S"){ B.slowT = 10; }
				else B.lives = Math.min(5, B.lives + 1);
				pop(u.x + 1.5, u.y - 1, P.name, P.col);
				if (u.k === "-") SFX.err(); else SFX.power();
				B.score += 50;
				return false;
			}
			return u.y < FH + 1;
		});

		if (!breakable()){
			B.clearT = 1.8;
			var bonus = 1000 * B.level + B.lives * 250;
			B.score += bonus;
			banner("Level clear, +" + num(bonus), C.green, 1.8);
			SFX.level(); flash(0.3);
		}
	}
	function draw(){
		sheet(["#150d0a", "#33201a", "#120b08"]);
		panel("rgba(18,10,8,.55)", "rgba(255,226,196,.12)");
		halo(COLS / 2, 8, 34, "#c4573a", .28);
		B.bricks.forEach(function(b){
			var R = brickRect(b), x = R.x + .12, y = R.y + .12, w = R.w - .24, h = R.h - .24;
			var col = b.t === "x" ? "#5d5a5c" : b.t === "e" ? "#5a1f16" : b.col;
			box(x, y, w, h, .42, "rgba(0,0,0,.4)"); box(x, y, w, h - .2, .42, col);
			box(x + .25, y + .14, w - .5, .24, .12, "rgba(255,255,255," + (b.t === "e" ? .12 : .32) + ")");
			var cx = x + w / 2, cy = y + h / 2 - .06;
			if (b.t === "s"){
				rr(x + .5, y + .48, w - 1, h - 1.12, .25); ctx.strokeStyle = "rgba(40,14,8,.55)"; ctx.lineWidth = .2; ctx.stroke();
				if (b.hp < 2) line([[cx - .9, y + .1], [cx - .3, cy], [cx - .7, cy + .3], [cx + .2, y + h - .3]], .17, "rgba(30,10,6,.85)");
			}
			if (b.t === "x"){ [-1.7, 1.7].forEach(function(k){ disc(cx + k, cy, .2, "#2c2a2b"); }); line([[cx - .9, cy + .3], [cx - .3, cy - .3]], .16, "#77736f"); line([[cx + .1, cy + .3], [cx + .7, cy - .3]], .16, "#77736f"); }
			if (b.t === "e"){ halo(cx, cy, 2.4, C.orange, .55 + Math.sin(T * 6 + b.c) * .2); ctx.save(); ctx.translate(cx, cy); ctx.scale(.95, .95); SIGN.bomb("#ffd9a0"); ctx.restore(); }
			if (b.hit > 0){ ctx.globalAlpha = Math.min(1, b.hit * 6); box(x, y, w, h - .2, .42, "#fff6e2"); ctx.globalAlpha = 1; }
		});
		B.pups.forEach(function(u){ token(u.x + 1.5, u.y + 1, PU[u.k].sign, PU[u.k].col); });
		B.lasers.forEach(function(l){ halo(l.x + .5, l.y + 1, 1.8, C.red, .7); line([[l.x + .5, l.y + .2], [l.x + .5, l.y + 1.8]], .34, C.red); });
		B.balls.forEach(function(b){
			var t = b.trail || [];
			for (var i = 0; i < t.length; i++){ ctx.globalAlpha = (i + 1) / t.length * .28; disc(t[i][0], t[i][1], .62 * (i + 1) / t.length, C.yellow); }
			ctx.globalAlpha = 1; halo(b.x, b.y, 3, C.yellow, .7); disc(b.x, b.y, .66, C.hi);
		});
		var col = B.tinyT > 0 ? "#a89f98" : B.wideT > 0 ? C.green : "#f7e6c4", x = B.px, y = B.py;
		halo(x + B.pw / 2, y + .8, B.pw * .8, B.laserT > 0 ? C.red : C.yellow, .32);
		if (B.laserT > 0) [x + .55, x + B.pw - 1.45].forEach(function(k){ box(k, y - .75, .9, 1.4, .3, C.red); });
		box(x, y + .2, B.pw, 1.35, .68, "rgba(0,0,0,.45)"); box(x, y, B.pw, 1.35, .68, col); box(x + .7, y + .2, B.pw - 1.4, .26, .13, "rgba(255,255,255,.6)");
		drawFx();
		if (B.balls.some(function(b){ return b.stuck; })) label("Click, tap or press Space to launch", COLS / 2, B.py - 6, 1.7, C.fg, { w: 500, a: .55 + Math.sin(T * 4) * .25 });
	}
	function hud(){
		var x = [];
		if (B.chain > 2) x.push(["Chain x" + (1 + Math.min(20, B.chain) * .1).toFixed(1), C.yellow]);
		if (B.wideT > 0) x.push(["Wide " + Math.ceil(B.wideT) + "s", C.green]);
		if (B.tinyT > 0) x.push(["Tiny " + Math.ceil(B.tinyT) + "s", C.dim]);
		if (B.laserT > 0) x.push(["Laser " + Math.ceil(B.laserT) + "s", C.red]);
		if (B.slowT > 0) x.push(["Slow " + Math.ceil(B.slowT) + "s", C.blue]);
		return { score: B.score, mid: "Level " + B.level, lives: B.lives, tags: x };
	}
	function ptr(type, x, y, dx, dy, o){
		if (type === "move"){ B.px = clamp(x - B.pw / 2, 0, COLS - B.pw); }
		else if (type === "down"){ B.px = clamp(x - B.pw / 2, 0, COLS - B.pw); if (!o.touch) launch(); else B.touchLaunch = true; }
		else if (type === "up" && B.touchLaunch){ B.touchLaunch = false; launch(); }
	}
	return {
		id: "breaker", name: "Breaker", cols: 56, minH: 58, maxH: 70, cursor: "none",
		hint: "Move with the mouse, the arrows or by dragging. Space or click launches the ball.",
		start: start, update: update, draw: draw, hud: hud, ptr: ptr,
		key: function(e, down){ if (e.code === "Space"){ e.preventDefault(); if (down) launch(); return true; } return false; },
		resize: function(){ if (B.balls) B.py = FH - 4; },
		overLines: function(){ return ["Level " + B.level]; }
	};
})();

/* ================= Type Rush: type the falling commands before they hit the prompt ================= */
var TYPERUSH = (function(){
	var R = {};
	var SHORT = ["ls", "cd", "cat", "rm", "git", "npm", "ssh", "vim", "top", "sudo", "grep", "curl", "ping", "echo", "exit", "make", "node", "kill", "man", "pwd",
		"tar", "zip", "fork", "null", "void", "heap", "hash", "pipe", "bash", "root", "cron", "nano", "diff", "bug", "fix", "ship", "dns", "tcp", "udp", "jwt",
		"json", "yaml", "rust", "go", "lua", "c++", "int", "char", "bool", "enum", "this", "self", "async", "await", "const", "let", "yield"];
	var MID = ["git push", "git pull", "npm i", "ls -la", "cd ..", "chmod +x", "mkdir src", "touch .env", "kill -9", "whoami", "ip a", "sudo !!", "docker ps",
		"git stash", "git rebase", "malloc", "segfault", "undefined", "callback", "promise", "mutex", "thread", "kernel", "daemon", "socket", "buffer",
		"overflow", "compile", "linker", "hexdump", "ghidra", "x64dbg", "wireshark", "payload", "breakpoint", "debugger", "deploy", "hotfix", "commit",
		"merge", "branch", "lambda", "regex", "printf", "stdout", "stdin", "stderr", "python3", "cargo run", "go build", "pip install", "htop", "uptime",
		"localhost", "127.0.0.1", "0xdeadbeef", "nullptr", "try catch", "while true", "return 0", "exit 1", ":wq", ":q!", "ctrl+c", "cron job"];
	var LONG = ["git commit -m fix", "npm run build", "docker compose up", "git checkout main", "sudo apt update", "ssh root@ayka.dev", "chmod 755 run.sh",
		"git log --oneline", "curl -s api/stats", "python3 -m http.server", "kubectl get pods", "cargo build --release", "find . -name *.js",
		"grep -rn TODO src", "tail -f error.log", "git push --force", "rm node_modules", "ps aux | grep node"];
	var BOSS = ["sudo apt-get update && sudo apt-get upgrade -y", "git add . && git commit -m 'final fix' && git push",
		"for i in $(seq 1 10); do echo $i; done", "docker run -it --rm -p 8080:80 nginx", "while true; do curl -s ayka.dev; done"];
	var SPECIAL = {
		bomb: { col: C.red, words: ["rm -rf /", "kill -9 -1", "shutdown now", ":(){ :|:& };:"], hint: "clears the screen" },
		slow: { col: C.blue, words: ["sleep 5", "nice -n 19", "wait", "pause"], hint: "slows everything" },
		heal: { col: C.green, words: ["fsck", "git revert", "undo", "reboot"], hint: "+1 life" }
	};
	function lineY(){ return FH - 5.4; }
	function start(){
		R = { words: [], target: null, score: 0, lives: 3, wave: 1, cleared: 0, combo: 0, spawnT: 1, slowT: 0, errT: 0,
			good: 0, bad: 0, t0: 0, t: 0, used: {}, bossDone: false };
		banner("Wave 1", C.hi, 1.4);
	}
	function pool(){
		var w = R.wave;
		if (w <= 1) return SHORT;
		if (w <= 3) return Math.random() < 0.6 ? SHORT : MID;
		if (w <= 5) return Math.random() < 0.3 ? SHORT : Math.random() < 0.75 ? MID : LONG;
		return Math.random() < 0.2 ? SHORT : Math.random() < 0.6 ? MID : LONG;
	}
	function spawn(text, kind){
		var tries = 0, x;
		do { x = rnd(kind && kind !== "boss" ? 4 : 1.9, Math.max(2.4, COLS - text.length - 1.9)); tries++; }
		while (tries < 30 && R.words.some(function(o){ return o.y < 5 && x < o.x + o.text.length + 4.5 && x + text.length + 4.5 > o.x; }));
		var v = (kind === "boss" ? 1.6 : 3.2 + R.wave * 0.55) * rnd(0.85, 1.15);
		R.words.push({ text: text, x: x, y: -3, v: v, typed: 0, kind: kind || "n", col: kind && SPECIAL[kind] ? SPECIAL[kind].col : kind === "boss" ? C.purple : C.fg });
	}
	function spawnNext(){
		var r = Math.random();
		if (R.wave >= 2 && r < 0.05) return spawn(pick(SPECIAL.bomb.words), "bomb");
		if (R.wave >= 2 && r < 0.09) return spawn(pick(SPECIAL.slow.words), "slow");
		if (R.wave >= 3 && r < 0.12 && R.lives < 3) return spawn(pick(SPECIAL.heal.words), "heal");
		var p = pool(), w, t = 0;
		do { w = pick(p); t++; } while (t < 10 && (R.used[w] || R.words.some(function(o){ return o.text[0] === w[0]; })));
		R.used[w] = 1;
		if (Object.keys(R.used).length > 40) R.used = {};
		spawn(w);
	}
	function finish(w){
		R.words.splice(R.words.indexOf(w), 1);
		R.target = null;
		R.combo++; R.cleared++;
		var pts = Math.round(w.text.length * 10 * (1 + Math.min(30, R.combo) * 0.1) * (1 + R.wave * 0.1) * (w.kind === "boss" ? 3 : 1));
		R.score += pts;
		var cx = w.x + w.text.length / 2;
		pop(cx, w.y - 1, "+" + pts, R.combo > 4 ? C.yellow : C.fg);
		burst(cx, w.y + RH / 2, w.col === C.fg ? C.green : w.col, Math.min(40, 6 + w.text.length * 2), 18);
		tone("square", mtof(76 + Math.min(14, R.combo)), 0, 0.08, 0.06);
		if (w.kind === "bomb"){
			R.words.slice().forEach(function(o){ R.score += o.text.length * 10; burst(o.x + o.text.length / 2, o.y + RH / 2, C.red, 12, 20); });
			R.words = [];
			flash(0.8); shake(10); SFX.bigboom();
		}
		else if (w.kind === "slow"){ R.slowT = 6; SFX.power(); pop(cx, w.y - 2.5, "Slow motion", C.blue); }
		else if (w.kind === "heal"){ R.lives = Math.min(5, R.lives + 1); SFX.power(); pop(cx, w.y - 2.5, "+1 life", C.green); }
		else if (w.kind === "boss"){ SFX.bigboom(); shake(8); flash(0.4); }
		if (R.cleared % 12 === 0){
			R.wave++;
			banner("Wave " + R.wave, C.hi, 1.4);
			SFX.level();
			if (R.wave % 4 === 0) setTimeout(function(){ if (mode === "play" && cur === TYPERUSH) { spawn(pick(BOSS), "boss"); banner("Long command coming", C.purple, 1.6); } }, 900);
		}
	}
	function error(){
		R.bad++; R.combo = 0; R.errT = 0.25;
		SFX.err(); shake(1.5);
	}
	function text(ch){
		if (mode !== "play") return;
		ch = ch.toLowerCase();
		if (!R.t0) R.t0 = R.t;
		if (!R.target){
			var c = R.words.filter(function(w){ return w.text[0].toLowerCase() === ch; });
			if (!c.length){ if (ch !== " ") error(); return; }
			c.sort(function(a, b){ return b.y - a.y; });
			R.target = c[0];
			R.target.typed = 1;
		}
		else if (R.target.text[R.target.typed].toLowerCase() === ch) R.target.typed++;
		else { error(); return; }
		R.good++;
		SFX.key();
		if (R.target.typed >= R.target.text.length) finish(R.target);
	}
	function back(){
		if (!R.target) return;
		R.target.typed--;
		if (R.target.typed <= 0){ R.target.typed = 0; R.target = null; }
		SFX.key();
	}
	function crash(w){
		R.words.splice(R.words.indexOf(w), 1);
		if (R.target === w) R.target = null;
		R.lives--; R.combo = 0;
		burst(w.x + w.text.length / 2, lineY(), C.red, 30, 26);
		shake(9); flash(0.4); SFX.hurt();
		if (R.lives <= 0) gameOver(R.score);
	}
	function wpm(){ var m = (R.t - R.t0) / 60; return R.t0 && m > 0.05 ? Math.round(R.good / 5 / m) : 0; }
	function update(dt){
		R.t += dt;
		R.errT = Math.max(0, R.errT - dt);
		R.slowT = Math.max(0, R.slowT - dt);
		var k = R.slowT > 0 ? 0.35 : 1;
		if ((R.spawnT -= dt * k) <= 0){
			spawnNext();
			R.spawnT = Math.max(0.75, 2.6 - R.wave * 0.17) * rnd(0.75, 1.25);
		}
		R.words.slice().forEach(function(w){
			w.y += w.v * dt * k * (R.target === w ? 0.85 : 1);
			if (w.y + RH > lineY() && mode === "play") crash(w);
		});
	}
	var GLYPH = { bomb: "bomb", slow: "slow", heal: "life" };
	function draw(){
		var ly = lineY(), fs = 1 / MW;                     /* one character is one unit wide */
		sheet(["#0a121b", "#142a3c", "#1d3f57"]);
		panel("rgba(8,16,25,.42)", "rgba(190,220,245,.12)");
		var near = R.words.reduce(function(m, w){ return Math.max(m, w.y / ly); }, 0);
		ctx.save(); rr(0, 0, COLS, FH, 1.4); ctx.clip();
		halo(COLS / 2, ly + 2, 32, "#4f95c9", .35);
		if (near > .65){ var q = ctx.createLinearGradient(0, ly - 12, 0, ly); q.addColorStop(0, "rgba(240,120,106,0)"); q.addColorStop(1, "rgba(240,120,106," + ((near - .65) * (.8 + Math.sin(T * 9) * .25)).toFixed(3) + ")"); ctx.fillStyle = q; ctx.fillRect(0, ly - 12, COLS, 12); }
		R.words.slice().sort(function(a, b){ return (a === R.target) - (b === R.target); }).forEach(function(w){
			var tgt = w === R.target, n = w.text.length, sp = w.kind !== "n", x = w.x - .9, wd = n + 1.8, col = sp ? w.col : C.fg, y = w.y - .35, h = 2.7, icon = GLYPH[w.kind];
			if (icon){ x -= 2.1; wd += 2.1; }
			if (tgt) halo(x + wd / 2, y + h / 2, Math.min(9, wd * .7), C.yellow, .3);
			box(x, y + .22, wd, h, .8, "rgba(0,0,0,.3)");
			box(x, y, wd, h, .8, tgt ? "#24405a" : "#182c3e");
			if (sp){ ctx.globalAlpha = .16; box(x, y, wd, h, .8, col); ctx.globalAlpha = 1; }
			rr(x, y, wd, h, .8); ctx.strokeStyle = tgt ? C.yellow : sp ? col : "rgba(200,225,245,.2)"; ctx.lineWidth = tgt ? .2 : .11; ctx.stroke();
			if (icon){ ctx.save(); ctx.translate(x + 1.5, y + h / 2); SIGN[icon](col); ctx.restore(); }
			if (w.typed) label(w.text.slice(0, w.typed), w.x, y + h / 2 + .06, fs, C.yellow, { mono: 1, align: "left", w: 500 });
			label(w.text.slice(w.typed), w.x + w.typed, y + h / 2 + .06, fs, tgt ? "#ffffff" : col, { mono: 1, align: "left", w: 500 });
			if (w.kind === "boss"){ box(x + .8, y + h + .5, wd - 1.6, .32, .16, "rgba(255,255,255,.14)"); if (w.typed) box(x + .8, y + h + .5, (wd - 1.6) * w.typed / n, .32, .16, C.yellow); }
		});
		drawFx();
		ctx.restore();
		var typed = R.target ? R.target.text.slice(0, R.target.typed) : "", bad = R.errT > 0;
		line([[1.2, ly], [COLS - 1.2, ly]], .14, bad ? C.red : "rgba(200,225,245,.25)");
		box(1.2, ly + 1, COLS - 2.4, 3.2, 1, bad ? "rgba(240,120,106,.22)" : "rgba(255,255,255,.08)");
		if (typed) label(typed, 2.8, ly + 2.65, fs, C.hi, { mono: 1, align: "left", w: 500 });
		else label("Type any word on the screen", 2.8, ly + 2.65, 1.55, C.dim, { align: "left", w: 400 });
		if (typed && T % 1 < .55) box(2.8 + typed.length + .15, ly + 1.75, .18, 1.75, .09, C.yellow);
	}
	function hud(){
		var x = [[wpm() + " words/min", C.blue]];
		if (R.combo > 2) x.push(["Combo x" + (1 + Math.min(30, R.combo) * .1).toFixed(1), C.yellow]);
		if (R.slowT > 0) x.push(["Slow motion " + Math.ceil(R.slowT) + "s", C.blue]);
		return { score: R.score, mid: "Wave " + R.wave, lives: R.lives, tags: x };
	}
	return {
		id: "typerush", name: "Type Rush", cols: 56, minH: 56, maxH: 72, wantsText: true,
		hint: "Just type, it locks onto the word. Red clears the screen, blue slows time, green gives a life.",
		start: start, update: update, draw: draw, hud: hud, text: text,
		key: function(e, down){ if (e.key === "Backspace"){ if (down) back(); e.preventDefault(); return true; } return false; },
		overLines: function(){
			var acc = R.good + R.bad ? Math.round(R.good / (R.good + R.bad) * 100) : 100;
			return ["Wave " + R.wave, wpm() + " words per minute, " + acc + "% accurate"];
		}
	};
})();

/* ================= Runner: endless runner over the roofs ================= */
var RUNNER = (function(){
	var P = {}, PX = 8;
	var OBS = {
		small: { w: 3, h: 2 },
		tall:  { w: 3, h: 4 },
		wide:  { w: 8, h: 2 },
		wall:  { w: 4, h: 6 },
		drone: { w: 5, h: 2 }
	};
	function gY(){ return Math.round(FH - Math.max(6, FH * .2)); }
	function start(){
		P = { y: 0, vy: 0, ground: true, duck: false, hold: false, speed: 26, dist: 0, coins: 0, obs: [], bits: [], pits: [], nextT: 1.2,
			anim: 0, dead: 0, gOff: 0, mile: 250, t: 0 };
		P.y = P.gy = gY();
	}
	function score(){ return Math.floor(P.dist) + P.coins * 25; }
	function overPit(){ var cx = PX + 1.5; return P.pits.some(function(p){ return cx > p.x + 0.6 && cx < p.x + p.w - 0.6; }); }
	function jump(){
		if (P.dead) return;
		if (P.ground){ P.vy = -62; P.ground = false; P.hold = true; SFX.jump(); burst(PX + 1.5, P.y, C.dim, 5, 6); }
	}
	function release(){ P.hold = false; if (P.vy < -20) P.vy *= 0.5; }
	function spawn(){
		var s = P.speed, r = Math.random(), x = COLS + 2;
		var lvl = Math.min(1, P.dist / 2500);
		if (P.dist > 150 && r < 0.14 + lvl * 0.08){ var w = rnd(6, 9 + lvl * 4); P.pits.push({ x: x, w: w }); addBits(x + w / 2 - 2, gY() - 6 * RH, 3); }
		else if (P.dist > 300 && r < 0.32){ P.obs.push(mk("drone", x, gY() - 2.3 * RH)); if (Math.random() < 0.5) addBits(x, gY() - 0.5 * RH - RH, 4); }
		else {
			var t = pick(P.dist < 200 ? ["small", "small", "tall"] : P.dist < 800 ? ["small", "tall", "wide", "tall"] : ["small", "tall", "wide", "wall", "wall"]);
			P.obs.push(mk(t, x));
			if (P.dist > 600 && Math.random() < 0.3 + lvl * 0.3) P.obs.push(mk("small", x + rnd(9, 12)));
			if (Math.random() < 0.4) addBits(x - 1, gY() - 7 * RH, 3);
		}
		if (Math.random() < 0.25) addBits(x + 14, gY() - RH * rnd(1.2, 4), irnd(3, 6));
		P.nextT = rnd(0.75, 1.5) * clamp(36 / s, 0.6, 1.3);
	}
	function mk(type, x, y){
		var O = OBS[type];
		return { type: type, x: x, w: O.w, h: O.h, y: (y == null ? gY() : y) - O.h };
	}
	function addBits(x, y, n){ for (var i = 0; i < n; i++) P.bits.push({ x: x + i * 2.5, y: y, ph: i * 0.6 }); }
	function die(){
		if (P.dead) return;
		P.dead = 0.001;
		shake(10); flash(0.5);
		burst(PX + 1.5, P.y - RH, C.red, 30, 26);
		SFX.boom(); SFX.hurt();
	}
	function hitbox(){
		var h = P.duck && P.ground ? 2 * RH : 3 * RH;
		return { x: PX + 0.5, y: P.y - h + 0.5, w: 2, h: h - 0.6 };
	}
	function update(dt){
		if (P.dead >= 99) return;
		P.t += dt;
		if (P.dead){
			P.dead += dt;
			dt *= 0.25;
			if (P.dead > 1){ P.dead = 99; gameOver(score()); return; }
		}
		P.speed = Math.min(72, 26 + P.t * 0.45);
		var mv = P.speed * dt;
		P.dist += mv / 4;
		P.gOff += mv;
		P.anim += dt * P.speed / 26;
		if (P.dist >= P.mile){ banner(num(P.mile) + " m", C.hi, 1.2); SFX.level(); P.mile += 250; }

		/* physics */
		var g = 160 * (K.d && !P.ground ? 2.6 : 1) * (P.hold && P.vy < 0 ? 0.75 : 1);
		P.duck = !!K.d || !!P.tduck;
		if (!P.ground){
			P.vy += g * dt;
			P.y += P.vy * dt;
			if (P.vy >= 0 && P.y >= gY() && P.y - P.vy * dt <= gY() + 0.5 && !overPit()){ P.y = gY(); P.vy = 0; P.ground = true; SFX.land(); }
		}
		else if (overPit()){ P.ground = false; P.vy = 0; }
		if (P.y > FH + 2 && !P.dead){ die(); }

		/* world */
		[P.obs, P.pits, P.bits].forEach(function(a){ a.forEach(function(o){ o.x -= mv; }); });
		P.obs = P.obs.filter(function(o){ return o.x + o.w > -2; });
		P.pits = P.pits.filter(function(o){ return o.x + o.w > -2; });
		P.bits = P.bits.filter(function(o){ return o.x > -2 && !o.got; });
		if (!P.dead && (P.nextT -= dt) <= 0) spawn();

		if (!P.dead){
			var hb = hitbox();
			P.obs.forEach(function(o){
				var ob = { x: o.x + 0.3, y: o.y + 0.3, w: o.w - 0.6, h: o.h - 0.6 };
				if (hb.x < ob.x + ob.w && hb.x + hb.w > ob.x && hb.y < ob.y + ob.h && hb.y + hb.h > ob.y) die();
				if (!o.passed && o.x + o.w < PX){ o.passed = true; if (!P.ground) { P.coins++; pop(PX + 1.5, P.y - 4 * RH, "Nice", C.dim); } }
			});
			P.bits.forEach(function(b){
				var by = b.y + Math.sin(P.t * 4 + b.ph) * 0.6;
				if (b.x + 2 > hb.x && b.x < hb.x + hb.w && by + RH > hb.y && by < hb.y + hb.h){
					b.got = true; P.coins++;
					burst(b.x + 1, by + RH / 2, C.yellow, 6, 10);
					SFX.coin();
				}
			});
		}
	}
	/* one far layer of roofs: always the same for a given place, so nothing has to be stored */
	function roofs(gy, off, step, hmin, hmax, col, lit){
		var a = Math.floor((off - ox / cw) / step) - 1, b = Math.ceil((off + COLS + ox / cw) / step) + 1;
		for (var i = a; i < b; i++){
			var r = Math.abs(Math.sin(i * 127.1 + step) * 43758.5) % 1, r2 = Math.abs(Math.sin(i * 311.7 + step) * 15731.7) % 1;
			var x = i * step - off, h = lerp(hmin, hmax, r), w = step * (.72 + r2 * .34);
			ctx.fillStyle = col; ctx.fillRect(x, gy - h, w, h + 1);
			if (r2 > .6) ctx.fillRect(x + w * .3, gy - h - 1.6, .3, 1.7); else if (r2 < .25) ctx.fillRect(x + w * .5, gy - h - .9, w * .3, 1);
			if (lit){ ctx.fillStyle = lit; for (var k = 0; k < 5; k++){ var q = Math.abs(Math.sin(i * 17.3 + k * 91.7) * 9973.1) % 1; if (q > .45) ctx.fillRect(x + .7 + (k % 2) * w * .42, gy - h + 1.1 + Math.floor(k / 2) * 2 + (q > .7 ? .9 : 0), .7, .9); } }
		}
	}
	function crate(x, y, w, h){
		box(x + .1, y + .1, w - .2, h - .1, .3, "#3b2417"); box(x + .1, y + .1, w - .2, .5, .25, C.coral);
		rr(x + .5, y + .95, w - 1, h - 1.4, .2); ctx.strokeStyle = "#7d4a30"; ctx.lineWidth = .17; ctx.stroke(); line([[x + .6, y + h - .55], [x + w - .6, y + 1.05]], .17, "#7d4a30");
	}
	var ART = {
		small: function(o){ crate(o.x, o.y, o.w, o.h); },
		tall: function(o){ crate(o.x, o.y + 2, o.w, 2); crate(o.x + .1, o.y, o.w - .2, 2); },
		wide: function(o){
			box(o.x + .7, o.y + 1, .5, 1, .1, "#3b2417"); box(o.x + o.w - 1.2, o.y + 1, .5, 1, .1, "#3b2417"); box(o.x + .1, o.y + .15, o.w - .2, 1.15, .3, "#f2dcb4");
			ctx.save(); rr(o.x + .1, o.y + .15, o.w - .2, 1.15, .3); ctx.clip(); for (var i = 0; i < 6; i++) poly([[o.x + i * 1.7, o.y + 1.4], [o.x + i * 1.7 + .8, o.y + 1.4], [o.x + i * 1.7 + 1.5, o.y], [o.x + i * 1.7 + .7, o.y]], C.coral); ctx.restore();
		},
		wall: function(o){
			box(o.x + .5, o.y + 1.4, o.w - 1, o.h - 1.4, .2, "#4a2c1c"); box(o.x + .1, o.y + .9, o.w - .2, .8, .25, C.coral);
			box(o.x + .9, o.y, .9, 1, .2, "#6b3f28"); box(o.x + 2.3, o.y + .3, .8, .7, .2, "#6b3f28");
			for (var i = 0; i < 3; i++) for (var j = 0; j < 2; j++) box(o.x + .85 + j * 1.25 + (i % 2) * .2, o.y + 2.2 + i * 1.2, .95, .6, .1, "#6b3f28");
		},
		drone: function(o){
			var x = o.x + o.w / 2, y = o.y + o.h / 2 + Math.sin(P.t * 6) * .12, f = Math.abs(Math.sin(P.t * 50));
			halo(x, y + .5, 2.6, C.red, .5); line([[x - 1.9, y - .35], [x + 1.9, y - .35]], .24, "#31424d");
			[-1.9, 1.9].forEach(function(k){ ctx.globalAlpha = .65; oval(x + k, y - .72, .95 * (.55 + f * .45), .11, C.hi); ctx.globalAlpha = 1; line([[x + k, y - .7], [x + k, y - .3]], .2, "#31424d"); });
			box(x - 1, y - .55, 2, 1.15, .5, "#4d6573"); disc(x - .45, y + .08, .3, Math.floor(P.t * 6) % 2 ? C.red : "#ffd3c9");
		}
	};
	function limb(x, y, a, b, l1, l2, w, col){ var kx = x + Math.sin(a) * l1, ky = y + Math.cos(a) * l1; line([[x, y], [kx, ky], [kx + Math.sin(b) * l2, ky + Math.cos(b) * l2]], w, col); }
	function hero(){
		var x = PX + 1.5, y = P.y, f = P.anim * 9.42, col = "#fff3d8", back = "#cdb489", up = !P.ground, duck = P.duck && P.ground;
		ctx.save(); ctx.translate(x, y);
		if (P.dead){ ctx.translate(0, -2); ctx.rotate(-Math.min(1.5, P.dead * 5)); ctx.translate(0, 2); }
		if (!up && !P.dead){ ctx.globalAlpha = .3; oval(0, .05, 1.7, .22, "#000000"); ctx.globalAlpha = 1; }
		var hip = [0, -2.35], neck = [.5, -4.35], head = [.85, -5.2], t1 = [], t2 = [], a1, a2;
		if (duck){ hip = [-.75, -1.15]; neck = [.55, -2.25]; head = [1.3, -2.75]; t1 = [1.35, 1.6]; t2 = [1.05, 1.5]; a1 = [-1.2, -.4]; a2 = [.9, 1.7]; }
		else if (up){ var v = P.vy < 0; t1 = v ? [1.35, -.35] : [.75, .1]; t2 = v ? [-.6, -1.25] : [-.25, -.7]; a1 = v ? [2.2, 2.7] : [1.7, 2.3]; a2 = v ? [-1.5, -.8] : [-1.8, -2.3]; }
		else { var s = Math.sin(f), c = Math.cos(f); t1 = [s * .95 + .15, s * .95 + .15 - Math.max(0, c) * 1.5 - .15]; t2 = [-s * .95 + .15, -s * .95 + .15 - Math.max(0, -c) * 1.5 - .15]; a1 = [-s * 1.05, -s * 1.05 + 1.35]; a2 = [s * 1.05, s * 1.05 + 1.35]; }
		/* scarf */
		var sc = [[neck[0], neck[1]]]; for (var i = 1; i < 6; i++) sc.push([neck[0] - i * .62, neck[1] - .1 + (up ? -P.vy * .012 * i : 0) + Math.sin(P.t * 13 - i * .9) * .13 * i]);
		line(sc, .42, C.coral);
		limb(neck[0] - .05, neck[1] + .35, a2[0], a2[1], .95, .95, .42, back); limb(hip[0], hip[1], t2[0], t2[1], 1.2, 1.2, .55, back);
		line([hip, neck], .95, col);
		limb(hip[0], hip[1], t1[0], t1[1], 1.2, 1.2, .55, col); limb(neck[0] - .05, neck[1] + .35, a1[0], a1[1], .95, .95, .42, col);
		disc(head[0], head[1], .72, col); line([[neck[0] - .25, neck[1] + .02], [neck[0] + .35, neck[1] - .02]], .5, C.coral);
		ctx.restore();
	}
	function draw(){
		var gy = gY(), m = ox / cw + 1, off = P.gOff;
		sheet(["#1a1a20", "#4a3526", "#a8743f"]);
		var mx = COLS * .78, my = gy - 17; halo(mx, my, 24, "#f6cf8c", .55); disc(mx, my, 3.4, "#fbe6bd");
		roofs(gy, off * .06, 6.5, 6, 15, "#5a3e28"); roofs(gy, off * .16, 8.5, 3.5, 10, "#3d2a1b", "rgba(250,205,130,.28)"); roofs(gy, off * .34, 11, 1.5, 5.5, "#28190f", "rgba(250,205,130,.4)");
		/* the roof we run on, cut by the gaps */
		var a = -m, cuts = P.pits.slice().sort(function(p, q){ return p.x - q.x; }).concat([{ x: COLS + m, w: 0 }]);
		var deep = ctx.createLinearGradient(0, gy, 0, gy + 9); deep.addColorStop(0, "#1c120b"); deep.addColorStop(1, "#070403"); ctx.fillStyle = deep; ctx.fillRect(-m, gy, COLS + m * 2, FH + 40);
		cuts.forEach(function(p){
			if (p.x > a){ ctx.fillStyle = "#120b07"; ctx.fillRect(a, gy, p.x - a, FH + 40); ctx.fillStyle = "#2b1b11"; ctx.fillRect(a, gy + .5, p.x - a, 1.1); ctx.fillStyle = C.yellow; ctx.fillRect(a, gy, p.x - a, .28); }
			if (p.w){ ctx.fillStyle = C.coral; ctx.fillRect(p.x - .35, gy, .35, 1.6); ctx.fillRect(p.x + p.w, gy, .35, 1.6); }
			a = p.x + p.w;
		});
		ctx.fillStyle = "rgba(240,205,146,.1)"; for (var x = -(off % 7) - 7; x < COLS + m; x += 7) if (!P.pits.some(function(p){ return x + 2.6 > p.x && x < p.x + p.w; })) ctx.fillRect(x, gy + 2.6, 2.6, .3);
		P.bits.forEach(function(b){ var by = b.y + 1 + Math.sin(P.t * 4 + b.ph) * .6; halo(b.x + 1, by, 2.2, C.yellow, .6); ctx.save(); ctx.translate(b.x + 1, by); ctx.scale(Math.max(.2, Math.abs(Math.cos(P.t * 3.4 + b.ph))), 1); disc(0, 0, .82, "#d29c4c"); disc(0, 0, .62, "#ffe0a3"); ctx.restore(); });
		P.obs.forEach(function(o){ halo(o.x + o.w / 2, o.y + o.h / 2, 3.4, C.coral, .2); ART[o.type](o); });
		hero(); drawFx();
	}
	function hud(){ return { score: score(), mid: num(P.dist) + " m", tags: [[P.coins + (P.coins === 1 ? " coin" : " coins"), C.yellow]] }; }
	var ty = 0;
	function ptr(type, x, y){
		if (type === "down"){ ty = y; jump(); }
		else if (type === "move" && ty && y - ty > 3) P.tduck = true;
		else if (type === "up"){ release(); P.tduck = false; ty = 0; }
	}
	var JK = { Space: 1, ArrowUp: 1, KeyW: 1 };
	return {
		id: "runner", name: "Runner", cols: 64, minH: 34, maxH: 62, wide: 120, over: true,
		hint: "Jump with Space, up or a tap, hold it to go higher. Duck with down or a swipe.",
		start: start, update: update, draw: draw, hud: hud, ptr: ptr,
		key: function(e, down){
			if (JK[e.code]){ e.preventDefault(); if (down && !e.repeat) jump(); else if (!down) release(); return true; }
			return false;
		},
		resize: function(){ var g = gY(), d = g - (P.gy || g); P.gy = g; if (P.obs && d){ P.y += d; P.obs.forEach(function(o){ o.y += d; }); P.bits.forEach(function(b){ b.y += d; }); } },
		overLines: function(){ return [num(P.dist) + " m, " + P.coins + " coins"]; }
	};
})();

/* ================= Idle.exe: incremental game, progress saved in the browser ================= */
var IDLE = (function(){
	var GENS = [
		{ n: "intern",       d: "copies from stack overflow", base: 15,    rate: 0.1 },
		{ n: "bash script",  d: "automates the boring part",  base: 100,   rate: 1 },
		{ n: "ci bot",       d: "pushes on every save",       base: 1100,  rate: 8 },
		{ n: "vps",          d: "runs 24/7 in paris",         base: 12000, rate: 47 },
		{ n: "k8s cluster",  d: "yaml all the way down",      base: 1.3e5, rate: 260 },
		{ n: "datacenter",   d: "has its own power plant",    base: 1.4e6, rate: 1400 },
		{ n: "ai model",     d: "writes bugs faster than you", base: 2e7,  rate: 7800 },
		{ n: "quantum core", d: "compiles before you type",   base: 3.3e8, rate: 44000 }
	];
	var UPS = [
		{ n: "mechanical keyboard", c: 100,   click: 2, d: "x2 per click" },
		{ n: "ajazz ak820",         c: 1500,  click: 3, d: "x3 per click" },
		{ n: "energy drink",        c: 2e4,   gen: 1.5, d: "x1.5 everything" },
		{ n: "second monitor",      c: 2e5,   click: 5, d: "x5 per click" },
		{ n: "dark theme",          c: 2e6,   gen: 2,   d: "x2 everything" },
		{ n: "vim motions",         c: 3e7,   click: 10, d: "x10 per click" },
		{ n: "10x engineer",        c: 5e8,   gen: 3,   d: "x3 everything" },
		{ n: "rewrite in rust",     c: 1e10,  gen: 5,   d: "x5 everything" },
		{ n: "ship on friday",      c: 5e11,  gen: 8,   d: "x8 everything, no regrets" }
	];
	var FILES = ["main.rs", "index.html", "worker.js", "eye.glsl", "api.go", "lanyard.ts", "arcade.js", "kernel.c", "boot.asm", "db.sql", "style.css", "ai.py"];
	var VARS = ["tmp", "foo", "data2", "old_fix", "x", "final_final", "todo", "hack"];
	var S, log = [], logT = 0, saveT = 0, pressT = 0, bug = null, bugT = 50, frenzy = 0;

	function fresh(){ return { loc: 0, run: 0, all: 0, gens: GENS.map(function(){ return 0; }), up: 0, stars: 0, ver: 1, clicks: 0, t: Date.now() }; }
	function restore(){
		try { S = JSON.parse(load("ayka-idle", "") || "null"); } catch (e){ S = null; }
		if (!S || !S.gens){ S = fresh(); return; }
		var fx = fresh();
		for (var k in fx) if (S[k] == null) S[k] = fx[k];
		var dt = Math.min(8 * 3600, Math.max(0, (Date.now() - (S.t || Date.now())) / 1000));
		var gain = rate() * dt * 0.5;
		if (gain >= 1 && dt > 30){ add(gain); banner("+" + fmt(gain) + " lines while you were away", C.green, 4); }
	}
	function persist(){ S.t = Date.now(); save("ayka-idle", JSON.stringify(S)); }
	function cost(i){ return Math.ceil(GENS[i].base * Math.pow(1.15, S.gens[i])); }
	function genMult(){ var m = 1 + S.stars * 0.1; for (var i = 0; i < S.up; i++) if (UPS[i].gen) m *= UPS[i].gen; return m * (frenzy > 0 ? 7 : 1); }
	function milestone(n){ return Math.pow(2, (n >= 25) + (n >= 50) + (n >= 100) + (n >= 200) + (n >= 400)); }
	function rateOf(i){ return GENS[i].rate * S.gens[i] * milestone(S.gens[i]) * genMult(); }
	function rate(){ var r = 0; for (var i = 0; i < GENS.length; i++) r += rateOf(i); return r; }
	function clickPow(){ var m = 1; for (var i = 0; i < S.up; i++) if (UPS[i].click) m *= UPS[i].click; return m * (1 + S.stars * 0.1) * (frenzy > 0 ? 7 : 1) + rate() * 0.02; }
	function add(n){ S.loc += n; S.run += n; S.all += n; }
	function starsFor(){ return Math.floor(Math.sqrt(S.all / 1e6)); }
	function pendingStars(){ return Math.max(0, starsFor() - S.stars); }

	function compile(e){
		var n = clickPow();
		add(n); S.clicks++;
		pressT = 0.1;
		plus(e, n);
		SFX.key();
		if (Math.random() < 0.3) pushLog();
	}
	function buy(i, many){
		var k = many ? 10 : 1, bought = 0;
		while (k-- > 0 && S.loc >= cost(i)){ S.loc -= cost(i); S.gens[i]++; bought++; }
		if (bought){
			SFX.coin();
			if ([25, 50, 100, 200, 400].indexOf(S.gens[i]) >= 0 || (bought > 1 && [25, 50, 100, 200, 400].some(function(m){ return S.gens[i] >= m && S.gens[i] - bought < m; }))){
				banner(cap(GENS[i].n) + ": twice as fast", C.green, 1.6); SFX.level();
			}
		}
		else SFX.err();
	}
	function upgrade(){
		var u = UPS[S.up];
		if (!u || S.loc < u.c){ SFX.err(); return; }
		S.loc -= u.c; S.up++;
		banner(cap(u.n), C.purple, 1.6); SFX.power(); flash(0.25);
	}
	function ship(){
		var p = pendingStars();
		if (!p){ SFX.err(); return; }
		S.stars += p; S.ver++;
		S.loc = 0; S.run = 0; S.up = 0; S.gens = GENS.map(function(){ return 0; });
		banner("Version " + S.ver + ".0 is out, +" + p + (p > 1 ? " stars" : " star"), C.yellow, 2.4);
		SFX.unlock(); flash(0.8); shake(6);
		log = []; drawLog(); persist();
	}
	function pushLog(){
		var r = Math.random(), line;
		if (r < 0.5) line = ["ok", "Compiled " + pick(FILES) + " in " + irnd(2, 900) + " ms"];
		else if (r < 0.7) line = ["warn", "Unused variable " + pick(VARS)];
		else if (r < 0.85) line = ["ok", irnd(3, 400) + " tests passed"];
		else if (r < 0.95) line = ["git", "Pushed to main"];
		else line = ["err", "Segfault, trying again"];
		log.push(line);
		if (log.length > 5) log.shift();
		drawLog();
	}

	function start(){
		restore();
		log = []; bug = null; bugT = rnd(30, 70); frenzy = 0; saveT = 0;
		for (var i = 0; i < 3; i++) pushLog();
	}
	function update(dt){
		add(rate() * dt);
		frenzy = Math.max(0, frenzy - dt);
		pressT = Math.max(0, pressT - dt);
		var r = rate();
		if (r > 0 && (logT -= dt) <= 0){ pushLog(); logT = clamp(4 / Math.log10(r + 10), 0.25, 3); }
		if ((saveT += dt) > 5){ saveT = 0; persist(); }
		if (!bug && (bugT -= dt) <= 0){ bug = { x: -4, y: rnd(8, 26), dir: 1, t: 0 }; if (Math.random() < 0.5){ bug.x = COLS + 2; bug.dir = -1; } SFX.blip(); }
		if (bug){
			bug.t += dt; bug.x += bug.dir * 7 * dt;
			if (bug.x < -6 || bug.x > COLS + 6){ bug = null; bugT = rnd(40, 90); }
		}
	}
	function catchBug(){
		var b = bug; bug = null; bugT = rnd(40, 90);
		burst(b.x + 1.5, b.y + Math.sin(b.t * 5) * 1.5, C.yellow, 30, 22);
		shake(4); SFX.power();
		if (Math.random() < 0.5){ frenzy = 20; banner("Frenzy: x7 for 20 seconds", C.yellow, 1.8); }
		else { var g = Math.max(clickPow() * 50, rate() * 600); add(g); banner("Bug bounty, +" + fmt(g), C.yellow, 1.8); }
	}

	/* ---- the page. Built once, then only the numbers move */
	var IC = {
		"intern": '<circle cx="12" cy="8.5" r="3.5"/><path d="M5.5 19c.7-4 3.2-5.8 6.5-5.8s5.8 1.8 6.5 5.8"/>',
		"bash script": '<path d="M6 8l4 4-4 4M12.5 16H18"/>',
		"ci bot": '<rect x="5.5" y="9" width="13" height="9.5" rx="3"/><path d="M12 9V5.5M9.5 13.5h.01M14.5 13.5h.01"/>',
		"vps": '<rect x="5" y="5.5" width="14" height="5.5" rx="1.6"/><rect x="5" y="13" width="14" height="5.5" rx="1.6"/><path d="M8 8.25h.01M8 15.75h.01"/>',
		"k8s cluster": '<path d="M12 4l7 4v8l-7 4-7-4V8z"/><circle cx="12" cy="12" r="2.5"/>',
		"datacenter": '<path d="M5 19.5V7l7-3 7 3v12.5M9 19.5v-9M12 19.5v-9M15 19.5v-9M4 19.5h16"/>',
		"ai model": '<circle cx="6.5" cy="7" r="2"/><circle cx="6.5" cy="17" r="2"/><circle cx="17.5" cy="12" r="2.5"/><path d="M8.4 7.8l6.8 3M8.4 16.2l6.8-3M6.5 9v6"/>',
		"quantum core": '<circle cx="12" cy="12" r="1.5"/><ellipse cx="12" cy="12" rx="8.5" ry="3.4"/><ellipse cx="12" cy="12" rx="8.5" ry="3.4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="8.5" ry="3.4" transform="rotate(120 12 12)"/>'
	};
	var el = null, $$ = {}, was = {}, paintT = 0;
	function cap(s){ return s.replace(/^(ci|vps|ai|ajazz)\b/, function(m){ return m.toUpperCase(); }).replace(/^[a-z]/, function(m){ return m.toUpperCase(); }); }
	function set(k, v){ if (was[k] !== v){ was[k] = v; $$[k].textContent = v; } }
	function on(node, name, v){ if (node.classList.contains(name) !== v) node.classList.toggle(name, v); }
	function build(host){
		el = document.createElement("div"); el.className = "g-idle"; was = {}; $$ = {};
		el.innerHTML = '<section class="i-main"><p class="i-lab">Lines of code</p><b data-k="loc"></b><p data-k="rate" class="i-sub"></p><button type="button" class="i-go"><span>Compile</span><small data-k="pow"></small></button><ul class="i-log" aria-hidden="true"></ul></section>' +
			'<section class="i-shop g-scroll"><h4>Team and machines</h4><div>' + GENS.map(function(g, i){ return '<button type="button" class="i-row" data-g="' + i + '"><i><svg viewBox="0 0 24 24">' + IC[g.n] + '</svg></i><span><b>' + cap(g.n) + '</b><small></small></span><em></em><u></u></button>'; }).join("") + '</div><h4>Next upgrade</h4><button type="button" class="i-row i-up"><i><svg viewBox="0 0 24 24"><path d="M12 19V6M6.5 11.5L12 6l5.5 5.5"/></svg></i><span><b></b><small></small></span><u></u></button><h4>New version</h4><button type="button" class="i-row i-ship"><i><svg viewBox="0 0 24 24"><path d="M12 4.8l2.2 4.6 5 .7-3.6 3.5.900 5-4.5-2.4-4.5 2.4.900-5-3.6-3.5 5-.7z"/></svg></i><span><b></b><small></small></span></button><p class="i-tip">Space compiles. Keys 1 to 8 buy, with Shift for ten at once. U upgrades, V ships.</p></section>';
		host.appendChild(el);
		[].forEach.call(el.querySelectorAll("[data-k]"), function(n){ $$[n.dataset.k] = n; });
		el.querySelector(".i-go").addEventListener("pointerdown", function(e){ e.preventDefault(); compile(e); });
		el.addEventListener("click", function(e){
			var b = e.target.closest("button"); if (!b) return;
			if (b.dataset.g) buy(+b.dataset.g, e.shiftKey); else if (b.classList.contains("i-up")) upgrade(); else if (b.classList.contains("i-ship")) ship(); else if (b.classList.contains("i-go") && e.detail === 0) compile();
			b.blur(); show();
		});
		drawLog();
	}
	function drawLog(){ if (!el) return; el.querySelector(".i-log").innerHTML = log.map(function(l){ return '<li class="' + l[0] + '">' + l[1] + "</li>"; }).join(""); }
	/* "+12" flying off the button */
	function plus(e, n){
		if (!el || REDUCE) return;
		var b = el.querySelector(".i-go"), r = b.getBoundingClientRect(), s = document.createElement("span");
		s.className = "i-plus"; s.textContent = "+" + fmt(n);
		s.style.left = (e ? (e.clientX - r.left) / zoom : rnd(.3, .7) * b.offsetWidth) + "px"; s.style.top = (e ? (e.clientY - r.top) / zoom : b.offsetHeight * .3) + "px";
		b.appendChild(s); setTimeout(function(){ s.remove(); }, 800);
	}
	function show(){
		if (!el) return;
		var fz = frenzy > 0, u = UPS[S.up], p = pendingStars(), known = true;
		set("loc", fmt(S.loc)); set("rate", fmt(rate()) + " per second" + (fz ? ", frenzy for " + Math.ceil(frenzy) + "s" : "")); set("pow", "+" + fmt(clickPow()) + " per click");
		on(el, "fz", fz); on(el.querySelector(".i-go"), "hit", pressT > 0);
		[].forEach.call(el.querySelectorAll("[data-g]"), function(b, i){
			var g = GENS[i], c = cost(i), prev = known, known0 = i === 0 || S.gens[i - 1] > 0 || S.gens[i] > 0 || S.all >= g.base * .5; known = known0; var k = "g" + i, v = [prev, known, S.gens[i], fmt(c), fmt(rateOf(i))].join();
			on(b, "can", known && S.loc >= c);
			if (was[k] === v) return; was[k] = v;
			on(b, "hid", !known); b.disabled = !known; b.hidden = !known && !prev;
			b.querySelector("b").textContent = known ? cap(g.n) : "Locked"; b.querySelector("small").textContent = !known ? "Buy the one before first" : S.gens[i] ? "+" + fmt(rateOf(i)) + " per second" : cap(g.d);
			b.querySelector("em").textContent = S.gens[i] || ""; b.querySelector("u").textContent = known ? fmt(c) : "";
		});
		var ub = el.querySelector(".i-up"), uv = u ? u.n : "-"; on(ub, "can", !!u && S.loc >= u.c);
		if (was.up !== uv){ was.up = uv; ub.disabled = !u; ub.querySelector("b").textContent = u ? cap(u.n) : "All upgrades bought"; ub.querySelector("small").textContent = u ? cap(u.d) : ""; ub.querySelector("u").textContent = u ? fmt(u.c) : ""; }
		var sb = el.querySelector(".i-ship"), sv = p + "," + S.stars + "," + S.ver; on(sb, "can", p > 0);
		if (was.ship !== sv){ was.ship = sv; sb.disabled = !p; sb.querySelector("b").textContent = p ? "Ship version " + (S.ver + 1) + ".0" : "Version " + S.ver + ".0";
			sb.querySelector("small").textContent = p ? "Start over with " + p + (p > 1 ? " more stars" : " more star") + ", +" + p * 10 + "% forever" : "Next star at " + fmt(Math.pow(S.stars + 1, 2) * 1e6) + " lines in total"; }
	}
	function draw(){
		page(); ctx.clearRect(0, 0, W, H); world();
		var by = el ? el.querySelector(".i-go") : null;
		if (by){ var r = root.getBoundingClientRect(), q = by.getBoundingClientRect(); halo(((q.left + q.width / 2 - r.left) / zoom - ox) / cw, ((q.top + q.height / 2 - r.top) / zoom - oy) / cw, 24, frenzy > 0 ? C.orange : C.yellow, .32 + (pressT > 0 ? .15 : 0)); }
		if (bug){
			var y = bug.y + Math.sin(bug.t * 5) * 1.5, f = Math.sin(bug.t * 30) * .3; halo(bug.x + 1.5, y, 5, C.yellow, .8);
			ctx.save(); ctx.translate(bug.x + 1.5, y); ctx.scale(bug.dir, 1); ctx.globalAlpha = .6; oval(-.2, -1.1, .55, 1.2, C.hi, -.5 + f); oval(.4, -1.1, .55, 1.2, C.hi, .2 - f); ctx.globalAlpha = 1; oval(0, 0, 1.5, 1, C.yellow); line([[-.4, -.85], [-.4, .85]], .24, "#8a6224"); line([[.3, -.9], [.3, .9]], .24, "#8a6224"); disc(1.35, -.1, .62, "#8a6224"); disc(1.5, -.25, .16, C.hi); ctx.restore();
		}
		drawFx();
		if (T > paintT || T < paintT - 1){ paintT = T + .08; show(); }
	}
	function hud(){ return { score: null, mid: "Version " + S.ver + ".0", tags: S.stars ? [[S.stars + (S.stars > 1 ? " stars" : " star") + ", +" + S.stars * 10 + "%", C.yellow]] : [] }; }
	function ptr(type, x, y){ if (type === "down" && bug && Math.abs(x - bug.x - 1.5) < 4 && Math.abs(y - bug.y) < 4) catchBug(); }
	function key(e, down){
		if (!down) return false;
		var k = (e.key || "").toLowerCase(), d = /^Digit([1-8])$/.exec(e.code);
		if (e.code === "Space" || k === "enter"){ e.preventDefault(); if (!e.repeat || S.clicks % 3 === 0) compile(); return true; }
		if (d){ buy(+d[1] - 1, e.shiftKey); return true; }
		if (k === "u"){ upgrade(); return true; }
		if (k === "v"){ ship(); return true; }
		return false;
	}
	return {
		id: "idle", name: "Idle.exe", cols: 60, minH: 34, maxH: 90, over: true, noPause: true,
		start: start, update: update, draw: draw, hud: hud, ptr: ptr, key: key,
		mount: build, unmount: function(){ el = null; },
		leave: function(){ if (S) persist(); },
		menuInfo: function(){
			var s; try { s = JSON.parse(load("ayka-idle", "") || "null"); } catch (e){}
			return s && s.all ? fmt(s.all) + " lines" + (s.stars ? ", " + s.stars + " stars" : "") : "Not started";
		}
	};
})();

/* ================= shell: menu, bar, cards, input, loop ================= */
var MENU = { cols: 56, minH: 40, maxH: 70, over: true };
var GAMES = [BUGHUNT, SERPENT, BREAKER, TYPERUSH, RUNNER, IDLE];
var mode = "off", cur = null, sel = clamp(+load("ayka-arc-sel", "0") || 0, 0, GAMES.length - 1), T = 0, mT = 0, K = {};
var raf = 0, last = 0, isOpen = false, newHi = false, lastScore = 0, drag = null, dirty = true, skip = 0;
/* solo: started from the Games app on one game, in a window. asleep: that window is not the active one */
var solo = false, asleep = false;

function hiOf(g){ return +load(g.hiKey || "ayka-arc-hi-" + g.id, "0") || 0; }
function setHi(g, v){ save(g.hiKey || "ayka-arc-hi-" + g.id, String(Math.floor(v))); }

/* ---------- the HTML around the field ---------- */
function svg(d){ return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>"; }
var ICO = {
	pause: svg('<path d="M9 7v10M15 7v10"/>'), play: svg('<path d="M9 6.5v11l8.5-5.5z" fill="currentColor"/>'), close: svg('<path d="M7.5 7.5l9 9M16.5 7.5l-9 9"/>'),
	on: svg('<path d="M4.5 10v4h3l4 3.5v-11l-4 3.5z" fill="currentColor"/><path d="M15 9.5a3.6 3.6 0 0 1 0 5M17.5 7a7 7 0 0 1 0 10"/>'), off: svg('<path d="M4.5 10v4h3l4 3.5v-11l-4 3.5z" fill="currentColor"/><path d="M15.5 10l4 4M19.5 10l-4 4"/>'),
	heart: svg('<path d="M12 19s-7-4.4-7-9.3C5 7.3 6.8 5.8 8.7 5.8c1.4 0 2.6.8 3.3 2 .7-1.2 1.9-2 3.3-2 1.9 0 3.7 1.5 3.7 3.9C19 14.6 12 19 12 19z" fill="currentColor" stroke="none"/>')
};
var ui = document.createElement("div"); ui.className = "g-ui";
ui.innerHTML = '<div class="g-stage"></div><header class="g-hud"><div class="g-nums"><span><small>Score</small><b></b></span><span class="g-best"><small>Best</small><b></b></span></div><div class="g-now"><strong></strong><p></p></div>' +
	'<div class="g-side"><span class="g-lives"></span><button type="button" class="g-btn b-snd"></button><button type="button" class="g-btn b-pse" aria-label="Pause">' + ICO.pause + '</button></div></header>' +
	'<div class="g-boss" hidden><small></small><i><b></b></i></div><p class="g-ban" role="status"></p><p class="g-hint"></p><div class="g-veil" hidden></div><div class="g-card glass" role="dialog" aria-modal="true" hidden></div><div class="g-menu g-scroll" hidden></div>';
root.appendChild(ui);
function $(s){ return ui.querySelector(s); }
var hudEl = $(".g-hud"), stage = $(".g-stage"), card = $(".g-card"), veil = $(".g-veil"), menu = $(".g-menu"), ban = $(".g-ban"), hintEl = $(".g-hint"), bossEl = $(".g-boss"), seen = {};
function put(k, v, fn){ if (seen[k] !== v){ seen[k] = v; fn(v); } }
function drawHud(){
	var h = cur.hud();
	put("score", h.score, function(v){ $(".g-nums").hidden = v == null; $(".g-nums b").textContent = num(v || 0); });
	put("best", h.score == null ? 0 : Math.max(hiOf(cur), h.score), function(v){ $(".g-best b").textContent = num(v); });
	put("mid", h.mid, function(v){ $(".g-now strong").textContent = v; });
	put("tags", JSON.stringify(h.tags || []), function(){ $(".g-now p").innerHTML = (h.tags || []).map(function(t){ return '<span style="color:' + t[1] + '">' + t[0] + "</span>"; }).join(""); });
	put("lives", h.lives == null ? -1 : Math.max(0, h.lives), function(v){ var s = ""; for (var i = 0; i < v; i++) s += ICO.heart; $(".g-lives").innerHTML = s; $(".g-lives").setAttribute("aria-label", v < 0 ? "" : v + " lives"); });
	put("boss", h.boss ? h.boss[0] : "", function(v){ bossEl.hidden = !v; bossEl.querySelector("small").textContent = v; });
	if (h.boss) bossEl.querySelector("b").style.transform = "scaleX(" + clamp(h.boss[1], 0, 1).toFixed(3) + ")";
}
function drawSound(){ [].forEach.call(ui.querySelectorAll(".b-snd"), function(b){ b.innerHTML = muted ? ICO.off : ICO.on; b.setAttribute("aria-label", muted ? "Turn the sound on" : "Turn the sound off"); }); }
function banner(text, col, dur){
	ban.textContent = text; ban.style.color = col; ban.style.animation = "none"; void ban.offsetWidth;
	ban.style.animation = "g-ban " + (dur || 1.8) + "s ease both";
}
function hint(text){ hintEl.textContent = text || ""; hintEl.className = "g-hint h-" + (cur ? cur.id : ""); hintEl.style.animation = "none"; void hintEl.offsetWidth; if (text) hintEl.style.animation = "g-hint 5s ease both"; }
function showCard(html){ card.hidden = veil.hidden = !html; card.innerHTML = html || ""; }
var QUIT = function(){ return '<button type="button" class="btn" data-g="quit">' + (solo ? "Close" : "All games") + "</button>"; };
function cardPaused(){ showCard("<h3>Paused</h3><div><button type=\"button\" class=\"btn main\" data-g=\"resume\">Resume</button><button type=\"button\" class=\"btn\" data-g=\"play\">Start over</button>" + QUIT() + "</div>"); }
function cardOver(){
	showCard("<h3>" + (newHi ? "New best score" : "Game over") + "</h3><strong>" + num(lastScore) + "</strong><p>" + (cur.overLines ? cur.overLines() : []).concat(newHi ? [] : ["Best " + num(hiOf(cur))]).join("<br>") + "</p><div><button type=\"button\" class=\"btn main\" data-g=\"play\">Play again</button>" + QUIT() + "</div>");
	card.classList.toggle("hi", newHi);
}
function buildMenu(){
	menu.innerHTML = '<div class="g-top"><h2>Arcade</h2><button type="button" class="g-btn b-snd"></button><button type="button" class="g-btn" data-g="close" aria-label="Close the arcade">' + ICO.close + '</button></div><div class="g-grid">' +
		GAMES.map(function(g, i){ return '<button type="button" data-n="' + i + '"><canvas width="640" height="360"></canvas><b>' + g.name + "</b><small>" + (g.menuInfo ? g.menuInfo() : hiOf(g) ? "Best " + num(hiOf(g)) : "No score yet") + "</small></button>"; }).join("") + "</div>";
	drawSound();
	import("/js/os/art.js").then(function(m){ [].forEach.call(menu.querySelectorAll("canvas"), function(c, i){ m.art(c.getContext("2d"), 640, 360, GAMES[i].id); }); }, function(){});
}
ui.addEventListener("click", function(e){
	var b = e.target.closest("button"); if (!b) return;
	audio();
	var d = b.dataset.g;
	if (b.classList.contains("b-snd")){ toggleMute(); b.blur(); }
	else if (b.classList.contains("b-pse")){ b.blur(); pause(true); }
	else if (b.dataset.n){ sel = +b.dataset.n; run(GAMES[sel]); }
	else if (d === "resume") pause(false);
	else if (d === "play") play();
	else if (d === "quit") toMenu();
	else if (d === "close") closeArcade();
});

function gameOver(score){
	if (mode !== "play") return;
	mode = "over"; mT = 0; lastScore = Math.floor(score); newHi = false; seen.card = 0;
	if (lastScore > hiOf(cur)){ setHi(cur, lastScore); newHi = lastScore > 0; }
	blurText();
	SFX.over();
}

/* hidden input so phones open their keyboard for Type Rush */
var ti = document.createElement("input");
ti.type = "text";
["autocomplete", "autocorrect", "autocapitalize"].forEach(function(a){ ti.setAttribute(a, "off"); });
ti.spellcheck = false;
ti.setAttribute("aria-label", "Type here");
ti.style.cssText = "position:absolute;left:0;bottom:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0;background:transparent;color:transparent";
root.appendChild(ti);
ti.addEventListener("input", function(){
	var v = ti.value; ti.value = "";
	if (mode === "play" && cur && cur.text) for (var i = 0; i < v.length; i++) cur.text(v[i]);
});
function focusText(){ try { ti.focus({ preventScroll: true }); } catch (e){ ti.focus(); } }
function blurText(){ if (document.activeElement === ti) ti.blur(); }

function leave(){ if (cur && cur.leave) cur.leave(); if (cur && cur.unmount) cur.unmount(); stage.textContent = ""; }
function toMenu(){
	if (solo){ closeArcade(); return; }
	leave();
	cur = null; mode = "menu"; mT = 0; K = {}; showCard(""); hint(""); root.classList.remove("under");
	hudEl.hidden = bossEl.hidden = true; ban.textContent = ""; seen = {};
	clearFx(); layout(MENU); blurText(); startMusic();
	buildMenu(); menu.hidden = false; root.style.cursor = "";
	menu.querySelector('[data-n="' + sel + '"]').focus({ preventScroll: true });
}
function run(g){
	cur = g; save("ayka-arc-sel", String(GAMES.indexOf(g)));
	menu.hidden = true; hudEl.hidden = false; seen = {}; stage.textContent = ""; root.classList.toggle("under", !!g.mount);
	hudEl.className = "g-hud on-" + g.id; $(".b-pse").hidden = !!g.noPause;
	layout(g); drawSound();
	play();
}
function play(){
	audio(); clearFx(); K = {}; showCard("");
	mode = "play"; mT = 0; last = 0;
	cur.start();
	if (cur.mount && !stage.firstChild) cur.mount(stage);
	if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur();
	if (cur.wantsText) focusText();
	hint(cur.hint);
	root.style.cursor = cur.cursor || "";
	SFX.select();
}
function pause(on){
	if (on && mode === "play" && !cur.noPause){ mode = "paused"; dirty = true; K = {}; blurText(); cardPaused(); root.style.cursor = ""; if (!asleep) card.querySelector("button").focus({ preventScroll: true }); }
	else if (!on && mode === "paused"){ mode = "play"; last = 0; showCard(""); root.style.cursor = cur.cursor || ""; if (cur.wantsText) focusText(); }
}

function draw(){
	page(); ctx.globalAlpha = 1; sx = sy = 0;
	if (FX.shake && mode !== "paused"){ sx = rnd(-1, 1) * FX.shake * .8; sy = rnd(-1, 1) * FX.shake * .8; }
	if (cur){ cur.draw(); drawHud(); }
	else { sheet(["#070d11", "#122730", "#0a1519"]); drawStars(); }
	page();
	if (FX.flash){ ctx.globalAlpha = FX.flash * 0.4; ctx.fillStyle = C.hi; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}
function frame(ts){
	raf = requestAnimationFrame(frame);
	var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
	last = ts;
	if (mode === "paused"){ if (dirty){ dirty = false; draw(); } return; }
	T += dt; mT += dt;
	updateFx(dt);
	if (mode === "menu") updateStars(dt, 0.5);
	else if (mode === "play") cur.update(dt);
	else if (mode === "over" && !seen.card && mT > .7){ seen.card = 1; cardOver(); root.style.cursor = ""; }
	else if (mode === "over" && seen.card === 1 && mT > 1.1){ seen.card = 2; if (!asleep) card.querySelector("button").focus({ preventScroll: true }); }
	if (asleep && ++skip % 12) return;                       /* behind another window: no need to hurry */
	draw();
}

/* ---------- input ---------- */
var KEYMAP = { ArrowLeft: "l", KeyA: "l", ArrowRight: "r", KeyD: "r", ArrowUp: "u", KeyW: "u", ArrowDown: "d", KeyS: "d" };
function onKey(e, down){
	e.stopImmediatePropagation();
	if (e.ctrlKey || e.metaKey || e.altKey) return;
	var key = (e.key || "").toLowerCase(), code = e.code, go = code === "Space" || key === "enter";
	if (down && key === "escape"){
		e.preventDefault();
		if (mode === "play"){ if (cur.noPause) toMenu(); else pause(true); }
		else if (mode === "menu") closeArcade();
		else toMenu();
		return;
	}
	if (go && e.target.closest && e.target.closest("#game button")) return;             /* the button does its own job */
	if (mode === "play"){
		if (cur.wantsText){
			if (cur.key && cur.key(e, down)) return;
			if (down && key.length === 1 && document.activeElement !== ti){ e.preventDefault(); cur.text(e.key); }
			return;
		}
		if (cur.key && cur.key(e, down)) return;
		var k = KEYMAP[code];
		if (k){ e.preventDefault(); K[k] = down; return; }
		if (!down) return;
		if (key === "p" && !cur.noPause){ e.preventDefault(); pause(true); }
		else if (key === "m"){ e.preventDefault(); toggleMute(); }
		else if (code === "Space") e.preventDefault();
		return;
	}
	if (KEYMAP[code]) K[KEYMAP[code]] = false;
	if (!down) return;
	if (key === "m"){ toggleMute(); return; }
	if (mode === "menu"){
		var b = [].slice.call(menu.querySelectorAll("[data-n]")), i = b.indexOf(document.activeElement), d = /^Digit([1-9])$/.exec(code), col = b.filter(function(n){ return n.offsetTop === b[0].offsetTop; }).length;
		var mv = { l: -1, r: 1, u: -col, d: col }[KEYMAP[code]];
		if (mv){ e.preventDefault(); i = i < 0 ? sel : clamp(i + mv, 0, b.length - 1); b[i].focus(); SFX.move(); }
		else if (d && b[+d[1] - 1]) b[+d[1] - 1].click();
		else if (go){ e.preventDefault(); b[sel].click(); }
	}
	else if (go){ e.preventDefault(); if (mode === "paused") pause(false); else if (mT > 1.1 && !e.repeat) play(); }
	else if (mode === "paused" && key === "p") pause(false);
	else if (/^arrow/.test(key)){
		var l = [].slice.call(card.querySelectorAll("button")), n = l.indexOf(document.activeElement); if (!l.length) return;
		e.preventDefault(); l[(n + (key === "arrowright" || key === "arrowdown" ? 1 : l.length - 1) + l.length) % l.length].focus();
	}
}
addEventListener("keydown", function(e){ if (isOpen && !asleep) onKey(e, true); }, true);
addEventListener("keyup", function(e){ if (isOpen && !asleep) onKey(e, false); }, true);

function wpos(e){ var r = root.getBoundingClientRect(); return { x: ((e.clientX - r.left) / zoom - ox) / cw, y: ((e.clientY - r.top) / zoom - oy) / cw }; }
root.addEventListener("pointerdown", function(e){
	if (e.button || e.target.closest("button, .g-card, .g-menu, .g-scroll")) return;
	e.preventDefault();
	audio();
	var p = wpos(e), touch = e.pointerType !== "mouse";
	drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
	try { root.setPointerCapture(e.pointerId); } catch (err){}
	if (mode === "paused") pause(false);
	else if (mode === "play"){
		if (cur.wantsText) focusText();
		if (cur.ptr) cur.ptr("down", p.x, p.y, 0, 0, { down: true, touch: touch });
	}
});
root.addEventListener("click", function(e){ if (mode === "play" && cur && cur.wantsText && !e.target.closest("button")) focusText(); });
root.addEventListener("pointermove", function(e){
	var p = wpos(e), dx = 0, dy = 0;
	if (drag && drag.id === e.pointerId){ dx = (e.clientX - drag.x) / zoom / cw; dy = (e.clientY - drag.y) / zoom / cw; drag.x = e.clientX; drag.y = e.clientY; }
	if (mode === "play" && cur.ptr) cur.ptr("move", p.x, p.y, dx, dy, { down: !!drag, touch: e.pointerType !== "mouse" });
});
function endDrag(e){
	if (drag && mode === "play" && cur && cur.ptr){ var p = wpos(e); cur.ptr("up", p.x, p.y, 0, 0, { down: false, touch: e.pointerType !== "mouse" }); }
	drag = null;
}
root.addEventListener("pointerup", endDrag);
root.addEventListener("pointercancel", endDrag);
["wheel", "touchstart", "touchmove", "touchend"].forEach(function(t){
	root.addEventListener(t, function(e){ e.stopPropagation(); if (t !== "touchstart" && e.cancelable && !e.target.closest("button, input, .g-scroll")) e.preventDefault(); }, { passive: false });
});
function relayout(){ if (isOpen && root.clientWidth){ layout(cur || MENU); dirty = true; if (mode === "paused"){ dirty = false; draw(); } } }
addEventListener("resize", relayout);
if (window.visualViewport) visualViewport.addEventListener("resize", relayout);
if (window.ResizeObserver) new ResizeObserver(relayout).observe(root);
addEventListener("blur", function(){ K = {}; if (isOpen) pause(true); });
document.addEventListener("visibilitychange", function(){
	if (!isOpen || !document.hidden) return;
	pause(true);
	if (cur && cur.leave) cur.leave();
});
addEventListener("pagehide", function(){ if (cur && cur.leave) cur.leave(); });

function openArcade(id){
	if (isOpen) return;
	isOpen = true; asleep = false;
	var one = GAMES.filter(function(g){ return g.id === id; })[0];
	solo = !!one;
	root.hidden = false;
	if (!solo) document.documentElement.style.overflow = "hidden";
	dispatchEvent(new CustomEvent("ayka-game", { detail: true }));
	if (document.fonts) document.fonts.load("500 20px " + MONO).then(relayout, function(){});
	audio();
	cur = null; mode = "off"; mT = 0; last = 0; K = {}; clearFx(); FX.warp = solo ? 0 : 1;
	if (solo){ run(one); startMusic(); }
	else { SFX.unlock(); flash(.5); toMenu(); }
	cancelAnimationFrame(raf);
	raf = requestAnimationFrame(frame);
}
function nap(v){
	if (!isOpen || asleep === !!v) return;
	asleep = !!v;
	if (asleep){ pause(true); K = {}; blurText(); stopMusic(); }
	else { audio(); startMusic(); if (!card.hidden) card.querySelector("button").focus({ preventScroll: true }); }
}
function closeArcade(){
	if (!isOpen) return;
	leave();
	cur = null;
	isOpen = false; solo = false;
	root.hidden = true; showCard(""); menu.hidden = true; ban.textContent = ""; hint("");
	document.documentElement.style.overflow = "";
	stopMusic();
	cancelAnimationFrame(raf); raf = 0;
	K = {}; drag = null; mode = "off";
	blurText();
	dispatchEvent(new CustomEvent("ayka-game", { detail: false }));
}
window.AykaArcade = { open: openArcade, close: closeArcade, nap: nap, busy: function(){ return isOpen && !asleep; } };
})();
