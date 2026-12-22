/* Objects of the desk: adapted from Immersif (github.com/ayka-667/Immersif), same models and materials.
   What changed for the web: smaller textures, shared materials, and everything that does not move is
   merged by bake() so the whole room costs a few dozen draw calls instead of several hundred. Units: meters. */
import * as T from "../vendor/three.js";

export const FONT = '"JetBrains Mono","Cascadia Mono",Consolas,Menlo,monospace';
export const FLOOR = -0.75, WALL_Z = -0.62;
export const V = (x, y, z) => new T.Vector3(x, y, z);

/* merge geometries that share position / normal / uv */
export function mergeGeos(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni);
  let v = 0, k = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, v * 3);
    nor.set(g.attributes.normal.array, v * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, v * 2);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[k++] = g.index.array[i] + v;
    else for (let i = 0; i < n; i++) idx[k++] = i + v;
    v += n;
  }
  const o = new T.BufferGeometry();
  o.setAttribute("position", new T.BufferAttribute(pos, 3));
  o.setAttribute("normal", new T.BufferAttribute(nor, 3));
  o.setAttribute("uv", new T.BufferAttribute(uv, 2));
  o.setIndex(new T.BufferAttribute(idx, 1));
  return o;
}

/* replace every still mesh under `root` by one mesh per material */
export function bake(root) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), buckets = new Map(), gone = [];
  (function walk(o) {
    if (o.userData.live) return;
    if (o.isMesh && !o.isInstancedMesh) {
      const k = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder].join();
      if (!buckets.has(k)) buckets.set(k, { o, list: [] });
      buckets.get(k).list.push(o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)));
      gone.push(o);
    }
    o.children.forEach(walk);
  })(root);
  gone.forEach(o => { const p = o.parent; o.children.slice().forEach(c => p.attach(c)); p.remove(o); });
  buckets.forEach(({ o, list }) => {
    const m = new T.Mesh(mergeGeos(list), o.material);
    m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder;
    root.add(m);
  });
  return root;
}

export function createProps(renderer) {

// ---- Seeded random generator (same decor on every visit)
let seed = 1337;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const rr = (a, b) => a + (b - a) * rnd();

/* everything that moves or changes colour */
const anim = { strips: [], keyGlow: [], fans: [], glows: [], rgbLights: [] };

// ---- Generated textures
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
function noise(g, w, h, n, a, light = false) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = light ? `rgba(255,255,255,${rnd() * a})` : `rgba(0,0,0,${rnd() * a})`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}
// wood (grain)
function woodDraw(g, w, h, base, dark, light) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 180; i++) {
    const y = rnd() * h, amp = 2 + rnd() * 6, f = 80 + rnd() * 200;
    g.strokeStyle = rnd() < .6 ? dark : light;
    g.globalAlpha = .08 + rnd() * .18; g.lineWidth = .6 + rnd() * 2.2;
    g.beginPath();
    for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x / f + i) * amp + Math.sin(x / 23 + i * 3) * .8);
    g.stroke();
  }
  g.globalAlpha = 1; noise(g, w, h, 3000, .08);
}
const walnutTex = canvasTex(512, 256, (g, w, h) => woodDraw(g, w, h, '#3b2417', '#1c0f08', '#6b4529'));
walnutTex.wrapS = walnutTex.wrapT = T.RepeatWrapping;
const deskTex = canvasTex(1024, 512, (g, w, h) => woodDraw(g, w, h, '#2a1b12', '#130a05', '#4d3220'));
deskTex.wrapS = deskTex.wrapT = T.RepeatWrapping;
const parquetTex = canvasTex(512, 512, (g, w, h) => {
  const pw = 64, ph = 512 / 3;
  for (let x = 0; x < w; x += pw) {
    const off = (x / pw % 2) * ph / 2;
    for (let y = -ph; y < h + ph; y += ph) {
      const l = 22 + rnd() * 10;
      g.fillStyle = `hsl(25,35%,${l}%)`; g.fillRect(x, y + off, pw, ph);
      for (let i = 0; i < 14; i++) {
        g.strokeStyle = `rgba(30,15,5,${.1 + rnd() * .2})`; g.lineWidth = 1 + rnd() * 2;
        const xx = x + rnd() * pw; g.beginPath(); g.moveTo(xx, y + off); g.lineTo(xx + rnd() * 6 - 3, y + off + ph); g.stroke();
      }
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2; g.strokeRect(x, y + off, pw, ph);
    }
  }
  noise(g, w, h, 3000, .1);
});
parquetTex.wrapS = parquetTex.wrapT = T.RepeatWrapping;
const plasterTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#2b2a2d'; g.fillRect(0, 0, w, h);
  noise(g, w, h, 6000, .12); noise(g, w, h, 2400, .05, true);
});
plasterTex.wrapS = plasterTex.wrapT = T.RepeatWrapping;
const mossTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#16240f'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 3000; i++) {
    g.fillStyle = `hsla(${85 + rnd() * 40},${40 + rnd() * 30}%,${8 + rnd() * 18}%,.8)`;
    g.beginPath(); g.arc(rnd() * w, rnd() * h, .5 + rnd() * 2.5, 0, 7); g.fill();
  }
});
mossTex.wrapS = mossTex.wrapT = T.RepeatWrapping;
const glowTex = canvasTex(256, 256, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, h);
});
const meshTex = canvasTex(256, 256, (g, w, h) => {   // perforated mesh (PC front panel)
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#000';
  for (let y = 0; y < h; y += 8) for (let x = (y / 8 % 2) * 4; x < w; x += 8) { g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
}, false);
meshTex.wrapS = meshTex.wrapT = T.RepeatWrapping;
const pcbTex = canvasTex(512, 512, (g, w, h) => {    // motherboard
  g.fillStyle = '#121316'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(90,95,110,.35)'; g.lineWidth = 1;
  for (let i = 0; i < 140; i++) { const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() < .5 ? 60 : 0), y + (rnd() < .5 ? 0 : 60)); g.stroke(); }
  g.fillStyle = '#26282e';
  for (let i = 0; i < 40; i++) g.fillRect(rnd() * w, rnd() * h, 6 + rnd() * 18, 4 + rnd() * 10);
  g.fillStyle = '#3a3d45'; g.fillRect(w * .1, h * .62, w * .8, 22); g.fillRect(w * .1, h * .8, w * .8, 14);   // PCIe slots
  g.fillStyle = 'rgba(255,255,255,.35)'; g.font = `700 24px ${FONT}`; g.fillText('A520M', w * .62, h * .5);
});

