/* The ASCII eye: opens, blinks, watches the visitor, then the view dives through its pupil into space.
   JavaScript port of iremcnar/eyeTutorial (eye.py), everything is procedural:
   noise textures + maths -> brightness -> character ramp, colour multiplied on top.

   const eye = createEye({ quality: 1 | 2 });
   eye.layout(width, height, columns);   eye.step(dt);   eye.canvas                                  */

const CANVAS_FONT = '"JetBrains Mono","Cascadia Mono",Consolas,Menlo,monospace';

export function createEye(opt){
opt = opt || {};

/* ---------- timeline ----------
   t  : seconds since the eye woke up (opening, blinks, gaze, twinkling)
   zt : position on the zoom timeline. It waits at T_Z0 until dive() is called. */
var T_OPEN   = 0.5;
var T_OPEN_D = 2.0;
var T_Z0     = 4.4;    // zoom starts
var T_ZD     = 8.5;    // zoom duration
var ZEND     = 14.0;
var T_SPACE  = T_Z0 + T_ZD;

/* ---------- eye geometry ---------- */
var WO = 0.78, HU = 0.30, HL = 0.20, RI = 0.27, RP0 = 0.098, GS0 = 0.085;

var RAMP = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
var NR = RAMP.length - 1;
var CI = {};
for (var _i = 0; _i < RAMP.length; _i++) CI[RAMP[_i]] = _i;

var TAU = Math.PI * 2, NA = 4096;

/* nebula palette: ember core, amber light, brass filaments */
var DEEP  = [0.80, 0.30, 0.07];
var LIGHT = [1.00, 0.80, 0.48];
var HALO  = [0.62, 0.24, 0.05];
var RIMC  = [1.00, 0.66, 0.26];

function mulberry(a){
	return function(){
		a |= 0; a = a + 0x6D2B79F5 | 0;
		var t = Math.imul(a ^ a >>> 15, 1 | a);
		t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
var rnd = mulberry(5), prnd = mulberry(9);
function uni(r, a, b){ return a + (b - a) * r(); }

function clamp01(x){ return x < 0 ? 0 : x > 1 ? 1 : x; }
function ss(a, b, x){ var t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
function ease(t){ t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }
function zp(t){ return ease((t - T_Z0) / T_ZD); }

/* ---------- procedural textures ---------- */
var TS, TG, TW, TV, TV2, A1, A2, A3, A4;

function up2add(out, n, g, amp){
	var b = new Float32Array(g * g), k, j, x, y;
	for (k = 0; k < g * g; k++) b[k] = rnd();
	var i0 = new Int32Array(n), i1 = new Int32Array(n), f = new Float32Array(n);
	for (k = 0; k < n; k++){
		var p = k * g / n, a = Math.floor(p), ff = p - a;
		i0[k] = a % g; i1[k] = (i0[k] + 1) % g; f[k] = ff * ff * (3 - 2 * ff);
	}
	var tmp = new Float32Array(g * n);
	for (j = 0; j < g; j++){
		var o = j * n, bo = j * g;
		for (k = 0; k < n; k++) tmp[o + k] = b[bo + i0[k]] * (1 - f[k]) + b[bo + i1[k]] * f[k];
	}
	for (y = 0; y < n; y++){
		var r0 = i0[y] * n, r1 = i1[y] * n, fy = f[y], oo = y * n;
		for (x = 0; x < n; x++) out[oo + x] += amp * (tmp[r0 + x] * (1 - fy) + tmp[r1 + x] * fy);
	}
}

function norm(a, k){
	var s = 0, i, n = a.length;
	for (i = 0; i < n; i++) s += a[i];
	var mean = s / n, q = 0;
	for (i = 0; i < n; i++){ var d = a[i] - mean; q += d * d; }
	var den = Math.sqrt(q / n) * k + 1e-9;
	for (i = 0; i < n; i++) a[i] = clamp01(0.5 + (a[i] - mean) / den);
	return a;
}

function tex2d(n, grids){
	var out = new Float32Array(n * n), amp = 1;
	for (var i = 0; i < grids.length; i++){ up2add(out, n, grids[i], amp); amp *= 0.55; }
	return norm(out, 4);
}

function noise1d(n, g){
	var base = new Float32Array(g), o = new Float32Array(n), k;
	for (k = 0; k < g; k++) base[k] = rnd();
	for (k = 0; k < n; k++){
		var p = k * g / n, a = Math.floor(p), i0 = a % g, i1 = (i0 + 1) % g, f = p - a;
		f = f * f * (3 - 2 * f);
		o[k] = base[i0] * (1 - f) + base[i1] * f;
	}
	return o;
}

function fold(a){ for (var i = 0; i < a.length; i++) a[i] = 1 - Math.abs(2 * a[i] - 1); return a; }

function combo(w, gs){
	var out = new Float32Array(NA);
	for (var j = 0; j < gs.length; j++){
		var nz = noise1d(NA, gs[j]);
		for (var i = 0; i < NA; i++) out[i] += w[j] * nz[i];
	}
	return norm(out, 3);
}

function bil(T, n, u, v){
	var m = n - 1, u0 = Math.floor(u), v0 = Math.floor(v), fu = u - u0, fv = v - v0;
	var i0 = u0 & m, j0 = v0 & m, i1 = (i0 + 1) & m, j1 = (j0 + 1) & m;
	var r0 = j0 * n, r1 = j1 * n;
	return (T[r0 + i0] * (1 - fu) + T[r0 + i1] * fu) * (1 - fv) + (T[r1 + i0] * (1 - fu) + T[r1 + i1] * fu) * fv;
}

function buildTextures(){
	TS  = tex2d(1024, [6, 20, 64, 200]);
	TG  = tex2d(1024, [8, 24, 64, 160]);
	TW  = new Float32Array(512 * 512);
	for (var i = 0; i < TW.length; i++) TW[i] = rnd();
	TV  = fold(tex2d(512, [5, 12, 30]));
	TV2 = fold(tex2d(512, [3, 7, 16]));
	A1 = combo([0.5, 0.3, 0.2], [900, 300, 120]);
	A2 = combo([0.5, 0.3, 0.2], [700, 200, 80]);
	A3 = norm(noise1d(NA, 13), 3);
	A4 = norm(noise1d(NA, 48), 3);
}

/* ---------- stars ---------- */
var NS = 3200;
var SX = new Float32Array(NS), SY = new Float32Array(NS), SD = new Float32Array(NS), SB = new Float32Array(NS);
var SCR = new Float32Array(NS), SCG = new Float32Array(NS), SCB = new Float32Array(NS);
var SPH = new Float32Array(NS), SF = new Float32Array(NS);
(function(){
	for (var i = 0; i < NS; i++){
		SX[i] = uni(rnd, -1, 1); SY[i] = uni(rnd, -1, 1); SD[i] = uni(rnd, 0.06, 1);
		SB[i] = 0.10 + 0.90 * Math.pow(rnd(), 3.5);
		var tm = Math.pow(rnd(), 1.5);
		SCR[i] = 0.92 + 0.08 * tm; SCG[i] = 0.86 - 0.18 * tm; SCB[i] = 0.76 - 0.44 * tm;
		SPH[i] = uni(rnd, 0, 6.28); SF[i] = uni(rnd, 1, 3.5);
	}
})();

/* ---------- gaze keyframes ---------- */
var GZ = [[0, 0, 0]];
(function(){
	var r = mulberry(4), tc = 1.7;
	while (tc < 240){ GZ.push([tc, uni(r, -0.045, 0.045), uni(r, -0.022, 0.02)]); tc += uni(r, 0.9, 2.4); }
})();

/* ---------- eyelashes ---------- */
var UP_L = [], LO_L = [];
(function(){
	var r = mulberry(21), i;
	for (i = 0; i < 44; i++) UP_L.push([-0.92 + 1.84 * i / 43, uni(r, 0.92, 1.08)]);
	for (i = 0; i < 20; i++) LO_L.push([-0.70 + 1.40 * i / 19, uni(r, 0.90, 1.10)]);
})();

/* ---------- layout / buffers ---------- */
var CW, CH, COLS, ROWS, W, H, U, SS = 1, OX = 0, OY = 0, GW, GH, N, DPR, CWP, CHP, FS;
var Xs, Ys, RSs, RSC, HSC;
var img, pmS, cellsR, cellsG, cellsB, idx, prev, fgR, fgG, fgB, pmc, li, vigc;
var blA, blB, colorImg;
var gcv = document.createElement("canvas"), tcv = document.createElement("canvas");
var gctx = gcv.getContext("2d", { alpha: false }), tctx = tcv.getContext("2d");
var out = opt.canvas || document.createElement("canvas"), octx = out.getContext("2d", { alpha: false });
var atlas = document.createElement("canvas"), actx = atlas.getContext("2d");
var charRatio = 0.6;

function measureFont(){
	actx.font = "700 100px " + CANVAS_FONT;
	charRatio = actx.measureText("M").width / 100 || 0.6;
}

function layout(vw, vh, cols, dpr){
	DPR = dpr || 1;
	CWP = Math.max(4, Math.round(vw / cols * DPR));
	CW = CWP / DPR;
	FS = CW / charRatio;
	CHP = Math.max(6, Math.round(FS * 1.12 * DPR));
	CH = CHP / DPR;

	COLS = Math.ceil(vw / CW); COLS += COLS & 1;
	ROWS = Math.ceil(vh / CH); ROWS += ROWS & 1;
	W = COLS * CW; H = ROWS * CH;
	U = Math.min(H, W / 1.75);
	N = COLS * ROWS;
	SS = opt.quality === 2 && N <= 13000 ? 2 : 1;
	GW = COLS * SS; GH = ROWS * SS;

	Xs = new Float32Array(GW); Ys = new Float32Array(GH);
	for (var x = 0; x < GW; x++) Xs[x] = ((x + 0.5) * (CW / SS) - W / 2) / U;
	for (var y = 0; y < GH; y++) Ys[y] = ((y + 0.5) * (CH / SS) - H / 2) / U;
	RSs = new Float32Array(GW * GH);
	for (y = 0; y < GH; y++) for (x = 0; x < GW; x++) RSs[y * GW + x] = Math.sqrt(Xs[x] * Xs[x] + Ys[y] * Ys[y]);

	RSC = new Float32Array(N); HSC = new Float32Array(N);
	for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++){
		var cx = ((c + 0.5) * CW - W / 2) / U, cy = ((r + 0.5) * CH - H / 2) / U, k = r * COLS + c;
		RSC[k] = Math.sqrt(cx * cx + cy * cy);
		HSC[k] = ((Math.imul(r, 73856093) ^ Math.imul(c, 19349663) ^ 0x5bd1e995) >>> 0) % 1009 / 1009;
	}

	img = new Float32Array(GW * GH * 3); pmS = new Float32Array(GW * GH);
	cellsR = new Float32Array(N); cellsG = new Float32Array(N); cellsB = new Float32Array(N);
	idx = new Int16Array(N); prev = new Int16Array(N);
	fgR = new Float32Array(N); fgG = new Float32Array(N); fgB = new Float32Array(N);
	pmc = new Float32Array(N); li = new Float32Array(N); vigc = new Float32Array(N);
	blA = new Float32Array(Math.ceil(GW / 2) * Math.ceil(GH / 2) * 3);
	blB = new Float32Array(Math.ceil(GW / 4) * Math.ceil(GH / 4) * 3);

	/* canvases */
	gcv.width = COLS * CWP; gcv.height = ROWS * CHP;
	tcv.width = COLS; tcv.height = ROWS;
	out.width = Math.round(vw * DPR); out.height = Math.round(vh * DPR);
	OX = Math.round((out.width - gcv.width) / 2); OY = Math.round((out.height - gcv.height) / 2);
	gctx.fillStyle = "#000"; gctx.fillRect(0, 0, gcv.width, gcv.height);
	colorImg = tctx.createImageData(COLS, ROWS);

	/* glyph atlas: one white glyph per ramp char */
	atlas.width = RAMP.length * CWP; atlas.height = CHP;
	actx.clearRect(0, 0, atlas.width, atlas.height);
	actx.font = "700 " + (FS * DPR) + "px " + CANVAS_FONT;
	actx.fillStyle = "#fff"; actx.textAlign = "center"; actx.textBaseline = "middle";
	for (var i = 1; i < RAMP.length; i++) actx.fillText(RAMP[i], (i + 0.5) * CWP, CHP * 0.54);
}

/* ---------- timeline helpers ---------- */
var blinkAt = 3.3, br = mulberry(33);
function blinkC(t){
	var d = t - blinkAt;
	if (d > 0.36){ blinkAt = t + (br() < 0.18 ? 0.25 : uni(br, 2.6, 6.5)); return 0; }
	if (d < 0 || zt > T_Z0 + 1) return 0;
	if (d < 0.09) return ease(d / 0.09);
	if (d < 0.12) return 1;
	return 1 - ease((d - 0.12) / 0.24);
}

function lidOpen(t){
	var k = ease((t - T_OPEN) / T_OPEN_D);
	k = k * (1 + 0.035 * Math.sin(Math.PI * k));
	BL = blinkC(t);
	return Math.min(1, k) * (1 - 0.985 * BL);
}

var GX = 0, GY = 0, BL = 0, LX = 0, LY = 0, lookX = 0, lookY = 0;
function gaze(t){
	if (t > 230) t = 2 + (t % 228);
	var px = 0, py = 0, cx = 0, cy = 0, te = 0;
	for (var i = 0; i < GZ.length; i++){
		if (GZ[i][0] <= t){ px = cx; py = cy; cx = GZ[i][1]; cy = GZ[i][2]; te = GZ[i][0]; }
		else break;
	}
	var k = ease((t - te) / 0.09);
	var gx = px + (cx - px) * k, gy = py + (cy - py) * k;
	gx += 0.003 * Math.sin(t * 1.3);
	gy += 0.002 * Math.sin(t * 1.1 + 1);
	var amp = 1 - ease((zt - T_Z0) / 2.5);
	gx = gx * 0.55 + LX * 0.10; gy = gy * 0.55 + LY * 0.050;   /* the eye watches the visitor */
	gy -= 0.03 * BL;
	GX = gx * amp; GY = gy * amp;
}

var LE_vu = 0, LE_vl = 0, LE_cl = 0;
function lidEdges(u0, ou){
	var s = u0 / WO, wu = s < -0.12 ? 0.88 : 1.12;
	var cu = Math.pow(Math.max(0, 1 - Math.pow((s + 0.12) / wu, 2)), 0.8);
	var cl = Math.pow(Math.max(0, 1 - (s - 0.08) * (s - 0.08)), 0.9);
	var vc = 0.03 * cl;
	var vl = vc + (HL * cl - vc) * (0.35 + 0.65 * ou);
	LE_vu = vl + (-HU * cu - vl) * ou; LE_vl = vl; LE_cl = cl;
}

/* ---------- nebula ---------- */
var NBr = 0, NBg = 0, NBb = 0;
function nebula(xs, ys, sz, t){
	var hx = xs / sz, hy = -ys / sz;
	if (hx * hx + hy * hy > 17.6){ NBr = NBg = NBb = 0; return; }
	var nC = bil(TG, 1024, hx * 16 + 400, hy * 16 + 100);
	var nD = bil(TG, 1024, hx * 16 + 90, hy * 16 + 530);
	var nA = bil(TG, 1024, hx * 42 + 300, hy * 42 + 700 + t * 0.8);
	var hxw = hx + 0.40 * (nC - 0.5) + 0.05 * (nA - 0.5);
	var hyw = hy + 0.40 * (nD - 0.5) + 0.05 * (nA - 0.5);
	var q = Math.sqrt(hxw * hxw + hyw * hyw) / 0.80 - 1;
	var r = 0, g = 0, b = 0;
	if (q < 2.2){
		var nB = bil(TG, 1024, hx * 110 + 80, hy * 110 + 200);
		var tex = 1 + (0.62 + 0.80 * nB - 1) * 0.8;
		var body, e = 0;
		if (q < 0){
			var ins = clamp01(-q / 0.80);
			body = 0.5 + 0.5 * Math.sqrt(ins);
			e = Math.pow(ins, 0.8);
		} else body = Math.exp(-q * 3) * 0.5;
		var bt = body * tex;
		r = bt * (DEEP[0] + (LIGHT[0] - DEEP[0]) * e);
		g = bt * (DEEP[1] + (LIGHT[1] - DEEP[1]) * e);
		b = bt * (DEEP[2] + (LIGHT[2] - DEEP[2]) * e);
	}
	if (q > 0){
		var halo = Math.exp(-Math.min(q, 10) * 1.6) * 0.20 * (0.5 + nA);
		r += halo * HALO[0]; g += halo * HALO[1]; b += halo * HALO[2];
	}
	var rq = (q + 0.04) / 0.14, rim = Math.exp(-rq * rq);
	if (rim > 0.002 || q < 0){
		var rid = clamp01((bil(TV, 512, hxw * 120 + 50, hyw * 120 + 300 + t * 0.6) - 0.86) * 7);
		var kr = rim * (0.20 + 0.9 * rid) * (0.5 + nA) + (q < 0 ? rid * Math.min(-q, 1) * 0.25 : 0);
		r += kr * RIMC[0]; g += kr * RIMC[1]; b += kr * RIMC[2];
	}
	NBr = r; NBg = g; NBb = b;
}

/* ---------- world: stars, shooting stars, comet ---------- */
var streaks = [];
var WS = { nextShoot: 1e9, nextComet: 0 };
var warp = 0, parX = 0, parY = 0, tparX = 0, tparY = 0;
/* nebula follows the cursor (offset in eye units, eased) */
var NFX = 0, NFY = 0, NVX = 0, NVY = 0;

function resetWorld(){
	streaks.length = 0;
	WS.nextShoot = WS.nextComet = 1e9;
	for (var i = 0; i < NS; i++) SD[i] = uni(rnd, 0.06, 1);
}

function updateWorld(t, dt, prog){
	var vf = 0.010 + 0.05 * prog + (zt > T_SPACE ? 0.015 : 0) + warp;
	for (var i = 0; i < NS; i++){
		SD[i] -= vf * dt;
		if (SD[i] < 0.06){ SD[i] += 0.94; SX[i] = uni(rnd, -1, 1); SY[i] = uni(rnd, -1, 1); }
	}
	var hw = W / (2 * U), hh = H / (2 * U);
	if (WS.nextShoot > 1e8 && zt > T_SPACE - 4) WS.nextShoot = t + 1;
	if (WS.nextComet > 1e8 && zt > T_SPACE) WS.nextComet = t + 1.5;
	if (t > WS.nextShoot){
		WS.nextShoot = t + (zt > T_SPACE + 6 ? uni(prnd, 3.5, 8) : uni(prnd, 2.2, 4.5));
		var ang = uni(prnd, 18, 62) * Math.PI / 180, sgn = prnd() < 0.5 ? -1 : 1, spd = uni(prnd, 0.7, 1.2);
		streaks.push({ x: uni(prnd, -0.8, 0.8) * hw, y: uni(prnd, -0.9, -0.3) * hh,
			vx: sgn * Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
			life: uni(prnd, 0.9, 1.4), tail: uni(prnd, 0.14, 0.26), age: 0,
			c: [1.0, 0.92, 0.78], soft: false });
	}
	if (t > WS.nextComet){
		WS.nextComet = t + 85;
		streaks.push({ x: -hw * 1.05, y: -0.28, vx: 0.030 * hw / 0.875, vy: 0.008, life: 70, tail: 0.22, age: 0,
			c: [1.0, 0.80, 0.50], soft: true });
	}
	for (i = streaks.length - 1; i >= 0; i--){
		streaks[i].age += dt;
		if (streaks[i].age >= streaks[i].life) streaks.splice(i, 1);
	}
}

function put(k, ch, cr, cg, cb, a){
	idx[k] = CI[ch]; fgR[k] = cr * a; fgG[k] = cg * a; fgB[k] = cb * a;
}

function stampStreak(s){
	var hx = s.x + s.vx * s.age, hy = s.y + s.vy * s.age;
	var sp = Math.hypot(s.vx, s.vy), dx = s.vx / sp, dy = s.vy / sp;
	var fade = Math.pow(Math.sin(Math.PI * Math.min(1, s.age / s.life)), 0.7);
	if (fade < 0.02) return;
	var tc;
	if (Math.abs(dy) < 0.38 * Math.abs(dx)) tc = "-";
	else if (Math.abs(dx) < 0.38 * Math.abs(dy)) tc = "|";
	else if (dx * dy > 0) tc = "\\";
	else tc = "/";
	var n = Math.max(6, (s.tail * U / (CW * 0.8)) | 0);
	for (var k = 0; k < n; k++){
		var f = k / n;
		var c = Math.floor((W / 2 + (hx - dx * s.tail * f) * U) / CW);
		var r = Math.floor((H / 2 + (hy - dy * s.tail * f) * U) / CH);
		var b = Math.pow(1 - f, 1.3) * fade;
		if (b < 0.08 || r < 0 || r >= ROWS || c < 0 || c >= COLS) continue;
		var kk = r * COLS + c;
		if (pmc[kk] < 0.5) continue;
		var ch = k === 0 ? (s.soft ? "*" : "@") : s.soft ? (b > 0.35 ? ":" : ".") : (b > 0.30 ? tc : ".");
		put(kk, ch, s.c[0], s.c[1], s.c[2], Math.min(1, 0.3 + b) * vigc[kk]);
	}
}

var RAYS = [];
function stampStars(t, gs, amt, offx, offy){
	if (amt <= 0.003) return;
	var nb = 0, iDot = CI["."], iPlus = CI["+"], iStar = CI["*"], iAt = CI["@"];
	for (var i = 0; i < NS; i++){
		var d = SD[i];
		var c = Math.floor((W * 0.5 + (SX[i] * gs / d + offx) * U) / CW);
		if (c < 0 || c >= COLS) continue;
		var r = Math.floor((H * 0.5 + (SY[i] * gs / d + offy) * U) / CH);
		if (r < 0 || r >= ROWS) continue;
		var alpha = ss(1.0, 0.82, d) * (0.80 + 0.20 * Math.sin(t * SF[i] + SPH[i])) * amt;
		if (alpha <= 0.04) continue;
		var k = r * COLS + c;
		if (pmc[k] <= 0.5) continue;
		var b = SB[i] * alpha * (1 + 0.05 / d);
		if (!(b > li[k] * 0.7)) continue;
		idx[k] = b < 0.20 ? iDot : b < 0.42 ? iPlus : iStar;
		var a = clamp01(0.35 + 0.9 * b) * vigc[k];
		fgR[k] = SCR[i] * a; fgG[k] = SCG[i] * a; fgB[k] = SCB[i] * a;
		if (b > 0.55 && nb < 40){ RAYS[nb++] = [i, r, c, b]; }
	}
	for (var j = 0; j < nb; j++){
		var ii = RAYS[j][0], rr = RAYS[j][1], cc = RAYS[j][2], bb = RAYS[j][3];
		var kc = rr * COLS + cc, v = vigc[kc];
		var cr = SCR[ii] * v, cg = SCG[ii] * v, cb = SCB[ii] * v;
		idx[kc] = bb > 0.85 ? iAt : iStar;
		var ln = (2 + 6 * (bb - 0.5)) | 0;
		for (var q = 1; q <= ln; q++){
			var aa = (1 - q / (ln + 1)) * bb;
			var dv = (q >> 1) + (q > 2 ? 1 : 0);
			var offs = [[0, q, "-"], [0, -q, "-"], [dv, 0, "|"], [-dv, 0, "|"]];
			for (var o = 0; o < 4; o++){
				var dr = offs[o][0], dc = offs[o][1];
				if (dr === 0 && dc === 0) continue;
				var r2 = rr + dr, c2 = cc + dc;
				if (r2 < 0 || r2 >= ROWS || c2 < 0 || c2 >= COLS) continue;
				var k2 = r2 * COLS + c2;
				if (pmc[k2] > 0.5 && li[k2] < aa * 0.8){
					var m2 = Math.min(1, 0.25 + aa);
					put(k2, aa > 0.18 ? offs[o][2] : ".", cr, cg, cb, m2);
				}
			}
		}
	}
}

function pickLash(aa){
	var ang = (Math.atan2(-Math.sin(aa), Math.cos(aa)) * 180 / Math.PI) % 180;
	if (ang < 0) ang += 180;
	if (ang < 25 || ang >= 155) return "-";
	if (ang < 70) return "/";
	if (ang < 110) return "|";
	return "\\";
}

function drawLash(bu, bv, a0, L, curl, cr, ct, nmax, tip, z){
	var n = Math.max(2, Math.min(nmax, (L * z * U / (CW * 0.85)) | 0));
	var step = L / n, ue = bu, ve = bv;
	for (var k = 0; k < n; k++){
		var tt = k / Math.max(1, n - 1), aa = a0 + curl * tt * tt;
		ue += Math.cos(aa) * step; ve += Math.sin(aa) * step;
		var c = Math.floor((W / 2 + ue * z * U) / CW), r = Math.floor((H / 2 + ve * z * U) / CH);
		if (r < 0 || r >= ROWS || c < 0 || c >= COLS) continue;
		var kk = r * COLS + c;
		idx[kk] = CI[(k === n - 1 && n >= 4) ? tip : pickLash(aa)];
		fgR[kk] = cr[0] + (ct[0] - cr[0]) * tt;
		fgG[kk] = cr[1] + (ct[1] - cr[1]) * tt;
		fgB[kk] = cr[2] + (ct[2] - cr[2]) * tt;
	}
}

var UP_ROOT = [0.16, 0.10, 0.07], UP_TIP = [0.30, 0.19, 0.13];
var LO_ROOT = [0.17, 0.11, 0.08], LO_TIP = [0.30, 0.20, 0.14];
var DEG = Math.PI / 180;

function stampLashes(z, ou){
	if (z > 2.6) return;
	var cl = 1 - Math.pow(ou, 0.8), i, s0, u0;
	for (i = 0; i < UP_L.length; i++){
		s0 = UP_L[i][0]; u0 = s0 * WO;
		lidEdges(u0, ou);
		var bv = LE_vu - 0.055 * s0;
		var aOpen = (-90 + 26 * s0) * DEG;
		var aClosed = s0 >= 0 ? (90 - 20 * s0) * DEG : (-270 - 20 * s0) * DEG;
		var a0 = aOpen + (aClosed - aOpen) * cl;
		var edge = Math.sqrt(Math.max(0, 1 - s0 * s0));
		var Lh = (0.070 + 0.050 * edge) * UP_L[i][1];
		drawLash(u0, bv, a0, Lh, -22 * s0 * DEG * (1 - cl), UP_ROOT, UP_TIP, 40, "'", z);
	}
	for (i = 0; i < LO_L.length; i++){
		s0 = LO_L[i][0]; u0 = s0 * WO;
		lidEdges(u0, ou);
		drawLash(u0, LE_vl - 0.055 * s0, (90 - 20 * s0) * DEG, 0.034 * (0.5 + 0.8 * LE_cl) * LO_L[i][1],
			12 * (s0 > 0 ? 1 : -1) * DEG, LO_ROOT, LO_TIP, 16, ".", z);
	}
}

/* ---------- bloom (glow around bright areas) ---------- */
function bloomPass(buf, f){
	var bw = Math.ceil(GW / f), bh = Math.ceil(GH / f), n = bw * bh, i, x, y;
	buf.fill(0, 0, n * 3);
	for (y = 0; y < GH; y++){
		var by = (y / f | 0) * bw;
		for (x = 0; x < GW; x++){
			var k3 = (y * GW + x) * 3, bi = (by + (x / f | 0)) * 3;
			var a = img[k3] - 0.45, b = img[k3 + 1] - 0.45, c = img[k3 + 2] - 0.45;
			if (a > 0) buf[bi] += a;
			if (b > 0) buf[bi + 1] += b;
			if (c > 0) buf[bi + 2] += c;
		}
	}
	var inv = 1 / (f * f);
	for (i = 0; i < n * 3; i++) buf[i] *= inv;
	var tmp = new Float32Array(n * 3);
	for (var it = 0; it < 2; it++){
		for (y = 0; y < bh; y++) for (x = 0; x < bw; x++){
			var o = (y * bw + x) * 3;
			var l = (y * bw + Math.max(x - 1, 0)) * 3, rr = (y * bw + Math.min(x + 1, bw - 1)) * 3;
			var u = (Math.max(y - 1, 0) * bw + x) * 3, d = (Math.min(y + 1, bh - 1) * bw + x) * 3;
			for (var ch = 0; ch < 3; ch++)
				tmp[o + ch] = (buf[o + ch] * 2 + buf[l + ch] + buf[rr + ch] + buf[u + ch] + buf[d + ch]) / 6;
		}
		buf.set(tmp);
	}
	return bw;
}

function bloom(){
	var bwA = bloomPass(blA, 2), bwB = bloomPass(blB, 4);
	for (var y = 0; y < GH; y++){
		var ra = (y >> 1) * bwA, rb = (y >> 2) * bwB;
		for (var x = 0; x < GW; x++){
			var k3 = (y * GW + x) * 3, a = (ra + (x >> 1)) * 3, b = (rb + (x >> 2)) * 3;
			img[k3]     += 0.40 * blA[a]     + 0.30 * blB[b];
			img[k3 + 1] += 0.40 * blA[a + 1] + 0.30 * blB[b + 1];
			img[k3 + 2] += 0.40 * blA[a + 2] + 0.30 * blB[b + 2];
		}
	}
}

/* ---------- one frame ---------- */
var FULL = false, zt = T_Z0;
var AMB = [0.80, 0.45, 0.10], RUST = [0.42, 0.20, 0.06];

function frame(t, dt){
	var prog = zp(zt), idle = ease(t / T_Z0);
	var z = Math.exp(Math.log(ZEND) * prog) * (1 + 0.05 * idle + 0.004 * Math.sin(t * 0.9));
	var zsp = zt < T_SPACE ? z : ZEND * Math.exp(0.03 * Math.min(zt - T_SPACE, 120));
	var gs = Math.min(6, GS0 * Math.pow(zsp, 1.25));
	var gh = Math.min(1.15, GS0 * Math.pow(z, 1.25));
	var ou = lidOpen(t);
	gaze(t);
	var gx = GX, gy = GY;
	var Rp = RP0 * (0.76 + 0.24 * ease((t - 1.8) / 3.5)) * (1 + 0.025 * Math.sin(1.9 * t)) * (1 + 0.30 * prog);
	var Rps = Rp * z;
	var full = FULL = Rps * 0.72 > 1.03;
	var starAmt = ease((zt - (T_Z0 + 1.2)) / 4.0);
	var nebAmt = ease((zt - (T_Z0 + 2.6)) / 6.5);
	updateWorld(t, dt, prog);

	var offx = gx * z, offy = gy * z;
	var neb = nebAmt > 0.002, nebK = 1.25 * Math.pow(nebAmt, 1.3);
	var drift = ease((zt - T_SPACE) / 20);
	var nsz = 0.17 * gh * (1 + 0.25 * drift);
	/* glide the nebula toward the cursor once we are out in space */
	var follow = ease((zt - (T_SPACE - 2.5)) / 3);
	var tgX = tparX * W / 2 / U * follow, tgY = tparY * H / 2 / U * follow;
	/* critically-damped spring: eases in AND out, no snapping. lower NEB_SPEED = slower */
	var NEB_SPEED = 0.9;
	for (var sub = 0, h = dt / 4; sub < 4; sub++){
		NVX += (-2 * NEB_SPEED * NVX - NEB_SPEED * NEB_SPEED * (NFX - tgX)) * h;
		NVY += (-2 * NEB_SPEED * NVY - NEB_SPEED * NEB_SPEED * (NFY - tgY)) * h;
		NFX += NVX * h; NFY += NVY * h;
	}
	var ncx = offx + NFX + 0.03 * drift * Math.sin(t * 0.07);
	var ncy = offy + NFY;

	var iz = 1 / z, px = iz * (CH / SS) / U, apx = 1.6 * px;
	var near = z < 3.4, skinOn = near && z < 2.6;
	var fadeC = clamp01(1 - (z - 1.6) / 2.4);
	var lpx = 1.4 * px;

	for (var jy = 0; jy < GH; jy++){
		var Y = Ys[jy], v = Y * iz;
		for (var jx = 0; jx < GW; jx++){
			var X = Xs[jx], k = jy * GW + jx, k3 = k * 3;
			var sr = 0.010, sg = 0.006, sb = 0.004;
			if (neb){
				nebula(X - ncx, Y - ncy, nsz, t);
				sr += NBr * nebK; sg += NBg * nebK; sb += NBb * nebK;
			}
			if (full){ img[k3] = sr; img[k3 + 1] = sg; img[k3 + 2] = sb; pmS[k] = 1; continue; }

			var u = X * iz, pu = u - gx, pv = v - gy, r = Math.sqrt(pu * pu + pv * pv);
			var s = 0, vt = 0, vu = 0, vl = 0, du_in = 0, dl_in = 0, m_in = 0;
			if (near){
				s = u / WO;
				var sa = s < -1.3 ? -1.3 : s > 1.3 ? 1.3 : s;
				var wu = sa < -0.12 ? 0.88 : 1.12;
				var q1 = (sa + 0.12) / wu; q1 = 1 - q1 * q1;
				var cu = q1 > 0 ? Math.pow(q1, 0.8) : 0;
				var q2 = 1 - (sa - 0.08) * (sa - 0.08);
				var cl = q2 > 0 ? Math.pow(q2, 0.9) : 0;
				vt = v + 0.055 * s;
				var vc = 0.03 * cl;
				vl = vc + (HL * cl - vc) * (0.35 + 0.65 * ou);
				vu = vl + (-HU * cu - vl) * ou;
				du_in = vt - vu; dl_in = vl - vt;
				m_in = clamp01(Math.min(du_in, dl_in) / apx + 0.5);
			}

			/* iris */
			var ang = Math.atan2(pv, pu) / TAU; ang -= Math.floor(ang);
			var ia = (ang * NA | 0) & 4095;
			var rn = (r - Rp) / (RI - Rp); rn = rn < 0 ? 0 : rn > 1.3 ? 1.3 : rn;
			var rb = rn * 14, i0 = rb | 0, fr = rb - i0;
			var fib = 0.55 * A1[ia] + 0.45 * (A2[(ia + i0 * 131) & 4095] * (1 - fr) + A2[(ia + (i0 + 1) * 131) & 4095] * fr);
			var zig = Math.abs((ang * 34) % 1 - 0.5) * 2 - 0.5;
			var cr = 0.34 + 0.20 * (A3[ia] - 0.5) + 0.035 * zig;
			var mm = ss(-0.10, 0.22, rn - cr), fb = 0.45 + 1.05 * fib;
			var irR = (AMB[0] + (RUST[0] - AMB[0]) * mm) * fb;
			var irG = (AMB[1] + (RUST[1] - AMB[1]) * mm) * fb;
			var irB = (AMB[2] + (RUST[2] - AMB[2]) * mm) * fb;
			var e1 = (rn - cr) / 0.07, glw = Math.exp(-e1 * e1) * (0.2 + fib);
			irR += 0.22 * glw; irG += 0.11 * glw;
			var mul = (1 - 0.82 * ss(0.62, 1.0, rn)) * (0.55 + 0.45 * ss(0, 0.07, rn));
			if (A4[ia] > 0.72) mul *= 1 - 0.55 * ss(0.65, 0.18, rn);
			if (near) mul *= 0.30 + 0.70 * ss(0, 0.16, du_in);
			irR *= mul; irG *= mul; irB *= mul;

			var inR, inG, inB;
			if (near){
				var cw = ss(0.40, 0.95, Math.abs(s));
				var sh = (0.38 + 0.62 * ss(0, 0.22, du_in)) * (0.72 + 0.28 * ss(0, 0.10, dl_in)) * (1 - 0.30 * cw);
				var kc = cw * 0.35;
				var scR = (0.86 + 0.04 * kc) * sh, scG = (0.81 - 0.32 * kc) * sh, scB = (0.74 - 0.36 * kc) * sh;
				var vein = (bil(TV2, 512, u * 85 + 40, v * 85 + 70) - 0.925) * 14;
				if (vein > 0){
					vein = (vein > 1 ? 1 : vein) * (0.25 + 0.75 * cw) * ss(0.12, 0.32, Math.abs(pu)) * 0.65;
					scR += (0.62 - scR) * vein; scG += (0.15 - scG) * vein; scB += (0.14 - scB) * vein;
				}
				var im = clamp01((RI - r) / apx + 0.5);
				inR = scR + (irR - scR) * im; inG = scG + (irG - scG) * im; inB = scB + (irB - scB) * im;
			} else { inR = irR; inG = irG; inB = irB; }

			/* pupil = portal to space */
			var vig = 0.25 + 0.75 * ss(0, 0.30 * Rps, Rps - RSs[k]);
			var pm = clamp01((Rp - r) / apx + 0.5);
			inR += (sr * vig - inR) * pm; inG += (sg * vig - inG) * pm; inB += (sb * vig - inB) * pm;

			/* catchlights */
			if (fadeC > 0){
				var ax = pu - 0.075, ay = pv + 0.040, dd1 = Math.sqrt(ax * ax + ay * ay);
				var win = clamp01(1 - (dd1 - 0.030) / (lpx + 0.004));
				var bx = pu + 0.045, by = pv - 0.050, dd2 = Math.sqrt(bx * bx + by * by);
				var win2 = clamp01(1 - (dd2 - 0.009) / (lpx + 0.003)) * 0.5;
				var wk = (win + win2) * fadeC * 1.4;
				inR += wk; inG += wk * 0.98; inB += wk * 0.95;
			}

			var oR = inR, oG = inG, oB = inB;

			/* skin, eyelids, brow */
			if (skinOn){
				var mid = 0.5 * (vu + vl), upper = vt < mid;
				var du = vu - vt; if (du < 0) du = 0;
				var dl = vt - vl; if (dl < 0) dl = 0;
				var dd = upper ? du : dl;
				var tx = bil(TS, 1024, u * 120 + 100, v * 120 + 100), tb = 0.90 + 0.20 * tx;
				var shs = 0.5 + 0.5 * ss(0, 0.30, dd);
				var e2 = (v + 0.20) / 0.09; shs *= 1 + 0.10 * Math.exp(-e2 * e2);
				var crp = 0.075 + 0.03 * (1 - ou);
				if (upper){ var e3 = (du - crp) / 0.020; shs *= 1 - 0.42 * Math.exp(-e3 * e3); }
				else { var e4 = (dl - 0.09) / 0.04; shs *= 1 + 0.08 * Math.exp(-e4 * e4); }
				var skR = 0.62 * tb * shs, skG = 0.365 * tb * shs, skB = 0.19 * tb * shs;
				if (upper){
					var lz = ss(crp, crp * 0.4, du) * 0.5;
					skR += (0.68 * shs - skR) * lz; skG += (0.38 * shs - skG) * lz; skB += (0.21 * shs - skB) * lz;
				}
				var sbb = clamp01(1 - Math.abs(s));
				var e5 = (vt + 0.42 + 0.10 * s * s) / (0.040 + 0.012 * sbb), eb = Math.exp(-e5 * e5);
				if (eb > 0.002){
					var ke = eb * (0.55 + 0.9 * bil(TW, 512, u * 90, v * 30)); if (ke > 0.92) ke = 0.92;
					skR += (0.10 - skR) * ke; skG += (0.06 - skG) * ke; skB += (0.04 - skB) * ke;
				}
				if (upper){
					var e6 = du / 0.010, kl = clamp01(Math.exp(-e6 * e6) * (1 - 0.3 * ou) * 0.9);
					skR += (0.05 - skR) * kl; skG += (0.03 - skG) * kl; skB += (0.022 - skB) * kl;
				} else {
					var wl = ss(0.014, 0, dl) * 0.7;
					skR += (0.74 - skR) * wl; skG += (0.34 - skG) * wl; skB += (0.20 - skB) * wl;
					var e7 = (dl - 0.016) / 0.006, gl = Math.exp(-e7 * e7);
					if (gl > 0.001){
						gl *= (0.35 + 0.65 * bil(TW, 512, u * 60, v * 60)) * 0.55 * ss(0.12, 0.5, ou);
						skR += gl; skG += gl * 0.85; skB += gl * 0.75;
					}
				}
				if (dd > 0 && bil(TW, 512, u * 150 + 7, v * 150 + 3) > 0.985){
					var spk = 0.35 * (0.4 + tx) * ss(0, 0.3, dd);
					skR += spk; skG += spk * 0.9; skB += spk * 0.8;
				}
				oR = skR + (inR - skR) * m_in; oG = skG + (inG - skG) * m_in; oB = skB + (inB - skB) * m_in;
				var cgx = (u + WO * 0.90) / 0.045, cgy = (vt - 0.025) / 0.032;
				var cg = Math.exp(-(cgx * cgx + cgy * cgy)) * ss(0.1, 0.5, ou) * 0.85;
				oR += (0.82 - oR) * cg; oG += (0.42 - oG) * cg; oB += (0.26 - oB) * cg;
			}

			img[k3] = oR; img[k3 + 1] = oG; img[k3 + 2] = oB; pmS[k] = pm;
		}
	}

	bloom();

	/* tone-map, vignette, average into character cells */
	var fade = ease(t / 1.2), inv = 1 / (SS * SS), c, rr;
	for (rr = 0; rr < ROWS; rr++){
		for (c = 0; c < COLS; c++){
			var aR = 0, aG = 0, aB = 0, aP = 0;
			for (var sy = 0; sy < SS; sy++){
				var row = (rr * SS + sy) * GW + c * SS;
				for (var sx = 0; sx < SS; sx++){
					var kk = row + sx, q3 = kk * 3;
					var vg = 1 - 0.30 * ss(0.4, 1.0, RSs[kk]);
					var R0 = img[q3], G0 = img[q3 + 1], B0 = img[q3 + 2];
					aR += (1 - Math.exp(-2 * (R0 > 0 ? R0 : 0))) * vg;
					aG += (1 - Math.exp(-2 * (G0 > 0 ? G0 : 0))) * vg;
					aB += (1 - Math.exp(-2 * (B0 > 0 ? B0 : 0))) * vg;
					aP += pmS[kk];
				}
			}
			var ci = rr * COLS + c, fk = fade * inv;
			aR *= fk; aG *= fk; aB *= fk; aP *= inv;
			pmc[ci] = aP;
			var lum = 0.30 * aR + 0.60 * aG + 0.10 * aB;
			var L = Math.pow(clamp01(lum), 0.72);
			li[ci] = L;
			var ri = (L + (HSC[ci] - 0.5) * 0.07) * NR;
			ri = ri < 0 ? 0 : ri > NR ? NR : ri | 0;
			if (aP < 0.5 && ri < 3) ri = 3;
			idx[ci] = ri;
			fgR[ci] = clamp01(aR * 1.15); fgG[ci] = clamp01(aG * 1.15); fgB[ci] = clamp01(aB * 1.15);
			vigc[ci] = 0.25 + 0.75 * ss(0, 0.30 * Rps, Rps - RSC[ci]);
		}
	}

	stampStars(t, gs, starAmt, offx + parX * 0.05, offy + parY * 0.035);
	for (var si = 0; si < streaks.length; si++) stampStreak(streaks[si]);
	if (!full) stampLashes(z, ou);
}

/* ---------- blit to canvases ---------- */
function blit(){
	var d = colorImg.data;
	for (var k = 0, p = 0; k < N; k++, p += 4){
		d[p] = fgR[k] * 255; d[p + 1] = fgG[k] * 255; d[p + 2] = fgB[k] * 255; d[p + 3] = 255;
	}
	tctx.putImageData(colorImg, 0, 0);
	gctx.fillStyle = "#000";
	for (k = 0; k < N; k++){
		var g = idx[k];
		if (g === prev[k]) continue;
		prev[k] = g;
		var x = (k % COLS) * CWP, y = ((k / COLS) | 0) * CHP;
		gctx.fillRect(x, y, CWP, CHP);
		if (g) gctx.drawImage(atlas, g * CWP, 0, CWP, CHP, x, y, CWP, CHP);
	}

	octx.globalCompositeOperation = "copy";
	octx.drawImage(gcv, OX, OY);
	octx.globalCompositeOperation = "multiply";
	octx.imageSmoothingEnabled = false;
	octx.drawImage(tcv, OX, OY, gcv.width, gcv.height);
}

/* ---------- controls ---------- */
var T = 0, diveRate = 0;

measureFont();
buildTextures();
resetWorld();

return {
	canvas: out,
	get time(){ return T; },
	get inSpace(){ return FULL || zt > T_SPACE; },
	/* advance by dt seconds and draw */
	step: function(dt){
		dt = Math.min(Math.max(dt, 0), 0.1);
		T += dt;
		zt += dt * diveRate;
		if (zt > T_SPACE && diveRate > 1) diveRate = 1;
		warp *= Math.pow(0.04, dt);
		var k = 1 - Math.pow(0.02, dt);
		LX += (lookX - LX) * k; LY += (lookY - LY) * k;
		parX += (tparX - parX) * k; parY += (tparY - parY) * k;
		frame(T, dt);
		blit();
	},
	layout: layout,
	/* pointer position, -1..1 on both axes */
	look: function(x, y){ lookX = tparX = x; lookY = tparY = y; },
	warp: function(v){ warp = Math.min(0.12, warp + v); },
	/* go through the pupil in `seconds` (8.5 is the original pace) */
	dive: function(seconds){ diveRate = T_ZD / (seconds || T_ZD); },
	/* jump straight to: "asleep" | "open" | "space" */
	seek: function(where){
		diveRate = where === "space" ? 1 : 0;
		zt = where === "space" ? T_SPACE + 3 : T_Z0;
		T = where === "asleep" ? 0 : Math.max(T, 6);
		blinkAt = T + 3.3;
		NFX = NFY = NVX = NVY = 0;
		resetWorld();
	}
};
}
