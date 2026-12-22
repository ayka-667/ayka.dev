/* The wallpaper, painted on a canvas: nothing to download, and one landscape runs across the three monitors.
   paint(ctx, w, h, slot)   slot: -1 left monitor, 0 middle, 1 right */
function rand(seed) {
  let a = seed | 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const SKY = ["#070b10", "#0c151b", "#15262c", "#2a3d3f", "#566056", "#8d8061"];

export function paint(g, w, h, slot = 0) {
  const sky = g.createLinearGradient(0, 0, 0, h * .64);
  SKY.forEach((c, i) => sky.addColorStop(Math.pow(i / (SKY.length - 1), .86), c));
  g.fillStyle = sky; g.fillRect(0, 0, w, h);

  const r = rand(77 + slot * 13);
  for (let i = 0; i < 300; i++) {
    const y = Math.pow(r(), 1.4) * h * .5, s = (.35 + Math.pow(r(), 3) * 1.25) * h / 760;
    g.fillStyle = `rgba(255,246,226,${(.85 * r() * (1 - y / (h * .54))).toFixed(3)})`;
    g.beginPath(); g.arc(r() * w, y, s, 0, 7); g.fill();
  }
  // the moon belongs to the middle monitor; its light spills over the neighbours
  const tall = h > w * 1.25;      // phones: it rises in the free spot after the last icon
  const mx = (tall ? .8 : .735 - slot) * w, my = (tall ? .455 : .21) * h, mr = (tall ? .034 : .046) * h;
  const halo = (rad, stops) => { const q = g.createRadialGradient(mx, my, 0, mx, my, rad); stops.forEach(([k, a]) => q.addColorStop(k, `rgba(240,218,172,${a})`)); g.fillStyle = q; g.fillRect(0, 0, w, h); };
  g.globalCompositeOperation = "screen"; halo(w * .62, [[0, .34], [.14, .14], [.45, .04], [1, 0]]); halo(h * .17, [[0, .5], [.3, .3], [1, 0]]); g.globalCompositeOperation = "source-over";
  const disc = g.createRadialGradient(mx - mr * .3, my - mr * .35, mr * .1, mx, my, mr); disc.addColorStop(0, "#fffaf0"); disc.addColorStop(1, "#efdcb4");
  g.fillStyle = disc; g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill();

  // ridges, from the haze to the foreground: sharp crests, long slopes, mist in the hollows
  const N = 6, step = Math.max(1.5, w / 640);
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1), base = .55 + .39 * Math.pow(k, 1.12), amp = .024 + .082 * k, f = 3.1 - 1.7 * k;
    const ridge = x => { const u = (x / w + slot) * f + i * 1.93, a = Math.sin(u * 1.7), b = Math.sin(u * 3.9 + 1.3 * i); return h * (base - amp * (1 - Math.pow(Math.abs(a), .72)) * 1.5 - amp * .22 * b + amp * .5); };
    const c = [112, 114, 96].map((v, j) => v + ([7, 10, 13][j] - v) * Math.pow(k, .5));
    let top = h;
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w + step; x += step) { const y = ridge(x); if (y < top) top = y; g.lineTo(x, y); }
    g.lineTo(w, h); g.closePath();
    const body = g.createLinearGradient(0, top, 0, Math.min(h, top + h * (.16 + .2 * k)));
    body.addColorStop(0, `rgb(${c.map(v => v * (1.16 - .1 * k) | 0)})`); body.addColorStop(1, `rgb(${c.map((v, j) => v * .7 + [6, 9, 10][j] * (1 - k) | 0)})`);
    g.fillStyle = body; g.fill();
    // moonlight on the slopes that face it
    g.lineWidth = Math.max(1, h / 700);
    for (let x = 0; x < w; x += step) {
      const y0 = ridge(x), y1 = ridge(x + step), slope = (y1 - y0) / step * (x < mx ? -1 : 1), a = Math.max(0, slope * 2 + .1) * Math.exp(-Math.abs(x - mx) / (w * .42)) * (.62 - .3 * k);
      if (a < .015) continue;
      g.strokeStyle = `rgba(244,222,176,${Math.min(.7, a).toFixed(3)})`; g.beginPath(); g.moveTo(x, y0); g.lineTo(x + step, y1); g.stroke();
    }
  }
}