const matCache = new Map();
const std = (o) => {      // identical requests share one material, so bake() can merge their meshes
  const k = JSON.stringify(o, (key, v) => v && v.isTexture ? v.uuid : v);
  if (!matCache.has(k)) matCache.set(k, new T.MeshStandardMaterial(Object.assign({ envMapIntensity: .18 }, o)));
  return matCache.get(k);
};
const glowMat = () => new T.MeshBasicMaterial({ toneMapped: false });
const live = (o) => { o.userData.live = true; return o; };   // animated: bake() leaves it alone
const M = {
  black: std({ color: 0x0e0e11, roughness: .45, metalness: .3 }),
  plastic: std({ color: 0x121214, roughness: .62, metalness: 0 }),
  softTouch: std({ color: 0x0f0f11, roughness: .78, metalness: 0 }),
  alu: std({ color: 0x2b2d32, roughness: .35, metalness: .9, envMapIntensity: .3 }),
  gunmetal: std({ color: 0x1d1f23, roughness: .4, metalness: .85, envMapIntensity: .25 }),
  metal: std({ color: 0x2c2e33, roughness: .3, metalness: .95, envMapIntensity: .3 }),
  steelFrame: std({ color: 0x141416, roughness: .5, metalness: .7 }),
  desk: std({ map: deskTex, roughness: .55, metalness: 0, envMapIntensity: .3 }),
  walnut: std({ map: walnutTex, roughness: .5, metalness: 0, envMapIntensity: .3 }),
  glass: new T.MeshPhysicalMaterial({ color: 0x8a92a6, roughness: .04, metalness: 0, transparent: true, opacity: .16, envMapIntensity: 1.2, clearcoat: 1, depthWrite: false }),
  pcb: std({ map: pcbTex, roughness: .6, metalness: .2 }),
  rubber: std({ color: 0x0a0a0b, roughness: .85, metalness: 0 }),
  brass: std({ color: 0xb8893d, roughness: .3, metalness: 1, envMapIntensity: .8 }),
  lacquer: new T.MeshPhysicalMaterial({ color: 0x050506, roughness: .35, metalness: 0, clearcoat: .6, clearcoatRoughness: .25, envMapIntensity: .15 }),
  blade: std({ color: 0xc9ccd2, roughness: .12, metalness: 1, envMapIntensity: 1 }),
};
const led = c => new T.MeshBasicMaterial({ color: c, toneMapped: false });
const RB = (w, h, d, r = 0.004, s = 3) => new T.RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
const V = (x, y, z) => new T.Vector3(x, y, z);
function mesh(geo, mat, x = 0, y = 0, z = 0, parent, shadow = true) {
  const m = new T.Mesh(geo, mat); m.position.set(x, y, z);
  if (shadow) { m.castShadow = true; m.receiveShadow = true; }
  if (parent) parent.add(m);
  return m;
}

// LED strip: instanced segments, animated color
function ledStrip(points, seg, size, phase, parent) {
  const geo = new T.BoxGeometry(size, size * .5, size);
  let total = 0;
  for (let i = 1; i < points.length; i++) total += points[i].distanceTo(points[i - 1]);
  const n = Math.max(2, Math.round(total / seg));
  const im = new T.InstancedMesh(geo, glowMat(), n);
  const tmp = new T.Object3D(), pts = [];
  let acc = 0, idx = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], d = a.distanceTo(b);
    while (idx < n && acc + d >= (idx / (n - 1)) * total - 1e-6) {
      const t = ((idx / (n - 1)) * total - acc) / d;
      tmp.position.lerpVectors(a, b, Math.min(1, Math.max(0, t)));
      tmp.updateMatrix(); im.setMatrixAt(idx, tmp.matrix); pts.push(idx / n); idx++;
    }
    acc += d;
  }
  im.count = idx;
  im.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  anim.strips.push({ im, pts, phase });
  parent.add(im);
  return im;
}

