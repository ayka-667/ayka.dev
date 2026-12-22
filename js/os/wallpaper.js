/* Wallpapers, painted on a canvas: nothing to download, and one landscape can run across the three monitors.
   paint(ctx, w, h, name, slot)   slot: -1 left monitor, 0 middle, 1 right */
export const WALLPAPERS = { dunes: "Dunes", night: "Night drive", moss: "Moss" };

const LOOK = {
  dunes: {
    sky: ["#2a1410", "#6b2f1a", "#c8682c", "#f3a950", "#ffd694"], sun: "#fff0cc", glow: "255,196,110", sunY: .50, sunR: .115,
    far: [214, 128, 66], near: [26, 14, 10], rim: "255,206,130", stars: 0
  },
  night: {
    sky: ["#090c10", "#111a20", "#1f2f33", "#47504a", "#9c7f52"], sun: "#f6e7c6", glow: "240,214,160", sunY: .24, sunR: .05,
    far: [74, 78, 68], near: [8, 9, 10], rim: "226,196,140", stars: 240
  },
  moss: {
    sky: ["#1c2417", "#3a4a28", "#75803e", "#c2b562", "#eedd9a"], sun: "#fff6d2", glow: "238,224,150", sunY: .40, sunR: .08,
    far: [146, 150, 82], near: [13, 20, 11], rim: "232,226,150", stars: 0
  }
};

function rand(seed) {
  let a = seed | 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export function paint(g, w, h, name, slot = 0) {
  const L = LOOK[name] || LOOK.dunes, X = x => x / w + slot;      // position in the panorama, 1 = one monitor
  const sky = g.createLinearGradient(0, 0, 0, h * .66);
  L.sky.forEach((c, i) => sky.addColorStop(i / (L.sky.length - 1), c));
  g.fillStyle = sky; g.fillRect(0, 0, w, h);

  if (L.stars) {
    const r = rand(77 + slot * 13);
    for (let i = 0; i < L.stars; i++) {
      const y = Math.pow(r(), 1.5) * h * .5, s = (.4 + r() * 1.1) * h / 700;
      g.fillStyle = `rgba(255,240,214,${(.75 * r() * (1 - y / (h * .55))).toFixed(3)})`;
      g.beginPath(); g.arc(r() * w, y, s, 0, 7); g.fill();
    }
  }
  // the sun belongs to the middle monitor; its light spills over the neighbours
  const sx = (.66 - slot) * w, sy = L.sunY * h, sr = L.sunR * h;
  const glow = g.createRadialGradient(sx, sy, sr * .6, sx, sy, w * .75);
  glow.addColorStop(0, `rgba(${L.glow},.6)`); glow.addColorStop(.16, `rgba(${L.glow},.24)`); glow.addColorStop(.5, `rgba(${L.glow},.06)`); glow.addColorStop(1, `rgba(${L.glow},0)`);
  g.globalCompositeOperation = "screen"; g.fillStyle = glow; g.fillRect(0, 0, w, h); g.globalCompositeOperation = "source-over";
  g.fillStyle = L.sun; g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.fill();

  // ridges, from the haze to the foreground
  const N = 6;
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1), base = .52 + .40 * Math.pow(k, 1.15), amp = .028 + .085 * k, f = 3.1 - 1.7 * k;
    const ridge = x => {
      const u = X(x) * f + i * 1.93;
      // sharp crests, long slopes: a dune rather than a wave
      const a = Math.sin(u * 1.7), b = Math.sin(u * 3.9 + 1.3 * i);
      return h * (base - amp * (1 - Math.pow(Math.abs(a), .72)) * 1.5 - amp * .22 * b + amp * .5);
    };
    const c = L.far.map((v, j) => v + (L.near[j] - v) * Math.pow(k, .62));
    const step = Math.max(2, w / 420);
    g.beginPath(); g.moveTo(0, h);
    let top = h;
    for (let x = 0; x <= w + step; x += step) { const y = ridge(x); if (y < top) top = y; g.lineTo(x, y); }
    g.lineTo(w, h); g.closePath();
    const body = g.createLinearGradient(0, top, 0, Math.min(h, top + h * (.2 + .2 * k)));
    const lift = 1 + .38 * (1 - k);
    body.addColorStop(0, `rgb(${c.map(v => Math.min(255, v * lift + 16 * (1 - k)) | 0)})`);
    body.addColorStop(1, `rgb(${c.map(v => v * .62 | 0)})`);
    g.fillStyle = body; g.fill();
    // light catches the crests that face the sun
    g.lineWidth = Math.max(1, h / 620);
    for (let x = 0; x < w; x += step) {
      const y0 = ridge(x), y1 = ridge(x + step), slope = (y1 - y0) / step * (x < sx ? -1 : 1);
      const near = Math.exp(-Math.abs(x - sx) / (w * .5)), a = Math.max(0, slope * 2.4 + .12) * near * (.75 - .35 * k);
      if (a < .02) continue;
      g.strokeStyle = `rgba(${L.rim},${Math.min(.8, a).toFixed(3)})`;
      g.beginPath(); g.moveTo(x, y0); g.lineTo(x + step, y1); g.stroke();
    }
  }
  // fine grain: keeps the gradients from banding
  const r = rand(5), n = document.createElement("canvas"); n.width = n.height = 128;
  const q = n.getContext("2d"), d = q.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255 | 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 10; }
  q.putImageData(d, 0, 0);
  g.fillStyle = g.createPattern(n, "repeat"); g.fillRect(0, 0, w, h);
}
