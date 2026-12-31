// The film on the digital forensics chapter page. A device keeps four original
// records under lock, checks a copy of each, and sends one alert to a screen.
// Everything is a function of the film's time.
import {
  AmbientLight, CanvasTexture, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, QuadraticBezierCurve3, Quaternion,
  Scene, ShaderMaterial, ShadowMaterial, Shape, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector3, VSMShadowMap, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const STARTS = [0, 3.2, 6.2];
const DONE = 8.3; // the picture is complete and the takeaway appears
const TOTAL = 10;
const DEEP = "#220195", INDIGO = "#3a22c4";
const COUNT = 4, ODD = 3; // the records, and the one with the unusual pattern
const PITCH = 0.58;

const V = (x, y, z) => new Vector3(x, y, z);
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const clamp = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, k) => a + (b - a) * k;
const over = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };

// ---- What is printed on the records, the alert and the display ----
function print(w, h, draw) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d"), w, h);
  const map = new CanvasTexture(el);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
const bar = (c, x, y, w, h, r = h / 2) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
// What each record is, as a name and a picture.
const NAMES = ["Chat", "Photo", "Place", "Login"];
const PICTURES = [
  (c) => { bar(c, 0, 4, 100, 70, 18); c.beginPath(); c.moveTo(20, 70); c.lineTo(20, 98); c.lineTo(50, 70); c.fill(); },
  (c, paper) => { bar(c, 0, 8, 100, 84, 14); c.fillStyle = paper; c.beginPath(); c.arc(28, 34, 10, 0, 7); c.fill(); c.beginPath(); c.moveTo(10, 82); c.lineTo(42, 50); c.lineTo(58, 64); c.lineTo(72, 46); c.lineTo(92, 82); c.fill(); },
  (c, paper) => { c.beginPath(); c.arc(50, 38, 36, Math.PI * 0.85, Math.PI * 0.15); c.lineTo(50, 100); c.fill(); c.fillStyle = paper; c.beginPath(); c.arc(50, 38, 14, 0, 7); c.fill(); },
  (c) => { c.beginPath(); c.arc(50, 26, 24, 0, 7); c.fill(); c.beginPath(); c.arc(50, 100, 44, Math.PI, 0); c.fill(); },
];
// Its activity as one line, calm in all but the unusual one.
const activity = (i, u) => (i === ODD ? [0, 0.06, -0.05, 0.95, -0.75, 0.6, -0.08, 0.04, 0] : [0, 0.13, -0.1, 0.12, -0.13, 0.1, -0.12, 0.09, 0])[Math.round(u * 8)];
const record = (i, { paper, ink, line }) => print(320, 440, (c, w, h) => {
  c.fillStyle = paper;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2 - 58, 34);
  c.scale(1.16, 1.16);
  c.fillStyle = ink;
  PICTURES[i](c, paper);
  c.restore();
  c.fillStyle = ink;
  c.textAlign = "center";
  write(c, NAMES[i], w / 2, 218, 100);
  c.strokeStyle = line;
  c.lineWidth = 17;
  c.lineJoin = c.lineCap = "round";
  c.beginPath();
  range(9, (n) => c.lineTo(34 + (n * (w - 68)) / 8, 346 - 66 * activity(i, n / 8)));
  c.stroke();
});
function flag(c, x, y, size) {
  c.lineWidth = size * 0.1;
  c.lineCap = c.lineJoin = "round";
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, y + size);
  c.stroke();
  c.beginPath();
  c.moveTo(x, y + size * 0.06);
  c.lineTo(x + size * 0.68, y + size * 0.3);
  c.lineTo(x, y + size * 0.56);
  c.fill();
}
function write(c, text, x, y, size) {
  c.font = `700 ${size}px ${getComputedStyle(document.body).fontFamily}`;
  c.textBaseline = "middle";
  c.fillText(text, x, y);
}
const alertCard = () => print(512, 256, (c, w, h) => {
  c.fillStyle = INDIGO;
  c.fillRect(0, 0, w, h);
  c.fillStyle = c.strokeStyle = "#fff";
  flag(c, 62, 68, 120);
  write(c, "Alert", 184, 134, 112);
});
const modelTile = () => print(320, 320, (c, w, h) => {
  c.fillStyle = "#2b2650";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#fff";
  c.textAlign = "center";
  write(c, "AI", w / 2, h / 2 + 8, 170);
});
// The screen before the alert, and with it.
const idle = () => print(1024, 600, (c, w, h) => {
  c.fillStyle = "#1e1652";
  c.fillRect(0, 0, w, h);
});
const waiting = () => print(1024, 600, (c, w, h) => {
  c.fillStyle = "#eef0fc";
  c.fillRect(0, 0, w, h);
  c.fillStyle = "#fff";
  bar(c, 90, 110, 844, 380, 40);
  c.fillStyle = INDIGO;
  bar(c, 150, 175, 250, 250, 36);
  c.fillStyle = c.strokeStyle = "#fff";
  flag(c, 234, 226, 150);
  c.fillStyle = "#1e1652";
  write(c, "Alert", 460, 246, 130);
  c.fillStyle = "#b9bdde";
  bar(c, 464, 344, 380, 30);
  bar(c, 464, 398, 260, 30);
});