// ===================================================================
//  Mechanical TKL keyboard (US layout)
// ===================================================================
function buildKeyboard() {
  const U = 0.01905, CAP = 0.0178, GAPY = U;
  const kb = new T.Group();
  // [label, width in u]; null = empty gap
  const rows = [
    [['Esc', 1], [null, 1], ['F1', 1], ['F2', 1], ['F3', 1], ['F4', 1], [null, .5], ['F5', 1], ['F6', 1], ['F7', 1], ['F8', 1], [null, .5], ['F9', 1], ['F10', 1], ['F11', 1], ['F12', 1], [null, .25], ['PrtSc', 1], ['ScrLk', 1], ['Pause', 1]],
    [['~\n`', 1], ['!\n1', 1], ['@\n2', 1], ['#\n3', 1], ['$\n4', 1], ['%\n5', 1], ['^\n6', 1], ['&\n7', 1], ['*\n8', 1], ['(\n9', 1], [')\n0', 1], ['_\n-', 1], ['+\n=', 1], ['⟵', 2], [null, .25], ['Ins', 1], ['Home', 1], ['PgUp', 1]],
    [['↹', 1.5], ['Q', 1], ['W', 1], ['E', 1], ['R', 1], ['T', 1], ['Y', 1], ['U', 1], ['I', 1], ['O', 1], ['P', 1], ['{\n[', 1], ['}\n]', 1], ['|\n\\', 1.5], [null, .25], ['Del', 1], ['End', 1], ['PgDn', 1]],
    [['⇪', 1.75], ['A', 1], ['S', 1], ['D', 1], ['F', 1], ['G', 1], ['H', 1], ['J', 1], ['K', 1], ['L', 1], [':\n;', 1], ['"\n\'', 1], ['↵', 2.25]],
    [['⇧', 2.25], ['Z', 1], ['X', 1], ['C', 1], ['V', 1], ['B', 1], ['N', 1], ['M', 1], ['<\n,', 1], ['>\n.', 1], ['?\n/', 1], ['⇧', 2.75], [null, 1.25], ['↑', 1]],
    [['Ctrl', 1.25], ['⊞', 1.25], ['Alt', 1.25], ['', 6.25], ['Alt', 1.25], ['Fn', 1.25], ['☰', 1.25], ['Ctrl', 1.25], [null, .25], ['←', 1], ['↓', 1], ['→', 1]],
  ];
  const totalU = 18.25, W = totalU * U + 0.016, D = 6.5 * U + 0.018;
  const caseM = mesh(RB(W, 0.022, D, 0.004), M.gunmetal, 0, 0.011, 0, kb);
  // slight tilt
  const plate = mesh(new T.BoxGeometry(W - 0.012, 0.002, D - 0.012), M.black, 0, 0.0225, 0, kb, false);

  // keycap geometry (rounded truncated pyramid) per width
  const geoCache = {};
  function capGeo(wu) {
    if (geoCache[wu]) return geoCache[wu];
    const w = wu * U - (U - CAP), g = RB(w, 0.0095, CAP, 0.0018, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > 0) {      // narrower top + slight spherical dish
        p.setX(i, p.getX(i) * ((w - 0.004) / w)); p.setZ(i, p.getZ(i) * ((CAP - 0.004) / CAP));
        p.setY(i, y - 0.0006 * (1 - (p.getX(i) / (w / 2)) ** 2));
      }
    }
    g.computeVertexNormals();
    return geoCache[wu] = g;
  }
  const keys = [];
  let z = -D / 2 + 0.009 + U / 2;
  rows.forEach((row, ri) => {
    let x = -W / 2 + 0.008;
    for (const [lab, wu] of row) {
      if (lab !== null) keys.push({ lab, wu, cx: x + wu * U / 2, cz: z + (ri === 0 ? 0 : .25 * U), ri });
      x += wu * U;
    }
    z += GAPY;
  });
  // two cap finishes
  const capMat = std({ color: 0x0c0d0f, roughness: .8, metalness: 0, envMapIntensity: .12 });
  const accentMat = std({ color: 0x24262b, roughness: .78, metalness: 0, envMapIntensity: .12 });
  const ACCENTS = ['Esc', '↵', '⟵', '⇪', '⇧', '↹', 'Ctrl', '⊞', 'Alt', 'Fn', '☰'];
  const tmp = new T.Object3D();
  keys.forEach(k => {
    const acc = ACCENTS.includes(k.lab);
    const m = mesh(capGeo(k.wu), acc ? accentMat : capMat, k.cx, 0.0285 - k.ri * 0.0006, k.cz, kb);
    m.rotation.x = -(2.5 - k.ri) * 0.035;
  });
  // RGB glow under each key
  const glowGeo = new T.PlaneGeometry(1, 1); glowGeo.rotateX(-Math.PI / 2);
  const glow = new T.InstancedMesh(glowGeo, new T.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: .9 }), keys.length);
  keys.forEach((k, i) => { tmp.rotation.set(0, 0, 0); tmp.position.set(k.cx, 0.0237, k.cz); tmp.scale.set(k.wu * U - 0.001, 1, U - 0.001); tmp.updateMatrix(); glow.setMatrixAt(i, tmp.matrix); });
  tmp.scale.set(1, 1, 1);
  glow.instanceColor = new T.InstancedBufferAttribute(new Float32Array(keys.length * 3), 3);
  kb.add(glow);
  anim.keyGlow.push({ im: glow, pos: keys.map(k => (k.cx + W / 2) / W + k.ri * .03) });

  // legends (one backlit texture for all keys)
  const LW = 1024, LH = Math.round(1024 * D / W);
  const legendTex = canvasTex(LW, LH, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    keys.forEach(k => {
      const px = (k.cx + W / 2) / W * w, pz = (k.cz + D / 2) / D * h, s = U / W * w;
      const lines = k.lab.split('\n');
      const big = lines.length === 1 && k.lab.length <= 2;
      g.font = `600 ${Math.round(s * (big ? .36 : lines.length > 1 ? .24 : .2))}px ${FONT}`;
      if (lines.length > 1) { g.fillText(lines[0], px - s * .18, pz - s * .14); g.fillText(lines[1], px - s * .18, pz + s * .16); }
      else if (big) g.fillText(k.lab, px - s * .12, pz - s * .1);
      else g.fillText(k.lab, px, pz - s * .05);
    });
  });
  const legendMat = new T.MeshBasicMaterial({ map: legendTex, transparent: true, toneMapped: false, depthWrite: false, opacity: .85 });
  const legends = new T.Mesh(new T.PlaneGeometry(W, D), legendMat);
  legends.rotation.x = -Math.PI / 2; legends.position.y = 0.0336;
  kb.add(legends);
  anim.glows.push({ mesh: live(legends), phase: 0, light: .78, sat: .35 });

  // braided USB-C cable going to the back
  const cable = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V(-0.11, .012, -D / 2), V(-0.12, .004, -D / 2 - 0.08), V(-0.05, .004, -D / 2 - 0.2), V(0.02, .004, -0.42)]), 40, 0.0018, 6), M.rubber);
  kb.add(cable);
  // rear feet (tilt)
  kb.rotation.x = 0.06;
  return kb;
}

