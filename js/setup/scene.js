/* The 3D setup: ayka's room, adapted from Immersif. Loaded on demand by main.js, never on phones or in lite mode.
   Everything still is merged and its shadows are computed once; only lights, fans, the mouse and the screens move. */
import * as T from "../vendor/three.js";
import { createProps, bake, V, FLOOR, WALL_Z } from "./props.js";
import { createScreens } from "./screens.js";

const SCREEN_W = 0.527, SCREEN_H = 0.296;      // the three 24" panels, in meters
const RADIUS = 0.78, GAP = 0.012, BASE = 0.1;  // arc of the monitors, and their height above the desk
const FOV = 36;

/* let the page breathe between two heavy steps */
const breath = () => new Promise(r => setTimeout(r, 0));

/* opt: canvas, still (no animation at all), step(label, done 0..1), aborted(),
        place(matrix, rect, top): where the middle screen is on the page. The OS is real HTML laid on that glass:
        matrix is the CSS matrix3d that maps a box of size() pixels onto it.
   focus(true) leans in until the screen is exactly size() pixels big, facing the visitor; the room stays around it. */
export async function createScene(opt) {
  const { canvas, still } = opt;
  let size = opt.size();
  const step = async (label, k) => { opt.step(label, k); await breath(); if (opt.aborted()) throw new Error("aborted"); };

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new T.Scene();
  scene.background = new T.Color(0x070504);
  scene.fog = new T.Fog(0x070504, 4.5, 12);
  const camera = new T.PerspectiveCamera(FOV, 1, 0.02, 30);

  // ---- light: one key for the shadows, everything else is practical lights of the room
  scene.add(new T.HemisphereLight(0xb8a48c, 0x1a120c, 0.26));
  const key = new T.DirectionalLight(0xffead0, 0.42);
  key.position.set(-1.0, 2.8, 2.0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -1.5, near: 0.5, far: 9 });
  key.shadow.radius = 5; key.shadow.bias = -0.0005;
  scene.add(key);
  await step("Switching the lights on", .2);

  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  const props = createProps(renderer);
  const { anim, M, std, mesh, RB, canvasTex, noise, glowTex, parquetTex, plasterTex, deskTex } = props;
  const room = new T.Group(); scene.add(room);
  await step("Sanding the desk", .34);

  // ---- monitors on an arc, screens facing the chair
  const screens = createScreens({ left: opt.left, right: opt.right });
  const tex = cv => {
    const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  };
  const panels = [];
  let rowR = 0;
  [-1, 0, 1].forEach(i => {
    const a = i * (SCREEN_W + GAP) / RADIUS, y = BASE + SCREEN_H / 2;
    const root = new T.Group();
    root.position.set(RADIUS * Math.sin(a), y, RADIUS - RADIUS * Math.cos(a));
    root.rotation.y = -a;
    mesh(RB(SCREEN_W + .016, SCREEN_H + .016, .018, .003, 2), M.black, 0, 0, 0, root);
    mesh(new T.BoxGeometry(SCREEN_W * .55, SCREEN_H * .5, .035), M.black, 0, 0, -.025, root);
    const neck = y - .02;
    mesh(new T.BoxGeometry(.035, neck, .02), M.metal, 0, -y + neck / 2 + .01, -.05, root);
    for (const s of [-1, 1]) mesh(new T.BoxGeometry(.03, .008, .18), M.metal, s * .05, -y + .004, -.02, root).rotation.y = s * .6;
    const map = i ? tex(i < 0 ? screens.left : screens.right) : null;      // the middle one is covered by the OS
    const mat = new T.MeshBasicMaterial({ map, toneMapped: false, fog: false, color: 0x000000 });
    const face = mesh(new T.PlaneGeometry(SCREEN_W, SCREEN_H), mat, 0, 0, .0094, root, false);
    face.userData.live = true;
    room.add(root);
    // glow of the panel on the wall behind it
    const halo = mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: glowTex, color: 0x9fb9bd, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false, blending: T.AdditiveBlending }), root.position.x * 1.15, y + .05, WALL_Z + .15, scene, false);
    halo.scale.set(SCREEN_W * 2.6, SCREEN_H * 2.8, 1);
    panels.push({ i, face, mat, map, halo, on: 0 });
    rowR = Math.max(rowR, RADIUS * Math.sin(a) + Math.cos(a) * SCREEN_W / 2);
  });
  const centre = panels[1];
  const screenLight = new T.PointLight(0xd3dcd4, 0, 1.5, 2);
  screenLight.position.set(0, .22, .3);
  scene.add(screenLight);
  await step("Plugging in three screens", .46);

  // ---- desk
  const { pc, H: PH } = props.buildPC();
  const towerX = rowR + .2, deskL = -rowR - .25, deskR = towerX + .2;
  const deskW = deskR - deskL, deskX = (deskL + deskR) / 2, zB = -.45, zF = .45, depth = zF - zB, zM = (zF + zB) / 2;
  deskTex.repeat.set(deskW / 1.6, 1);
  mesh(RB(deskW, .032, depth, .006), M.desk, deskX, -.016, zM, room);
  for (const x of [deskL + .1, deskR - .1]) {
    mesh(RB(.07, .69, .05, .006), M.steelFrame, x, -.38, zM, room);
    mesh(RB(.07, .03, depth * .85, .008), M.steelFrame, x, FLOOR + .015, zM, room);
    mesh(RB(.05, .03, depth * .8, .006), M.steelFrame, x, -.05, zM, room);
  }
  mesh(RB(deskW - .25, .04, .03, .005), M.steelFrame, deskX, -.06, zB + .08, room);
  props.ledStrip([V(deskL + .05, -.038, zB + .015), V(deskR - .05, -.038, zB + .015)], .02, .007, .5, room);
  pc.position.set(towerX, PH / 2 + .012, -.12); pc.rotation.y = .6; room.add(pc);
  await step("Starting the PC", .58);

  const matZ = zF - .24;
  const cloth = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = "#121110"; g.fillRect(0, 0, w, h); noise(g, w, h, 6000, .2); noise(g, w, h, 2000, .04, true);
    g.fillStyle = "rgba(255,190,110,.16)"; g.font = '700 17px "JetBrains Mono",monospace'; g.textAlign = "right"; g.fillText("ayka.dev", w - 20, h - 18);
  });
  mesh(RB(.9, .004, .4, .0019), std({ map: cloth, roughness: .95, envMapIntensity: .05 }), -.02, .002, matZ, room);
  const kb = props.buildKeyboard(); kb.position.set(-.07, .004, matZ + .025); kb.rotation.y = .015; room.add(kb);
  const mouse = props.buildMouse(), mouseHome = { x: .3, z: matZ + .04 };
  mouse.position.set(mouseHome.x, .004, mouseHome.z); scene.add(mouse);

  const mugMat = std({ color: 0x3a2a1c, roughness: .25, side: T.DoubleSide, envMapIntensity: .6 });
  const mug = new T.Group();
  mesh(new T.CylinderGeometry(.042, .038, .095, 32, 1, true), mugMat, 0, .0475, 0, mug);
  mesh(new T.CircleGeometry(.039, 32).rotateX(-Math.PI / 2), std({ color: 0x24150c, roughness: .1 }), 0, .08, 0, mug, false);
  mesh(new T.TorusGeometry(.022, .006, 10, 24, Math.PI), mugMat, .042, .05, 0, mug).rotation.z = -Math.PI / 2;
  mug.position.set(deskL + .32, .001, zF - .2); room.add(mug);
  await step("Placing 87 keys", .7);

  // ---- room
  parquetTex.repeat.set(6, 6); plasterTex.repeat.set(20, 10);
  mesh(new T.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), std({ map: parquetTex, roughness: .45, metalness: 0, envMapIntensity: .25 }), 0, FLOOR, 2, room).castShadow = false;
  mesh(new T.PlaneGeometry(14, 6), std({ map: plasterTex, roughness: .95, metalness: 0, envMapIntensity: .15 }), 0, 2.2, WALL_Z, room).castShadow = false;
  mesh(new T.BoxGeometry(14, .08, .015), M.plastic, 0, FLOOR + .04, WALL_Z + .008, room);
  const topY = BASE + SCREEN_H;
  room.add(props.buildPlantWall(deskL - .15, deskR + .45, .02, Math.max(1.35, topY + .85), WALL_Z));
  const { cab, W: CW } = props.buildCabinet();
  cab.position.set(deskL - .27 - CW / 2, 0, WALL_Z + .26); room.add(cab);
  const rack = props.buildKatanaRack(); rack.position.set(0, topY + .3, WALL_Z); room.add(rack);
  const under = new T.PointLight(0xff9a3c, 1, 1.4, 2); under.position.set(deskX, -.2, zB + .05);
  scene.add(under); anim.rgbLights.push({ light: under, phase: 0, base: .8 });
  await step("Watering the plants", .82);

  bake(room);
  renderer.shadowMap.needsUpdate = true;
  await step("Waiting for the sun to set", .9);

  // =================================================================== camera
  const view = { yaw: .34, pitch: .3, dist: 3, tYaw: 0, tPitch: .13, tDist: 2, sway: 0 };
  const target = new T.Vector3(.06, .25, 0), look = new T.Vector2(), lookNow = new T.Vector2();
  let raf = 0, clock = 0;
  let vw = 1, vh = 1, dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  function resize() {
    vw = canvas.clientWidth || 1; vh = canvas.clientHeight || 1; size = opt.size();
    renderer.setPixelRatio(dpr);
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh; camera.updateProjectionMatrix();
    // the three screens always fit; the tower too, except on upright windows where it would make everything tiny
    const half = camera.aspect < 1 ? .82 : 1.02;
    view.tDist = Math.min(4.6, Math.max(half / TAN / camera.aspect + .3, .52 / TAN));
    if (!raf && clock) view.dist = view.tDist;
  }

  const TAN = Math.tan(FOV * Math.PI / 360), corner = new T.Vector3(), at = new T.Vector3(), here = new T.Vector3(), near = new T.Vector3();
  const glass = centre.face.getWorldPosition(new T.Vector3());
  let lean = 0, leanTo = 0;                      // 0 the desk, 1 in front of the screen
  function placeCamera(dt) {
    const k = still ? 1 : 1 - Math.pow(.02, dt);
    view.yaw += (view.tYaw - view.yaw) * k; view.pitch += (view.tPitch - view.pitch) * k; view.dist += (view.tDist - view.dist) * k;
    lookNow.lerp(look, still ? 1 : 1 - Math.pow(.05, dt));
    if (still) lean = leanTo; else lean += Math.max(-dt / 1.15, Math.min(dt / 1.25, leanTo - lean));
    const e = lean < .5 ? 4 * lean * lean * lean : 1 - Math.pow(-2 * lean + 2, 3) / 2;
    const yaw = view.yaw + (still ? 0 : Math.sin(clock * .25) * .015 + lookNow.x * .06);
    const pitch = view.pitch + (still ? 0 : lookNow.y * .03);
    here.set(target.x + view.dist * Math.sin(yaw) * Math.cos(pitch), target.y + view.dist * Math.sin(pitch), target.z + view.dist * Math.cos(yaw) * Math.cos(pitch));
    // straight in front of the glass, at the distance where it measures size() pixels
    near.set(glass.x, glass.y, glass.z + SCREEN_H * vh / (2 * TAN * size.h));
    camera.position.lerpVectors(here, near, e); at.lerpVectors(target, glass, Math.min(1, e * 1.25));
    camera.lookAt(at); camera.updateMatrixWorld();
  }
  /* px of the OS -> meters on the glass -> clip space -> px of the page, folded into one CSS matrix */
  const m = new T.Matrix4(), box = new T.Matrix4(), page = new T.Matrix4();
  function place() {
    box.set(SCREEN_W / size.w, 0, 0, -SCREEN_W / 2, 0, -SCREEN_H / size.h, 0, SCREEN_H / 2, 0, 0, 0, 0, 0, 0, 0, 1);
    page.set(vw / 2, 0, 0, vw / 2, 0, -vh / 2, 0, vh / 2, 0, 0, 0, 0, 0, 0, 0, 1);
    m.copy(page).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(centre.face.matrixWorld).multiply(box);
    const a = m.elements.slice(); a[10] = 1;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, top = null;
    for (const [px, py] of [[0, 0], [size.w, 0], [size.w, size.h], [0, size.h], [size.w / 2, 0]]) {
      const w = a[3] * px + a[7] * py + a[15], x = (a[0] * px + a[4] * py + a[12]) / w, y = (a[1] * px + a[5] * py + a[13]) / w;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); top = { x, y };
    }
    opt.place(lean === 1 ? null : `matrix3d(${a.map(v => +v.toFixed(7)).join()})`, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, top, lean);
  }

  // =================================================================== animation
  const col = new T.Color(), white = new T.Color(1, 1, 1);
  /* warm palette: deep orange -> amber -> warm white, looping */
  function hue(h, l) {
    const t = ((h % 1) + 1) % 1, k = .5 - .5 * Math.cos(t * Math.PI * 2);
    return col.setHSL(.045 + .075 * k, 1 - .45 * k, l || .55);
  }
  let sideWait = 9, press = 0;
  const mouseNow = { x: mouseHome.x, z: mouseHome.z, v: 0, yaw: 0 };

  function lights(dt) {
    const t = clock * .11;
    anim.strips.forEach(s => { s.pts.forEach((p, i) => s.im.setColorAt(i, hue(p * 1.2 - t + s.phase))); s.im.instanceColor.needsUpdate = true; });
    anim.keyGlow.forEach(g => { g.pos.forEach((p, i) => g.im.setColorAt(i, hue(p - t * 1.5, .45))); g.im.instanceColor.needsUpdate = true; });
    anim.fans.forEach(f => { const c = hue(t + f.phase); f.ring.material.color.copy(c); f.bladeMat.emissive.copy(c); f.blades.rotation.z -= dt * 18; });
    anim.glows.forEach(g => { const c = hue(t + g.phase, g.light); if (g.sat !== undefined) c.lerp(white, 1 - g.sat); g.mesh.material.color.copy(c); });
    anim.rgbLights.forEach(l => { l.light.color.copy(hue(t + l.phase)); l.light.intensity = l.base; });
  }

  function update(dt) {
    clock += dt;
    placeCamera(dt);
    lights(dt);
    // the 3D mouse follows the real one
    const k = Math.min(1, dt * 18), px = mouseNow.x;
    mouseNow.x += (mouseHome.x + look.x * .11 - mouseNow.x) * k; mouseNow.z += (mouseHome.z - look.y * .07 - mouseNow.z) * k;
    mouseNow.v += ((mouseNow.x - px) / Math.max(dt, 1e-3) - mouseNow.v) * Math.min(1, dt * 8);
    mouseNow.yaw += (Math.max(-.18, Math.min(.18, -mouseNow.v * .9)) - mouseNow.yaw) * Math.min(1, dt * 6);
    mouse.position.set(mouseNow.x, .004, mouseNow.z); mouse.rotation.y = -.06 + mouseNow.yaw;
    mouse.userData.btnL.position.y = press ? -.0009 : 0;
    // screens switch on one after the other, the middle one first
    panels.forEach(p => {
      if (clock > .25 + Math.abs(p.i) * .35) p.on = Math.min(1, p.on + dt * 1.8);
      if (p.i) p.mat.color.setScalar(p.on); p.halo.material.opacity = p.on * (p.i ? .16 : .26);
    });
    screenLight.intensity = centre.on * 1.1;
    sideWait += dt; screens.tick(dt);
    if (sideWait >= 1) { sideWait = 0; screens.dirtyR = true; }          // the song moves on
    if (screens.dirtyL || screens.dirtyR) { const d = screens.sides(); if (d.l) panels[0].map.needsUpdate = true; if (d.r) panels[2].map.needsUpdate = true; }
  }
  function draw() { renderer.render(scene, camera); place(); }

  // ---- slower machines: fewer pixels first, then a still picture. The page never lags for the sake of the scene.
  let last = 0, spent = 0, frames = 0, frozen = still, skip = false;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const ms = now - last; last = now;
    if (ms <= 0) return;
    if (lean === 1 && leanTo === 1 && (skip = !skip)) { last -= ms; return; }      // reading the screen: half the frames are plenty
    update(Math.min(.05, ms / 1000)); draw();
    // judged on 1.5 s at a time; the first moments after start() do not count
    spent += ms; frames++;
    if (spent < 1500 || frames < 3) return;
    const avg = spent / frames; spent = frames = 0;
    if (lean !== leanTo) return;
    const calm = lean === 1 ? 2 : 1;
    if (avg > 110 * calm || (avg > 45 * calm && dpr <= .8)) { frozen = true; stop(); settle(); }
    else if (avg > 27 * calm && dpr > .8) { dpr = Math.max(.75, dpr * .75); resize(); }
  }
  function start() {
    if (raf) return;
    if (frozen) { settle(); return; }
    last = performance.now(); spent = -600; frames = 0; raf = requestAnimationFrame(loop);
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  /* one finished picture, without playing anything */
  function settle() {
    resize();
    view.yaw = view.tYaw; view.pitch = view.tPitch; view.dist = view.tDist;
    lean = leanTo;
    clock = Math.max(clock, 4); panels.forEach(p => { p.on = 1; });
    screens.dirtyL = screens.dirtyR = true; update(0); draw();
  }

  resize();
  if (still) settle(); else { view.dist = view.tDist * 1.35; update(0); renderer.compile(scene, camera); draw(); }
  await step("Ready", 1);

  const onLive = () => { if (!raf && frozen) { update(0); draw(); } };
  const pulse = setInterval(() => { if (screens.dirtyR) onLive(); }, 1000);

  return {
    start, stop, settle,
    resize: () => { resize(); if (!raf) { update(0); draw(); } },
    /* pointer over the page, -1..1 on both axes, y up */
    point: (x, y) => { look.set(x, y); },
    press: v => { press = v; },
    /* lean in on the middle screen, or sit back */
    focus: v => { leanTo = v ? 1 : 0; if (v) { view.tYaw = 0; view.tPitch = .13; } if (!raf) settle(); },
    get leaning() { return lean; },
    /* the arrival: from further back and to the side, screens off */
    replay: () => { if (frozen) return; lean = leanTo = 0; view.yaw = .5; view.pitch = .32; view.dist = view.tDist * 1.5; view.tYaw = 0; view.tPitch = .13; clock = .001; panels.forEach(p => { p.on = 0; }); },
    get power() { return centre.on; },
    drag: (dx, dy) => {
      view.tYaw = Math.max(-.62, Math.min(.62, view.tYaw - dx * .004)); view.tPitch = Math.max(.02, Math.min(.6, view.tPitch + dy * .003));
      if (!raf) { update(0); draw(); }
    },
    recentre: () => { view.tYaw = 0; view.tPitch = .13; if (!raf) { update(0); draw(); } },
    advance: dt => { update(dt); draw(); },       // used by the tests
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, textures: renderer.info.memory.textures, dpr, frozen }),
    dispose: () => { stop(); clearInterval(pulse); renderer.dispose(); }
  };
}