// ---- The two objects. One unit is about ten centimetres, and the desk is at 0. ----
const paints = {};
const solid = (color, roughness = 0.5, metalness = 0) => (paints[[color, roughness, metalness]] ??= new MeshStandardMaterial({ color, roughness, metalness }));
const white = () => solid("#d6dae4", 0.42), metal = () => solid("#b7bdc9", 0.28, 0.75), dark = () => solid("#262a3a", 0.5), deep = () => solid(DEEP, 0.4);
const block = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 4, r);
const rod = (r, h) => new CylinderGeometry(r, r, h, 36);
const add = (parent, geometry, material, x = 0, y = 0, z = 0, shadow = true) => {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = shadow;
  parent.add(m);
  return m;
};
// Lying forward, as a round part on a front does.
const facing = (m) => { m.rotation.x = Math.PI / 2; return m; };

const CASE = { x: -0.42, y: 0.56, z: -0.52 };
const DESK = { y: 0.67, z: 0.48, tilt: -0.85 };

function device() {
  const root = new Group(), M = metal(), W = white();
  add(root, block(3.3, 0.08, 2, 0.03), deep(), 0, 0.04, 0);
  add(root, block(3.46, 0.28, 2.16, 0.1), W, 0, 0.2, 0);
  facing(add(root, rod(0.045, 0.02), deep(), 1.5, 0.245, 1.08));

  // The glass case for the originals.
  add(root, block(2.5, 0.2, 0.52, 0.03), W, CASE.x, 0.43, CASE.z);
  add(root, block(2.52, 0.035, 0.54, 0.012), deep(), CASE.x, 0.535, CASE.z);
  [-1.225, 1.225].forEach((x) => [-0.23, 0.23].forEach((z) => add(root, block(0.03, 0.9, 0.03, 0.01), M, CASE.x + x, 0.99, CASE.z + z)));
  [-0.23, 0.23].forEach((z) => add(root, block(2.48, 0.026, 0.026, 0.01), M, CASE.x, 1.435, CASE.z + z));

  // The sloping desk for the copies.
  const side = new Shape([[0, 0], [0.7, 0], [0.7, 0.03], [0.05, 0.6], [0, 0.6]].map(([x, y]) => ({ x, y })));
  const wedge = add(root, new ExtrudeGeometry(side, { depth: 3.16, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3 }), W, 1.58, 0.32, 0.12);
  wedge.rotation.y = -Math.PI / 2;
  const desk = new Group();
  desk.position.set(0, DESK.y, DESK.z);
  desk.rotation.x = DESK.tilt;
  root.add(desk);
  add(desk, block(3.14, 0.82, 0.03, 0.012), solid("#8b92ab", 0.65), 0, 0, 0.012);
  return { root, desk };
}