// ===================================================================
//  Gaming mouse — parametric surface (front = -z, towards the displays)
// ===================================================================
function mouseProfile(u) {          // u: 0 back → 1 front
  const L = 0.124, Wd = 0.066, H = 0.04;
  const end = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.32);
  const waist = 1 - 0.09 * Math.exp(-(((u - 0.56) / 0.13) ** 2));
  const w = (Wd / 2) * (0.8 + 0.2 * Math.sin(Math.PI * Math.min(1, u * 1.15))) * waist * end;
  const hump = 1 - Math.pow((u - 0.36) / (u < 0.36 ? 0.5 : 0.75), 2) * 0.62;
  const h = H * Math.max(0.05, hump) * Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.22);
  return { w, h, z: (0.5 - u) * L, L };
}
function buildMouse() {
  const mouse = new T.Group();
  const NU = 48, NV = 24;
  const pos = [], idx = [];
  for (let i = 0; i <= NU; i++) {
    const u = 0.004 + 0.992 * i / NU, pr = mouseProfile(u);
    for (let j = 0; j <= NV; j++) {
      const v = Math.PI * j / NV;                     // 0: right side, π: left side
      const sx = Math.cos(v), sy = Math.sin(v);
      const x = pr.w * Math.sign(sx) * Math.pow(Math.abs(sx), 0.75);
      const y = pr.h * Math.pow(sy, 0.6);
      pos.push(x, y + 0.001, pr.z);
    }
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
    const a = i * (NV + 1) + j, b = a + NV + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const shellMat = std({ color: 0x101012, roughness: .72, metalness: 0, envMapIntensity: .2, side: T.DoubleSide });
  mesh(g, shellMat, 0, 0, 0, mouse);
  // flat bottom
  const outline = new T.Shape();
  for (let i = 0; i <= 40; i++) { const pr = mouseProfile(0.004 + 0.992 * i / 40); i ? outline.lineTo(pr.w, pr.z) : outline.moveTo(pr.w, pr.z); }
  for (let i = 40; i >= 0; i--) { const pr = mouseProfile(0.004 + 0.992 * i / 40); outline.lineTo(-pr.w, pr.z); }
  const base = new T.ShapeGeometry(outline); base.rotateX(Math.PI / 2);
  mesh(base, std({ color: 0x08080a, roughness: .9 }), 0, 0.0012, 0, mouse, false);
  // RGB strip all around the bottom
  const ring = [];
  for (let i = 0; i <= 48; i++) { const pr = mouseProfile(0.02 + 0.96 * i / 48); ring.push(V(pr.w + .0004, .0032, pr.z)); }
  for (let i = 48; i >= 0; i--) { const pr = mouseProfile(0.02 + 0.96 * i / 48); ring.push(V(-pr.w - .0004, .0032, pr.z)); }
  const strip = mesh(new T.TubeGeometry(new T.CatmullRomCurve3(ring, true), 120, 0.0006, 5, true), glowMat(), 0, 0, 0, mouse, false);
  anim.glows.push({ mesh: live(strip), phase: .3 });
  // left/right button split (groove along the top, at the front)
  const groove = [];
  for (let i = 0; i <= 20; i++) { const u = 0.56 + 0.43 * i / 20, pr = mouseProfile(u); groove.push(V(0, pr.h + 0.0013, pr.z)); }
  mesh(new T.TubeGeometry(new T.CatmullRomCurve3(groove), 30, 0.0006, 4), M.black, 0, 0, 0, mouse, false);
  // buttons (for the click animation): thin shells on top
  const btn = (side) => {
    const pts = [], ix = [];
    const NU2 = 24, NV2 = 10;
    for (let i = 0; i <= NU2; i++) {
      const u = 0.58 + 0.41 * i / NU2, pr = mouseProfile(u);
      for (let j = 0; j <= NV2; j++) {
        const v = Math.PI / 2 + side * (0.03 + 0.62 * j / NV2) * Math.PI / 2;
        const sx = Math.cos(v), sy = Math.sin(v);
        pts.push(pr.w * Math.sign(sx) * Math.pow(Math.abs(sx), 0.75) * 1.01, pr.h * Math.pow(sy, 0.6) * 1.012 + 0.001, pr.z);
      }
    }
    for (let i = 0; i < NU2; i++) for (let j = 0; j < NV2; j++) { const a = i * (NV2 + 1) + j, b = a + NV2 + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); bg.setIndex(ix); bg.computeVertexNormals();
    const m = new T.Mesh(bg, std({ color: 0x131316, roughness: .55, metalness: 0, envMapIntensity: .25, side: T.DoubleSide }));
    mouse.add(m); return m;
  };
  const btnL = btn(1), btnR = btn(-1);
  // scroll wheel
  const wu = 0.79, wp = mouseProfile(wu);
  mesh(new T.BoxGeometry(0.0095, 0.004, 0.028), M.black, 0, wp.h - 0.0008, wp.z, mouse, false);
  const wheel = mesh(new T.CylinderGeometry(0.0112, 0.0112, 0.0075, 28), M.rubber, 0, wp.h - 0.0078, wp.z, mouse);
  wheel.rotation.z = Math.PI / 2;
  const wheelLed = mesh(new T.TorusGeometry(0.0114, 0.0007, 6, 32), glowMat(), 0, wp.h - 0.0078, wp.z, mouse, false);
  wheelLed.rotation.y = Math.PI / 2;
  anim.glows.push({ mesh: live(wheelLed), phase: .2 });
  // side buttons (thumb side, left)
  for (const u of [0.5, 0.62]) { const pr = mouseProfile(u); mesh(RB(0.004, 0.007, 0.018, .0016), M.plastic, -pr.w - 0.0008, pr.h * 0.55, pr.z, mouse); }
  // logo at the back
  const lp = mouseProfile(0.2);
  const logo = mesh(new T.CircleGeometry(0.006, 6), glowMat(), 0, lp.h * 0.93, lp.z, mouse, false);
  logo.rotation.x = -1.05;
  anim.glows.push({ mesh: live(logo), phase: .25 });
  // PTFE feet
  mesh(new T.BoxGeometry(0.03, 0.0008, 0.006), std({ color: 0x9a9a9a, roughness: .25 }), 0, 0.0004, -0.042, mouse, false);
  mesh(new T.BoxGeometry(0.03, 0.0008, 0.006), std({ color: 0x9a9a9a, roughness: .25 }), 0, 0.0004, 0.042, mouse, false);
  live(mouse);
  // its shadow is a soft blob that travels with it: the shadow map is only computed once
  mouse.traverse(o => { o.castShadow = false; });
  const blob = mesh(new T.PlaneGeometry(.11, .16).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: .75, depthWrite: false }), .006, .0006, .004, mouse, false);
  blob.renderOrder = -1;
  mouse.userData.btnL = btnL; mouse.userData.btnR = btnR;
  return mouse;
}

