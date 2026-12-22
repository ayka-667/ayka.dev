/* Key art for the six games, painted in the browser. art(ctx, w, h, id) */
const TAU = Math.PI * 2;
function bg(g, w, h, a, b, c) { const q = g.createLinearGradient(0, 0, w * .35, h); q.addColorStop(0, a); q.addColorStop(.6, b); q.addColorStop(1, c); g.fillStyle = q; g.fillRect(0, 0, w, h); }
function glow(g, x, y, r, rgb, a) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const seeded = s => () => (s = s * 16807 % 2147483647) / 2147483647;

const PAINT = {
  bughunt(g, w, h, u, r) {
    bg(g, w, h, "#0d1c22", "#17343a", "#0a1418"); glow(g, w * .72, h * .3, u * .9, "120,220,190", .28);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${r() * .5})`; g.beginPath(); g.arc(r() * w, r() * h, r() * u * .005 + .4, 0, TAU); g.fill(); }
    const bug = (x, y, s, c) => { g.save(); g.translate(x, y); g.strokeStyle = c; g.lineWidth = s * .09; g.lineCap = "round"; for (const k of [-1, 1]) for (let i = -1; i < 2; i++) { g.beginPath(); g.moveTo(k * s * .3, i * s * .26); g.lineTo(k * s * .68, i * s * .4 - s * .1); g.stroke(); } g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, s * .36, s * .5, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(0, -s * .5, s * .22, 0, TAU); g.fill(); g.strokeStyle = "rgba(8,18,20,.55)"; g.beginPath(); g.moveTo(0, -s * .3); g.lineTo(0, s * .46); g.stroke(); g.restore(); };
    [[.56, .24, .15], [.74, .34, .2], [.9, .2, .13], [.64, .52, .11], [.88, .54, .15]].forEach(([x, y, s], i) => bug(w * x, h * y, u * s, i % 2 ? "#e98a6b" : "#7fd8b4"));
    const sx = w * .74, sy = h * .88; glow(g, sx, sy, u * .3, "240,205,146", .5); g.fillStyle = "#f7e6c4"; g.beginPath(); g.moveTo(sx, sy - u * .13); g.lineTo(sx + u * .1, sy + u * .07); g.lineTo(sx, sy + u * .03); g.lineTo(sx - u * .1, sy + u * .07); g.closePath(); g.fill();
    g.fillStyle = "#f0cd92"; for (let i = 0; i < 3; i++) g.fillRect(sx - u * .006, sy - u * (.2 + i * .1), u * .012, u * .05);
  },
  serpent(g, w, h, u) {
    bg(g, w, h, "#12221b", "#1f4031", "#0c1712"); const c = u * .085;
    g.strokeStyle = "rgba(255,255,255,.05)"; g.lineWidth = 1; for (let x = 0; x < w; x += c) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += c) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    const X = i => Math.floor(w * .42 / c) * c + i * c + c / 2, Y = i => i * c + c / 2 + c * Math.floor(h * .1 / c), path = [[0, 6], [3, 6], [3, 2], [7, 2], [7, 7], [10, 7], [10, 4]];
    glow(g, X(10), Y(4), u * .5, "159,214,132", .28); g.lineJoin = "round"; g.lineCap = "round"; g.lineWidth = c * .74; g.strokeStyle = "#8fcf7c"; g.beginPath(); path.forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.stroke();
    g.lineWidth = c * .2; g.strokeStyle = "rgba(255,255,255,.22)"; g.stroke(); g.fillStyle = "#c9f0b2"; g.beginPath(); g.arc(X(10), Y(4), c * .52, 0, TAU); g.fill(); g.fillStyle = "#12221b"; for (const k of [-1, 1]) { g.beginPath(); g.arc(X(10) + k * c * .2, Y(4) - c * .14, c * .1, 0, TAU); g.fill(); }
    glow(g, X(10), Y(1), c * 2, "240,180,90", .6); g.fillStyle = "#f0b45a"; g.beginPath(); g.arc(X(10), Y(1), c * .34, 0, TAU); g.fill();
  },
  breaker(g, w, h, u) {
    bg(g, w, h, "#2a1712", "#5e2d1f", "#180d0a"); const bw = u * .2, bh = u * .08, x0 = w * .4, C = ["#f2a65e", "#e27d52", "#c95a45", "#f0cd92"];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 9; x++) { if ((x === 4 && y > 1) || (x === 5 && y > 2) || (x === 3 && y === 4)) continue; g.fillStyle = C[(x * 2 + y) % 4]; g.globalAlpha = .95 - y * .07; rr(g, x0 + x * (bw + u * .014) - (y % 2) * bw * .5, h * .1 + y * (bh + u * .014), bw, bh, u * .014); g.fill(); } g.globalAlpha = 1;
    const bx = x0 + bw * 4.2, by = h * .62; for (let i = 6; i; i--) { g.fillStyle = `rgba(255,240,214,${.34 - i * .05})`; g.beginPath(); g.arc(bx + i * u * .035, by + i * u * .05, u * .036 - i * u * .003, 0, TAU); g.fill(); } glow(g, bx, by, u * .25, "255,230,180", .6); g.fillStyle = "#fff6e2"; g.beginPath(); g.arc(bx, by, u * .038, 0, TAU); g.fill();
    g.fillStyle = "#f7e6c4"; rr(g, bx - u * .1, h * .9, u * .36, u * .04, u * .02); g.fill();
  },
  typerush(g, w, h, u, r) {
    bg(g, w, h, "#101a26", "#22405a", "#0b121a"); glow(g, w * .75, h * 1.05, u, "130,190,235", .35);
    [["R", .5, .2, -.2, .2], ["U", .68, .36, .12, .26], ["S", .86, .22, -.1, .2], ["H", .56, .66, .16, .22], [">", .8, .7, -.14, .3], ["_", .95, .56, .2, .18]].forEach(([t, x, y, a, s]) => { const k = u * s; g.save(); g.translate(w * x, h * y); g.rotate(a); g.fillStyle = "rgba(5,10,16,.5)"; rr(g, -k / 2, -k / 2 + k * .1, k, k, k * .2); g.fill(); g.fillStyle = "#cfdfec"; rr(g, -k / 2, -k / 2, k, k, k * .2); g.fill(); g.fillStyle = "#f7fbff"; rr(g, -k * .4, -k * .44, k * .8, k * .78, k * .15); g.fill(); g.fillStyle = "#1c344a"; g.font = `600 ${k * .46}px Geist,sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 0, -k * .03); g.restore(); });
  },
  runner(g, w, h, u, r) {
    bg(g, w, h, "#2c2417", "#7a5a30", "#1a140c"); glow(g, w * .78, h * .42, u * .75, "250,215,150", .55); g.fillStyle = "#fbe6bd"; g.beginPath(); g.arc(w * .78, h * .42, u * .13, 0, TAU); g.fill();
    for (let l = 0; l < 3; l++) { g.fillStyle = ["#6b4f2b", "#443119", "#1e160c"][l]; let x = -10; while (x < w) { const bw = u * (.08 + r() * .14), bh = u * (.12 + r() * .3) * (1 - l * .18); g.fillRect(x, h * (.78 + l * .06) - bh, bw, h); x += bw + (l === 2 ? u * .02 : 0); } }
    g.fillStyle = "#0f0b06"; g.fillRect(0, h * .88, w, h); g.strokeStyle = "#fff3d6"; g.lineWidth = u * .034; g.lineCap = "round"; g.lineJoin = "round"; const x = w * .62, y = h * .56, k = u * .13, P = a => { g.beginPath(); a.forEach(([i, j], n) => n ? g.lineTo(x + i * k, y + j * k) : g.moveTo(x + i * k, y + j * k)); g.stroke(); };
    P([[0, -.5], [-.2, .5], [.5, .8], [.4, 1.5]]); P([[-.2, .5], [-.8, .9], [-1.4, .7]]); P([[-.7, 0], [-.05, -.25], [.6, .15], [1.1, -.2]]); g.fillStyle = "#fff3d6"; g.beginPath(); g.arc(x + k * .15, y - k, k * .3, 0, TAU); g.fill();
  },
  idle(g, w, h, u) {
    bg(g, w, h, "#17191b", "#3b4145", "#0e1011"); const x = w * .74, y = h * .5; glow(g, x, y, u * .8, "240,205,146", .3);
    for (let i = 0; i < 6; i++) { g.strokeStyle = `rgba(240,205,146,${.95 - i * .15})`; g.lineWidth = u * .028; g.lineCap = "round"; g.beginPath(); g.arc(x, y, u * (.13 + i * .065), -Math.PI / 2, -Math.PI / 2 + TAU * [.92, .74, .83, .55, .66, .4][i]); g.stroke(); }
    g.fillStyle = "#f7e6c4"; g.beginPath(); g.moveTo(x - u * .035, y - u * .055); g.lineTo(x + u * .06, y); g.lineTo(x - u * .035, y + u * .055); g.closePath(); g.fill();
  }
};
export function art(g, w, h, id) { const r = seeded(id.length * 7919 + id.charCodeAt(0)); PAINT[id](g, w, h, Math.min(h, w * .8), r); }