// The lock beside the case. Its bow drops when the originals are in.
function padlock() {
  const root = new Group();
  add(root, block(0.3, 0.25, 0.12, 0.035), deep(), 0, 0, 0, false);
  const bow = add(root, new TorusGeometry(0.095, 0.024, 14, 40, Math.PI), metal(), 0, 0.12, 0, false);
  add(root, block(0.035, 0.09, 0.01, 0.004), solid("#ffffff", 0.4), 0, -0.01, 0.061, false);
  root.position.set(CASE.x + 1.35, 1.12, CASE.z + 0.27);
  return { root, bow };
}

function display() {
  const root = new Group(), M = metal();
  add(root, block(0.95, 0.05, 0.6, 0.02), white(), 0, 0.03, 0);
  add(root, block(0.17, 0.72, 0.06, 0.025), M, 0, 0.4, -0.12);
  add(root, block(2.12, 1.3, 0.075, 0.035), white(), 0, 1.12, -0.03);
  add(root, block(2.05, 1.23, 0.02, 0.008), dark(), 0, 1.12, 0.01);
  return root;
}

// Parts that never move and share a material become one, which is far less to draw.
function join(root, moving) {
  root.updateMatrixWorld(true);
  const back = root.matrixWorld.clone().invert(), groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh || moving.includes(o)) return;
    const key = o.material.uuid + o.castShadow;
    groups.set(key, [...(groups.get(key) ?? []), o]);
  });
  groups.forEach((parts) => {
    if (parts.length < 2) return;
    const shapes = parts.map((o) => (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new Matrix4().multiplyMatrices(back, o.matrixWorld)));
    const whole = new Mesh(mergeGeometries(shapes), parts[0].material);
    whole.castShadow = whole.receiveShadow = parts[0].castShadow;
    parts.forEach((o) => o.removeFromParent());
    root.add(whole);
  });
}

// ---- The fixed camera, for wide and for upright stages ----
const SHOTS = {
  wide: { x: 1.62, y: 0.76, z: 0, w: 7.35, h: 4.3, screen: V(4.75, 0, -1.7), size: 0.86, turn: -0.42, rise: 1.1, bend: 0.1, stop: 0.72, tag: 0 },
  narrow: { x: 0.18, y: 0.95, z: -1.3, w: 4.8, h: 5.7, screen: V(2.75, 0, -5.7), size: 0.92, turn: -0.2, rise: 0.5, bend: 1.9, stop: 0.78, tag: 0.2 },
};
const FROM = V(-0.3, 0.56, 1).normalize();