// ===================================================================
//  Realistic fan (frame with holes, curved blades, hub)
// ===================================================================
const fanGeoCache = {};
function fanGeos(size) {
  if (fanGeoCache[size]) return fanGeoCache[size];
  const hs = size / 2, R = size * 0.47, rc = size * .03;
  // frame: rounded square with a big hole + 4 mounting holes
  const sh = new T.Shape();
  sh.moveTo(-hs + rc, -hs); sh.lineTo(hs - rc, -hs); sh.quadraticCurveTo(hs, -hs, hs, -hs + rc); sh.lineTo(hs, hs - rc);
  sh.quadraticCurveTo(hs, hs, hs - rc, hs); sh.lineTo(-hs + rc, hs); sh.quadraticCurveTo(-hs, hs, -hs, hs - rc); sh.lineTo(-hs, -hs + rc); sh.quadraticCurveTo(-hs, -hs, -hs + rc, -hs);
  const hole = new T.Path(); hole.absarc(0, 0, R, 0, Math.PI * 2, true); sh.holes.push(hole);
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const h = new T.Path(); h.absarc(x * (hs - size * .065), y * (hs - size * .065), size * .022, 0, Math.PI * 2, true); sh.holes.push(h); }
  const frame = new T.ExtrudeGeometry(sh, { depth: 0.025, bevelEnabled: true, bevelThickness: .0008, bevelSize: .0008, bevelSegments: 1, curveSegments: 28 });
  frame.translate(0, 0, -0.0125);
  // blade: sickle shape with pitch (twist)
  const r0 = size * .17, r1 = size * .455, sweep = .55, span = .58;
  const bs = new T.Shape(), N = 14;
  for (let i = 0; i <= N; i++) { const r = r0 + (r1 - r0) * i / N, a = sweep * i / N; const p = [Math.cos(a) * r, Math.sin(a) * r]; i ? bs.lineTo(...p) : bs.moveTo(...p); }
  for (let i = N; i >= 0; i--) { const r = r0 + (r1 - r0) * i / N, a = sweep * i / N + span * (0.55 + 0.45 * i / N); bs.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  const blade = new T.ExtrudeGeometry(bs, { depth: .0012, bevelEnabled: false, curveSegments: 4 });
  const p = blade.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), a = Math.atan2(y, x);
    const mid = sweep * (r - r0) / (r1 - r0) + span * .5;
    p.setZ(i, p.getZ(i) + (a - mid) * r * 0.55);      // twist
  }
  blade.computeVertexNormals();
  const nine = [];
  for (let k = 0; k < 9; k++) nine.push(blade.clone().rotateZ(k / 9 * Math.PI * 2));
  return fanGeoCache[size] = { frame, blades: mergeGeos(nine), R };
}
function fan(size, parent, x, y, z, rot, phase, rgb = true) {
  const f = new T.Group();
  const { frame, blades: bladeGeo, R } = fanGeos(size);
  mesh(frame, M.plastic, 0, 0, 0, f);
  // rear struts (4 arms)
  for (let i = 0; i < 4; i++) {
    const arm = mesh(new T.BoxGeometry(R, .004, .003), M.plastic, 0, 0, -.011, f, false);
    arm.rotation.z = i * Math.PI / 2 + Math.PI / 4; arm.position.set(Math.cos(arm.rotation.z) * R / 2, Math.sin(arm.rotation.z) * R / 2, -.011);
  }
  const hub = mesh(new T.CylinderGeometry(size * .16, size * .16, .016, 40), M.plastic, 0, 0, 0, f, false);
  hub.rotation.x = Math.PI / 2;
  const bm = rgb
    ? new T.MeshStandardMaterial({ color: 0xd9d9e0, roughness: .35, transparent: true, opacity: .55, emissive: 0xffffff, emissiveIntensity: .6, side: T.DoubleSide, envMapIntensity: .2 })
    : std({ color: 0x141417, roughness: .45, side: T.DoubleSide });
  const blades = mesh(bladeGeo, bm, 0, 0, -0.004, f, false);
  let ring = null;
  if (rgb) {   // subtle ARGB ring on the front of the frame + lit hub
    ring = mesh(mergeGeos([new T.TorusGeometry(R + .002, .0014, 5, 48).translate(0, 0, .0135), new T.CircleGeometry(size * .13, 24).translate(0, 0, .0082)]), glowMat(), 0, 0, 0, f, false);
    live(ring); live(blades);
  }
  f.position.set(x, y, z); f.rotation.set(...rot);
  parent.add(f);
  if (rgb) anim.fans.push({ ring, blades, bladeMat: bm, phase });
  return f;
}

// ===================================================================
//  Tempered-glass PC case (high-end mid tower)
// ===================================================================
function buildPC() {
  const pc = new T.Group();
  const W = 0.235, H = 0.48, D = 0.465, t = 0.006;
  // chassis: top, bottom, solid side, back
  mesh(RB(W, t, D, .003), M.steelFrame, 0, H / 2 - t / 2, 0, pc);
  mesh(RB(W, t * 2, D, .003), M.steelFrame, 0, -H / 2 + t, 0, pc);
  mesh(RB(t, H, D, .003), M.steelFrame, W / 2 - t / 2, 0, 0, pc);
  mesh(new T.BoxGeometry(W - t * 2, H - t * 2, t), M.steelFrame, 0, 0, -D / 2 + t / 2, pc);
  // brushed aluminium corner pillars
  for (const [x, z] of [[-W / 2 + .006, D / 2 - .006], [-W / 2 + .006, -D / 2 + .006]])
    mesh(RB(.012, H, .012, .004), M.alu, x, 0, z, pc);
  // front: perforated mesh + aluminium band
  const meshMat = std({ color: 0x18191c, roughness: .6, metalness: .5, alphaMap: meshTex, transparent: true, side: T.DoubleSide, alphaTest: .3 });
  meshTex.repeat.set(18, 36);
  const front = mesh(new T.PlaneGeometry(W - .02, H - .03), meshMat, 0, 0, D / 2 - .001, pc, false);
  mesh(RB(W, .03, .012, .004), M.alu, 0, H / 2 - .015, D / 2 - .006, pc);
  // power button + LED
  const pwr = mesh(new T.CylinderGeometry(.006, .006, .003, 24), M.metal, W / 2 - .04, H / 2 + .001, D / 2 - .035, pc);
  const pwrLed = mesh(new T.TorusGeometry(.0062, .0008, 6, 24), led(0xffffff), W / 2 - .04, H / 2 + .0025, D / 2 - .035, pc, false);
  pwrLed.rotation.x = Math.PI / 2;
  const usb = mesh(new T.BoxGeometry(.012, .002, .005), M.black, W / 2 - .07, H / 2 + .001, D / 2 - .035, pc, false);
  // feet
  for (const [x, z] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) mesh(new T.CylinderGeometry(.012, .014, .012, 16), M.rubber, x * (W / 2 - .03), -H / 2 - .006, z * (D / 2 - .05), pc);
  // tempered glass on the left side (black printed border)
  const glass = mesh(new T.BoxGeometry(.004, H - .01, D - .01), M.glass, -W / 2 + .002, 0, 0, pc, false);
  glass.renderOrder = 10;
  const frameMat = std({ color: 0x050506, roughness: .2, metalness: 0 });
  [[H - .01, .012, 0, (D - .01) / 2 - .006, 1], [H - .01, .012, 0, -(D - .01) / 2 + .006, 1], [.012, D - .01, (H - .01) / 2 - .006, 0, 0], [.012, D - .01, -(H - .01) / 2 + .006, 0, 0]]
    .forEach(([hh, dd, y, z, vert]) => mesh(new T.BoxGeometry(.0042, vert ? hh : hh, vert ? dd : dd), frameMat, -W / 2 + .002, y, z, pc, false));

  const inner = new T.Group(); pc.add(inner);
  // motherboard (mounted on the right panel)
  const mb = mesh(new T.BoxGeometry(.004, .3, .245), M.pcb, W / 2 - t - .004, .07, -.07, inner);
  // VRM heatsinks + I/O shroud
  mesh(RB(.02, .14, .03, .003), M.gunmetal, W / 2 - .025, .14, -.17, inner);
  mesh(RB(.02, .03, .12, .003), M.gunmetal, W / 2 - .025, .2, -.1, inner);
  mesh(RB(.02, .035, .045, .004), M.gunmetal, W / 2 - .025, -.11, -.06, inner);   // chipset
  // 4x RAM with RGB bar
  for (let i = 0; i < 4; i++) {
    const z = .03 + i * .011;
    mesh(new T.BoxGeometry(.035, .13, .007), M.gunmetal, W / 2 - .03, .1, z, inner);
    const bar = mesh(new T.BoxGeometry(.008, .128, .0072), glowMat(), W / 2 - .05, .1, z, inner, false);
    anim.glows.push({ mesh: live(bar), phase: .1 + i * .04 });
  }
  // CPU waterblock (round pump) with RGB ring
  const pump = mesh(new T.CylinderGeometry(.034, .036, .03, 48), M.gunmetal, W / 2 - .03, .1, -.08, inner);
  pump.rotation.z = Math.PI / 2;
  const pumpCap = mesh(new T.CylinderGeometry(.028, .028, .002, 48), std({ color: 0x050507, roughness: .1, metalness: .2, envMapIntensity: 1 }), W / 2 - .046, .1, -.08, inner, false);
  pumpCap.rotation.z = Math.PI / 2;
  const pumpRing = mesh(new T.TorusGeometry(.031, .0022, 8, 64), glowMat(), W / 2 - .046, .1, -.08, inner, false);
  pumpRing.rotation.y = Math.PI / 2;
  anim.glows.push({ mesh: live(pumpRing), phase: .5 });
  // tubes to the top radiator
  for (const dz of [-.012, .012]) {
    const curve = new T.CatmullRomCurve3([V(W / 2 - .03, .13, -.08 + dz), V(W / 2 - .06, .17, -.06 + dz), V(-.01, .2, -.02 + dz * 2), V(-.02, H / 2 - .05, .05 + dz * 3)]);
    mesh(new T.TubeGeometry(curve, 40, .0055, 10), M.rubber, 0, 0, 0, inner);
  }
  // 360 radiator on top + 3 fans
  mesh(RB(.12, .028, .4, .003), M.black, -.005, H / 2 - .03, .0, inner);
  for (let i = 0; i < 3; i++) fan(.12, inner, -.005, H / 2 - .06, -.13 + i * .13, [Math.PI / 2, 0, 0], i * .08);
  // 3 front fans (behind the mesh)
  for (let i = 0; i < 3; i++) fan(.12, inner, 0, H / 2 - .1 - i * .13, D / 2 - .03, [0, 0, 0], .3 + i * .08);
  // rear fan
  fan(.12, inner, 0, .12, -D / 2 + .02, [0, 0, 0], .55);
  // graphics card: flat in the PCIe slot, perpendicular to the motherboard,
  // fans facing down, backplate up, logo on the edge facing the glass
  const gpu = new T.Group();
  const GL = .31, GH = .13, GT = .062;                  // length (z), height from the motherboard (x), thickness (y)
  mesh(RB(GH, GT * .72, GL, .006), M.gunmetal, 0, .004, 0, gpu);              // shroud
  mesh(new T.BoxGeometry(GH - .004, .003, GL - .004), M.alu, 0, GT / 2 - .001, 0, gpu);   // backplate (top)
  mesh(new T.BoxGeometry(GH - .01, .012, GL - .02), std({ color: 0x0b0b0d, roughness: .6, metalness: .6 }), 0, -GT * .36, 0, gpu);   // fin stack
  for (let i = 0; i < 3; i++) fan(.092, gpu, 0, -GT / 2 + .004, -.1 + i * .1, [Math.PI / 2, 0, 0], .62 + i * .03, false);
  mesh(new T.BoxGeometry(.01, .05, .004), M.metal, GH / 2 - .005, 0, -GL / 2 - .002, gpu);        // rear bracket
  const gpuStrip = mesh(new T.BoxGeometry(.003, .008, .22), glowMat(), -GH / 2 - .001, .012, .02, gpu, false);
  anim.glows.push({ mesh: live(gpuStrip), phase: .7 });
  const gpuLogo = canvasTex(512, 64, (g, w, h) => { g.fillStyle = '#fff'; g.font = `700 40px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('RTX 5060', w / 2, h / 2); });
  const lg = mesh(new T.PlaneGeometry(.15, .018), new T.MeshBasicMaterial({ map: gpuLogo, transparent: true, toneMapped: false, color: 0xdddddd }), -GH / 2 - .0015, -.01, .02, gpu, false);
  lg.rotation.y = -Math.PI / 2;
  // seated in the PCIe slot: against the motherboard, below the CPU
  gpu.position.set(W / 2 - t - .006 - GH / 2, -.045, .03); inner.add(gpu);
  // PSU shroud with logo
  mesh(RB(W - .015, .1, D - .015, .004), M.steelFrame, -.002, -H / 2 + .057, 0, inner);
  const psuLogo = canvasTex(512, 96, (g, w, h) => { g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `400 44px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('a y k a . d e v', w / 2, h / 2); });
  const pl = mesh(new T.PlaneGeometry(.2, .036), new T.MeshBasicMaterial({ map: psuLogo, transparent: true }), -W / 2 + .007, -H / 2 + .06, 0, inner, false);
  pl.rotation.y = -Math.PI / 2;
  // sleeved 24-pin cable
  mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V(W / 2 - .01, -.05, .1), V(W / 2 - .03, .02, .12), V(W / 2 - .01, .14, .11)]), 24, .009, 10), std({ color: 0x0b0b0c, roughness: .7 }), 0, 0, 0, inner);
  // interior lighting
  const inLight = new T.PointLight(0xffa040, 0.9, 0.7, 2); inLight.position.set(-.03, .05, .1); pc.add(inLight);
  anim.rgbLights.push({ light: inLight, phase: .1, base: 1.1 });
  return { pc, W, H, D };
}