export function start(root, steps) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const stage = find("stage"), toggle = find("toggle");
  const labels = Object.fromEntries([...stage.querySelectorAll("[data-label]")].map((el) => [el.dataset.label, el]));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setClearColor("#ffffff");
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.shadowMap.autoUpdate = false; // what casts a shadow never moves
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.prepend(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(20, 1, 1, 60);
  const studio = new PMREMGenerator(renderer);
  scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  studio.dispose();
  // Three lamps close together give one soft shadow.
  scene.add(new AmbientLight("#ffffff", 0.5));
  [[-3, 7.4, 4], [-2.1, 7.8, 4.2], [-3.7, 7, 3.6]].forEach(([x, y, z]) => {
    const lamp = new DirectionalLight("#ffffff", 0.56);
    lamp.position.set(x + 1, y, z - 1);
    lamp.target.position.set(1, 0, -1);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1536, 1536);
    lamp.shadow.radius = 11;
    lamp.shadow.blurSamples = 25;
    lamp.shadow.bias = -0.0004;
    lamp.shadow.normalBias = 0.03;
    Object.assign(lamp.shadow.camera, { left: -5.5, right: 5.5, top: 5.5, bottom: -5.5, near: 1, far: 20 });
    scene.add(lamp, lamp.target);
  });
  const floor = new Mesh(new PlaneGeometry(50, 50), new ShadowMaterial({ color: "#1b1650", opacity: 0.15 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const { root: station, desk } = device();
  scene.add(station);
  join(station, []);
  const { root: lock, bow } = padlock();
  scene.add(lock);
  const monitor = display();
  scene.add(monitor);
  join(monitor, []);
  const clear = (map, extra) => new MeshBasicMaterial({ map, transparent: true, ...extra });
  const face = (map, z) => { const m = new Mesh(new PlaneGeometry(1.98, 1.16), clear(map)); m.position.set(0, 1.12, z); monitor.add(m); return m; };
  face(idle(), 0.0215);
  const screen = face(waiting(), 0.0225);

  // The originals in the case, a copy of each, and the unusual one lit.
  const slab = block(0.5, 0.7, 0.03, 0.01), sheet = new PlaneGeometry(0.47, 0.67);
  const card = (body, map) => {
    const g = new Group(), base = new Mesh(slab, new MeshStandardMaterial({ color: body, roughness: 0.4, transparent: true }));
    const front = new Mesh(sheet, clear(map));
    front.position.z = 0.0165;
    g.add(base, front);
    scene.add(g);
    return { g, base, front, fade(k) { g.visible = k > 0; base.material.opacity = front.material.opacity = k; } };
  };
  const originals = range(COUNT, (i) => card("#a9afd0", record(i, { paper: "#ffffff", ink: DEEP, line: DEEP })));
  const copies = range(COUNT, (i) => card("#c9cdfb", record(i, { paper: "#e4e6ff", ink: "#6a6fd0", line: "#6a6fd0" })));
  const lit = card(INDIGO, record(ODD, { paper: INDIGO, ink: "#ffffff", line: "#ffffff" }));
  const home = (i) => V(CASE.x + (i - 1.5) * PITCH, CASE.y + 0.36, CASE.z);
  const upright = new Quaternion(), lying = new Quaternion().setFromAxisAngle(V(1, 0, 0), DESK.tilt);
  desk.updateWorldMatrix(true, false);
  const spread = (i, lift = 0) => desk.localToWorld(V(CASE.x + (i - 1.5) * PITCH, 0, 0.045 + lift));

  // The glass and its lid.
  const glass = new MeshStandardMaterial({ color: "#dfe3ff", roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.14, depthWrite: false });
  const pane = (w, h, x, y, z, turn) => { const m = new Mesh(new PlaneGeometry(w, h), glass); m.position.set(x, y, z); if (turn) m.rotation[turn] = Math.PI / 2; m.renderOrder = 3; scene.add(m); };
  pane(2.44, 0.88, CASE.x, 0.99, CASE.z + 0.23);
  pane(0.46, 0.88, CASE.x + 1.225, 0.99, CASE.z, "y");
  const lid = add(scene, block(2.5, 0.04, 0.52, 0.014), deep(), CASE.x, 1.465, CASE.z, false);

  // The model, and the frame it moves from copy to copy.
  const tile = add(desk, block(0.6, 0.6, 0.06, 0.03), solid("#2b2650", 0.4).clone(), 1.17, 0, 0.05, false);
  const letters = new Mesh(new PlaneGeometry(0.5, 0.5), clear(modelTile()));
  letters.position.set(1.17, 0, 0.0815);
  desk.add(letters);
  const outline = new Shape(), hole = new Shape();
  [[outline, 0.31, 0.41], [hole, 0.265, 0.365]].forEach(([s, x, y]) => s.moveTo(-x, -y).lineTo(x, -y).lineTo(x, y).lineTo(-x, y).lineTo(-x, -y));
  outline.holes.push(hole);
  const frameBox = new Mesh(new ExtrudeGeometry(outline, { depth: 0.03, bevelEnabled: false }), new MeshBasicMaterial({ color: INDIGO, transparent: true }));
  frameBox.position.z = 0.07;
  desk.add(frameBox);

  // The alert, and the thin line it leaves behind.
  const note = new Group(), noteBody = new Mesh(block(0.66, 0.34, 0.05, 0.022), new MeshStandardMaterial({ color: INDIGO, roughness: 0.4 }));
  const noteFace = new Mesh(new PlaneGeometry(0.62, 0.31), clear(alertCard()));
  noteFace.position.z = 0.0262;
  note.add(noteBody, noteFace);
  scene.add(note);
  const trail = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { on: { value: 0 }, tint: { value: new Color("#7d79e6") } },
    vertexShader: "varying float u; void main() { u = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "uniform float on; uniform vec3 tint; varying float u; void main() { if (u > on || fract(u * 26.) > .5) discard; gl_FragColor = vec4(tint, .9); \n#include <colorspace_fragment>\n }",
  });
  const path = new Mesh(undefined, trail);
  scene.add(path);

  let W = 1, H = 1, shot, way, time = calm ? TOTAL : 0, playing = false, visible = false, started = false, frame = null, last = 0;
  const ended = () => time >= TOTAL;
  const stepAt = (t) => STARTS.filter((from) => t >= from).length - 1;
  // Puts a label at a point of the scene. ax and ay say which part of it stands there.
  function label(name, at, ax, ay, shown) {
    const el = labels[name], p = at.clone().project(camera);
    el.style.opacity = shown;
    const x = Math.min(W - el.offsetWidth, Math.max(0, (p.x * 0.5 + 0.5) * W - ax * el.offsetWidth));
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round((0.5 - p.y * 0.5) * H - ay * el.offsetHeight)}px)`;
  }

  // ---- One moment of the film ----
  function paint() {
    const t = time;
    // Capture. The records drop in, the case is locked, and copies come out.
    originals.forEach(({ g, fade }, i) => {
      const from = 0.1 + i * 0.13, k = over(t, from, from + 0.7);
      g.position.copy(home(i)).add(V(0, 1.1 * (1 - k), 0));
      fade(over(t, from, from + 0.25));
    });
    const open = -1.45 * (1 - over(t, 1.2, 1.5)); // the lid turns on its back edge
    lid.position.set(CASE.x, 1.465 - 0.26 * Math.sin(open), CASE.z - 0.26 + 0.26 * Math.cos(open));
    lid.rotation.x = open;
    bow.position.y = mix(0.2, 0.12, over(t, 1.5, 1.7));
    // Analyse. The frame stops at each copy, and the last one stands out.
    const found = over(t, 4.95, 5.35);
    copies.forEach(({ g, fade }, i) => {
      const from = 1.85 + i * 0.06, k = over(t, from, from + 0.62);
      g.position.lerpVectors(home(i), spread(i), k);
      g.position.add(V(0, 0.4, 0.24).multiplyScalar(Math.sin(k * Math.PI)));
      g.quaternion.slerpQuaternions(upright, lying, k);
      fade(over(t, from, from + 0.25) * (1 - 0.4 * found));
    });
    const at = [1, 2, 3].reduce((sum, i) => sum + over(t, 3.35 + i * 0.4, 3.57 + i * 0.4), 0);
    frameBox.position.x = CASE.x + (at - 1.5) * PITCH;
    frameBox.material.opacity = over(t, 3.2, 3.4) * (1 - found);
    frameBox.visible = frameBox.material.opacity > 0;
    tile.material.color.set("#2b2650").lerp(new Color(INDIGO), over(t, 3.2, 3.4) * (1 - over(t, 5.8, 6.2)));
    lit.g.position.copy(spread(ODD, 0.004 + 0.06 * found));
    lit.g.quaternion.copy(lying);
    lit.g.scale.setScalar(1 + 0.08 * found);
    lit.fade(found);
    // Notify. A small alert leaves the copy and reaches the display.
    const born = over(t, 6.2, 6.5), go = over(t, 6.5, 7.6), read = over(t, 7.45, 7.9);
    note.visible = born > 0 && read < 1;
    note.position.copy(way.getPoint(go));
    note.scale.setScalar(Math.max(0.001, born * mix(0.85, 1, go)));
    note.quaternion.slerpQuaternions(camera.quaternion, monitor.quaternion, go);
    note.children.forEach((m) => { m.material.transparent = true; m.material.opacity = 1 - read; });
    trail.uniforms.on.value = Math.min(go - 0.05, shot.stop);
    screen.material.opacity = read;
    renderer.render(scene, camera);
    // One line above the case, one below the device and one above the screen.
    const above = V(CASE.x - 1.25, 1.485, CASE.z - 0.26), below = V(-1.62, 0, 1.08), top = monitor.localToWorld(V(0, 1.77, 0));
    const during = (a, b) => over(t, a, a + 0.25) * (1 - over(t, b - 0.2, b));
    label("locked", above, shot.tag, 1.9, during(1.55, 6.2));
    label("stays", above, shot.tag, 1.9, over(t, 6.2, 6.45));
    label("records", below, 0, -0.1, during(0.4, 2.1));
    label("copies", below, 0, -0.1, during(2.2, 3.2));
    label("checks", below, 0, -0.1, during(3.2, 4.95));
    label("unusual", below, 0, -0.1, during(4.95, 6.2));
    label("screen", top, 0.5, 1.25, 1 - over(t, 7.3, 7.5));
    label("review", top, 0.5, 1.25, over(t, 7.6, 7.9));
    steps.show(stepAt(t));
    steps.reveal(t >= DONE);
  }

  // ---- Clock. It runs only while the film plays in view. ----
  function run(now) {
    frame = null;
    if (!playing || !visible) return;
    time = Math.min(TOTAL, time + Math.min(0.1, Math.max(0, now - last) / 1000));
    last = now;
    if (ended()) setPlaying(false);
    else frame = requestAnimationFrame(run);
    paint();
  }
  function wake() {
    if (frame !== null || !playing || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(run);
  }
  function setPlaying(on) {
    playing = on;
    steps.button(on ? "pause" : ended() ? "again" : "play");
    wake();
  }
  // A chosen step shows its last frame, and Play goes on from there.
  function goTo(i) {
    started = true;
    time = i + 1 < STARTS.length ? STARTS[i + 1] - 0.4 : TOTAL;
    setPlaying(false);
    paint();
  }
  steps.ticks.forEach((tick, i) => tick.addEventListener("click", () => goTo(i)));
  toggle.addEventListener("click", () => {
    started = true;
    if (calm) return goTo(ended() ? 0 : stepAt(time) + 1);
    if (!playing && ended()) time = 0;
    setPlaying(!playing);
    paint();
  });

  // ---- Fitting the stage ----
  function layout() {
    W = stage.clientWidth || 1;
    H = stage.clientHeight || 1;
    shot = W / H < 1.3 ? SHOTS.narrow : SHOTS.wide;
    monitor.position.copy(shot.screen);
    monitor.rotation.y = shot.turn;
    monitor.scale.setScalar(shot.size);
    monitor.updateMatrixWorld();
    camera.aspect = W / H;
    const high = Math.max(shot.h, shot.w / camera.aspect);
    const target = V(shot.x, shot.y, shot.z);
    camera.position.copy(target).addScaledVector(FROM, high / 2 / Math.tan((camera.fov * Math.PI) / 360));
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const from = spread(ODD, 0.2), to = monitor.localToWorld(V(0, 1.12, 0.06));
    way = new QuadraticBezierCurve3(from, from.clone().lerp(to, 0.45).add(V(shot.bend, shot.rise, 0)), to);
    path.geometry.dispose();
    path.geometry = new TubeGeometry(way, 90, 0.011, 8);
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    paint();
  }
  layout();
  setPlaying(false);
  document.fonts.ready.then(paint);
  new ResizeObserver(() => { if (stage.clientWidth !== W || stage.clientHeight !== H) layout(); }).observe(stage);
  // Plays once by itself when most of it is in view, and rests when out of view.
  new IntersectionObserver((entries) => {
    const seen = entries[entries.length - 1].intersectionRatio;
    visible = seen >= 0.2;
    if (seen >= 0.6 && !started && !calm) {
      started = true;
      setPlaying(true);
    }
    wake();
  }, { threshold: [0, 0.2, 0.6] }).observe(stage);
}