// ===================================================================
//  Plant wall
// ===================================================================
function leafTexture(kind) {
  return canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h);
    const grad = g.createLinearGradient(0, 0, 0, -h);
    grad.addColorStop(0, '#d8e8c8'); grad.addColorStop(1, '#ffffff');
    g.fillStyle = grad;
    if (kind === 0) {             // oval leaf
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w * .42, -h * .25, w * .38, -h * .8, 0, -h * .98); g.bezierCurveTo(-w * .38, -h * .8, -w * .42, -h * .25, 0, 0); g.fill();
    } else if (kind === 1) {      // lanceolate
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w * .2, -h * .3, w * .16, -h * .8, 0, -h * .99); g.bezierCurveTo(-w * .16, -h * .8, -w * .2, -h * .3, 0, 0); g.fill();
    } else if (kind === 2) {      // fern
      g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h * .97); g.stroke();
      for (let i = 1; i < 22; i++) {
        const y = -h * i / 23, l = w * .42 * Math.sin(Math.PI * i / 23) + 6;
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(s * l * .6, y - 6, s * l, y - 16); g.quadraticCurveTo(s * l * .5, y + 2, 0, y + 6); g.fill(); }
      }
    } else {                      // heart (pothos)
      g.beginPath(); g.moveTo(0, -h * .98); g.bezierCurveTo(w * .1, -h * .7, w * .5, -h * .6, w * .42, -h * .3); g.bezierCurveTo(w * .36, -h * .08, w * .1, -h * .05, 0, -h * .16);
      g.bezierCurveTo(-w * .1, -h * .05, -w * .36, -h * .08, -w * .42, -h * .3); g.bezierCurveTo(-w * .5, -h * .6, -w * .1, -h * .7, 0, -h * .98); g.fill();
    }
    // veins
    if (kind !== 2) {
      g.globalCompositeOperation = 'source-atop';
      g.strokeStyle = 'rgba(60,90,40,.45)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h * .95); g.stroke();
      g.lineWidth = 1.5;
      for (let i = 1; i < 8; i++) { const y = -h * i / 9; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(s * w * .12, y - 10, s * w * .3, y - 30); g.stroke(); } }
    }
    g.restore();
  });
}
const leafTex = [0, 1, 2, 3].map(leafTexture);

function buildPlantWall(x0, x1, y0, y1, z) {
  const grp = new T.Group();
  const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  // walnut frame
  const fw = 0.04;
  mesh(new T.BoxGeometry(w + fw * 2, fw, 0.09), M.walnut, cx, y1 + fw / 2, z + 0.045, grp);
  mesh(new T.BoxGeometry(w + fw * 2, fw, 0.09), M.walnut, cx, y0 - fw / 2, z + 0.045, grp);
  mesh(new T.BoxGeometry(fw, h, 0.09), M.walnut, x0 - fw / 2, cy, z + 0.045, grp);
  mesh(new T.BoxGeometry(fw, h, 0.09), M.walnut, x1 + fw / 2, cy, z + 0.045, grp);
  mossTex.repeat.set(w * 3, h * 3);
  mesh(new T.PlaneGeometry(w, h), std({ map: mossTex, roughness: 1, envMapIntensity: .1 }), cx, cy, z + .002, grp, false);
  // instanced leaves
  const area = w * h, counts = [700, 520, 260, 420].map(n => Math.round(n * area / 2.6));
  const greens = [[.13, .3, .08], [.11, .24, .07], [.16, .28, .09], [.09, .26, .12], [.18, .32, .06], [.08, .19, .06]];
  const tmp = new T.Object3D(), c = new T.Color();
  counts.forEach((n, kind) => {
    const geo = new T.PlaneGeometry(1, 1); geo.translate(0, .5, 0);
    // slight leaf curvature
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * .25 + p.getY(i) * .15);
    geo.computeVertexNormals();
    const mat = std({ map: leafTex[kind], alphaTest: .5, side: T.DoubleSide, roughness: .55, metalness: 0, envMapIntensity: .3 });
    const im = new T.InstancedMesh(geo, mat, n);
    for (let i = 0; i < n; i++) {
      const px = rr(x0 + .02, x1 - .02), py = rr(y0 + .02, y1 - .02);
      const dz = rr(0.01, 0.13);
      tmp.position.set(px, py, z + dz);
      tmp.rotation.set(rr(-1.3, -.2), rr(-.8, .8), rr(-Math.PI, Math.PI));
      const s = kind === 2 ? rr(.12, .22) : kind === 1 ? rr(.07, .13) : rr(.05, .1);
      tmp.scale.set(kind === 1 ? s * .55 : s * .8, s, s);
      tmp.updateMatrix(); im.setMatrixAt(i, tmp.matrix);
      const gc = greens[Math.floor(rnd() * greens.length)];
      const sh = 0.3 + dz / 0.13 * 0.55;   // leaves deeper in the wall are darker
      c.setRGB(gc[0] * rr(.8, 1.35) * sh, gc[1] * rr(.75, 1.15) * sh, gc[2] * rr(.7, 1.1) * sh); im.setColorAt(i, c);
    }
    im.castShadow = true; im.receiveShadow = true;
    grp.add(im);
  });
  // LED grow light bar on top
  mesh(RB(w * .9, .018, .04, .005), M.black, cx, y1 + .07, z + .12, grp);
  mesh(new T.BoxGeometry(w * .88, .002, .02), led(0xfff1d6), cx, y1 + .06, z + .12, grp, false);
  for (const sx of [-.3, .3]) mesh(new T.CylinderGeometry(.003, .003, .1, 8), M.metal, cx + sx * w, y1 + .07, z + .06, grp).rotation.x = Math.PI / 2;
  const s1 = new T.SpotLight(0xffc98a, .62, 2.8, 1.15, .95, 1.4);
  s1.position.set(cx, y1 + .12, z + .5); s1.target.position.set(cx, cy - .1, z);
  grp.add(s1, s1.target);
  return grp;
}

// ===================================================================
//  Walnut cabinet
// ===================================================================
function buildCabinet() {
  const cab = new T.Group();
  const W = 0.9, H = 1.95, D = 0.5, Y0 = FLOOR;
  walnutTex.repeat.set(1, 1);
  const walnutV = M.walnut.clone(); walnutV.map = walnutTex.clone(); walnutV.map.needsUpdate = true; walnutV.map.rotation = Math.PI / 2; walnutV.map.center.set(.5, .5);
  mesh(new T.BoxGeometry(W, H - .1, D - .02), M.walnut, 0, Y0 + .08 + (H - .1) / 2, -.01, cab);             // carcass
  mesh(new T.BoxGeometry(W + .04, .035, D + .02), M.walnut, 0, Y0 + H - .02, 0, cab);                         // crown
  mesh(new T.BoxGeometry(W - .02, .08, D - .05), std({ color: 0x120c08, roughness: .6 }), 0, Y0 + .04, -.02, cab);   // plinth
  // two frame-and-panel doors
  for (const s of [-1, 1]) {
    const door = new T.Group();
    const dw = W / 2 - .012, dh = H - .16, rail = .07;
    mesh(new T.BoxGeometry(rail, dh, .022), walnutV, -dw / 2 + rail / 2, 0, 0, door);
    mesh(new T.BoxGeometry(rail, dh, .022), walnutV, dw / 2 - rail / 2, 0, 0, door);
    for (const y of [dh / 2 - rail / 2, -dh / 2 + rail / 2, -dh * .12]) mesh(new T.BoxGeometry(dw - rail * 2, rail, .022), M.walnut, 0, y, 0, door);
    mesh(new T.BoxGeometry(dw - rail * 2, dh * .55, .012), walnutV, 0, dh * .19, -.004, door);
    mesh(new T.BoxGeometry(dw - rail * 2, dh * .3, .012), walnutV, 0, -dh * .31, -.004, door);
    // brass bar handle
    const hx = -s * (dw / 2 - .035);
    mesh(new T.CylinderGeometry(.006, .006, .26, 16), M.brass, hx, -.02, .03, door);
    for (const dy of [-.12, .1]) mesh(new T.CylinderGeometry(.004, .004, .03, 8), M.brass, hx, dy, .017, door).rotation.x = Math.PI / 2;
    door.position.set(s * (dw / 2 + .004), Y0 + .08 + (H - .1) / 2 - .01, D / 2 - .005);
    cab.add(door);
  }
  // small potted plant on the cabinet
  const pot = mesh(new T.CylinderGeometry(.09, .07, .16, 32), std({ color: 0xd8d2c6, roughness: .55 }), .2, Y0 + H + .08, 0, cab);
  const plant = new T.Group();
  for (let i = 0; i < 26; i++) {
    const lf = new T.Mesh(new T.PlaneGeometry(.07, .26).translate(0, .13, 0), std({ map: leafTex[1], alphaTest: .5, side: T.DoubleSide, color: 0x6aa05a, roughness: .6 }));
    lf.rotation.set(rr(-.6, .6), rr(0, 6.3), rr(-.5, .5)); lf.castShadow = true; plant.add(lf);
  }
  plant.position.set(.2, Y0 + H + .15, 0); cab.add(plant);
  return { cab, W, H, D };
}

// ===================================================================
//  Katana and wakizashi on a wall rack (daishō kake)
// ===================================================================
const itoTex = canvasTex(512, 64, (g, w, h) => {      // handle wrap (ito)
  g.fillStyle = '#cfc8b6'; g.fillRect(0, 0, w, h);    // ray skin (same)
  noise(g, w, h, 1500, .25);
  g.fillStyle = '#0b0c12';
  for (let x = -h; x < w + h; x += 32) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 26, 0); g.lineTo(x + 26 + h * .5, h / 2); g.lineTo(x + 26, h); g.lineTo(x, h); g.lineTo(x + h * .5 - 6, h / 2); g.closePath();
    g.globalAlpha = 1; g.fill();
  }
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1;
  for (let x = 0; x < w; x += 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 10, h); g.stroke(); }
});
itoTex.wrapS = itoTex.wrapT = T.RepeatWrapping;

function buildSword(len, handle) {
  // len: scabbard length; handle: handle length (m)
  const sw = new T.Group();
  const sori = len * 0.035;                          // curvature
  const arc = (x0, x1, n = 24) => { const pts = []; for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, u = (x + handle) / (len + handle); pts.push(V(x, sori * 4 * u * (1 - u), 0)); } return new T.CatmullRomCurve3(pts); };
  // lacquered scabbard (oval)
  const saya = mesh(new T.TubeGeometry(arc(0.02, len), 80, 0.016, 16), M.lacquer, 0, 0, 0, sw);
  saya.scale.z = .65;
  const koiguchi = mesh(new T.CylinderGeometry(.0175, .0175, .018, 24), M.black, .028, arc(0.02, len).getPoint(0).y, 0, sw);
  koiguchi.rotation.z = Math.PI / 2; koiguchi.scale.z = .68;
  const end = arc(0.02, len).getPoint(1);
  const kojiri = mesh(new T.SphereGeometry(.016, 16, 12), M.black, end.x, end.y, 0, sw); kojiri.scale.set(.8, 1, .65);
  const kurikata = mesh(RB(.03, .012, .01, .003), M.black, .14, arc(0.02, len).getPoint(.14 / len).y - .016, 0, sw);
  // habaki + tsuba
  const habaki = mesh(new T.BoxGeometry(.03, .03, .012), M.brass, .005, 0, 0, sw);
  const tsuba = mesh(new T.CylinderGeometry(.04, .04, .006, 40), std({ color: 0x1b1b1d, roughness: .5, metalness: .8 }), -.012, 0, 0, sw);
  tsuba.rotation.z = Math.PI / 2; tsuba.scale.set(1, 1, .82);
  const seppa = mesh(new T.CylinderGeometry(.022, .022, .014, 24), M.brass, -.012, 0, 0, sw); seppa.rotation.z = Math.PI / 2; seppa.scale.z = .7;
  // wrapped handle
  const tsukaCurve = arc(-handle, -.016, 12);
  itoTex.repeat.set(Math.round(handle / .025), 1);
  const tsukaMat = std({ map: itoTex, roughness: .75, metalness: 0 });
  const tsuka = mesh(new T.TubeGeometry(tsukaCurve, 40, .0145, 12), tsukaMat, 0, 0, 0, sw); tsuka.scale.z = .75;
  const fuchi = mesh(new T.CylinderGeometry(.016, .016, .012, 24), M.black, -.022, 0, 0, sw); fuchi.rotation.z = Math.PI / 2; fuchi.scale.z = .78;
  const k0 = tsukaCurve.getPoint(0);
  const kashira = mesh(new T.SphereGeometry(.0158, 20, 12), M.black, k0.x, k0.y, 0, sw); kashira.scale.set(.9, 1, .78);
  const menuki = mesh(RB(.03, .004, .008, .002), M.brass, -handle * .45, tsukaCurve.getPoint(.55).y + .0145, 0, sw);
  return sw;
}

function buildKatanaRack() {
  const rack = new T.Group();
  // two wooden wall brackets
  // walnut board on the plant wall + two brackets sticking out of the foliage
  mesh(RB(.72, .05, .025, .006), M.walnut, 0, -.16, .155, rack);
  for (const sx of [-.24, .24]) {
    const b = new T.Group();
    mesh(RB(.05, .34, .025, .006), M.walnut, 0, 0, .155, b);
    for (const y of [.1, -.07]) {
      mesh(RB(.04, .022, .13, .006), M.walnut, 0, y, .225, b);
      mesh(RB(.04, .04, .02, .006), M.walnut, 0, y + .02, .285, b);
    }
    b.position.x = sx; rack.add(b);
  }
  const katana = buildSword(.74, .27); katana.position.set(-.235, .133, .245); rack.add(katana);
  const waki = buildSword(.52, .19); waki.position.set(-.165, -.037, .245); rack.add(waki);
  return rack;
}

return { anim, M, std, mesh, RB, canvasTex, noise, glowTex, parquetTex, plasterTex, deskTex,
  ledStrip, buildKeyboard, buildMouse, buildPC, buildPlantWall, buildCabinet, buildKatanaRack };
}
