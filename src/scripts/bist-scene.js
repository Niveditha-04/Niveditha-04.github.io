// The film on the VLSI page. It draws the self test that bist-circuit.js
// calculates, and every moment depends only on the time.
import {
  AmbientLight, BoxGeometry, BufferAttribute, CanvasTexture, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, PerspectiveCamera, PlaneGeometry, SRGBColorSpace, Scene,
  ShadowMaterial, Shape, SphereGeometry, VSMShadowMap, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { BLOCKS, CONTROLLER, FAULT, GATE, GATES, INPUTS, LAST, MIX, OUTPUTS, PLACES, ROUTES, WIRE, bitLane, lane, runTest, toBits } from "./bist-circuit.js";

const INK = "#201d33", ONE = "#6c5fc7", ZERO = "#c3bbe9", IDLE = "#c9c8d1", FAULTY = "#e9910c", CONTROL = "#8d8b96", BODY = "#3b3654", PLATE = "#e9e6f4";
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const over = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = (x, y, z) => new Vector3(x, y, z);

// ---- The timetable. Every pattern of both runs has its own time. ----
const STARTS = [0, 8, 19.2, 31.4, 36.6];
const DONE = 57.2, TOTAL = 60;
const REST = [7.9, 19.1, 31.3, 36.5, TOTAL];
const runs = [
  { rows: [[1, 3, 1.8, 2], [4, 4, 9, 4], [5, 6, 13, 2.8], [7, 8, 20.2, 1.8], [9, 31, 23.8, 0.29]], compare: 32.6, verdict: 35 },
  { rows: [[1, 5, 39.2, 0.5], [6, 6, 41.7, 4], [7, 31, 47.2, 0.29]], compare: 54.6, verdict: 56.6 },
];
const BEATS = runs.flatMap(({ rows }, faulty) => rows.flatMap(([a, b, from, long]) => Array.from({ length: b - a + 1 }, (_, i) => ({ faulty: !!faulty, n: a + i, from: from + i * long, long: long }))));
const SWITCH = 37; // the healthy run is over and the wire gets stuck

const SAY = [
  [0.2, "A chip can carry its own tester."], [1.9, "These five bits are one test pattern."], [3.7, "Every step, each bit moves one place on."],
  [5.7, "Bits 3 and 7 mix into the new first bit."],
  [8.2, "The pattern reaches the circuit."], [9.6, "Dark wires carry a 1, pale wires a 0."], [11.3, "A gate gives 0 only when both its inputs are 1."],
  [14.4, "The next patterns go the same way."], [17.2, "Two bits come out each time, on wires 22 and 23."],
  [19.4, "Both bits enter the signature register."], [22, "It moves its bits on and mixes in the new ones."], [24, "The rest of the 31 patterns follow."],
  [30.7, "These 8 bits are the signature."], [31.6, "Now compare them with the stored signature."], [35, "All eight bits match, so the circuit passes."],
  [37, "Now a wire breaks. Wire 10 always carries a 1."], [39.2, "The same patterns run again."], [41.7, "Pattern 6 needs a 0 on wire 10, but it stays 1."],
  [45.2, "So output 22 comes out wrong."], [47.3, "Wrong bits mix into the signature."], [54.6, "Compare the 8 bits again."], [56.6, "Three bits differ, so the circuit fails."],
];
const SLIDE = 0.65; // how long the bits of the register take to move one place on

// What is true at one moment. done is the number of finished patterns.
function stateAt(t) {
  const faulty = t >= SWITCH, run = runs[+faulty];
  const beat = BEATS.findLast((b) => b.faulty === faulty && b.from <= t);
  const n = beat?.n ?? 0, slides = !faulty && (n === 2 || n === 3), wait = slides ? SLIDE : 0;
  const phase = beat ? clamp((t - beat.from - wait) / (beat.long * 0.92 - wait)) : 0;
  const done = phase >= 0.97 ? n : Math.max(0, n - 1);
  return { faulty, n, phase, slow: beat?.long >= 1.8, slide: slides ? over(t, beat.from, beat.from + SLIDE) : 1, done, compared: clamp(Math.floor((t - run.compare) / 0.22) + 1, 0, 8), verdict: done === LAST && t >= run.verdict };
}

// When the value of a wire sets off and arrives, as parts of one pattern.
const WHEN = { p: [0.06, 0.16], 1: [0.18, 0.36], 2: [0.18, 0.42], 3: [0.18, 0.36], 6: [0.18, 0.36], 7: [0.18, 0.42], 10: [0.42, 0.52], 11: [0.42, 0.52], 16: [0.58, 0.68], 19: [0.58, 0.68], 22: [0.74, 0.94], 23: [0.74, 0.94] };

// ---- The camera stops. Each is the part of the board that has to be seen. ----
const SHOTS = {
  all: [-8.2, 9.1, -4.9, 2.9], pattern: [-8.1, -2.4, -2.75, 2.6], circuit: [-3.2, 3.4, -2.75, 2.75], signature: [1.6, 7.4, -2.9, 3.3],
  compare: [4.2, 9.1, -2.9, 3.3], end: [-3.2, 9.1, -3, 3.3],
};
const MOVES = [[0, "all"], [1, "pattern"], [8, "circuit"], [19.2, "signature"], [31.5, "compare"], [37, "circuit"], [45.8, "end"]];
const TILT = 0.98; // how far the camera looks down

function digit(text, color) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = 128;
  g.font = `700 96px ${getComputedStyle(document.body).fontFamily}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(text, 64, 70);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}
function word(text) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = 256;
  c.height = 96;
  g.font = `600 70px ${getComputedStyle(document.body).fontFamily}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#ffffff";
  g.fillText(text, 128, 52);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// A wire shows its old value ahead of the front and its new one behind it.
function wireMaterial(dashed) {
  const uniforms = { was: { value: new Color(IDLE) }, now: { value: new Color(IDLE) }, front: { value: 2 }, pulse: { value: 0 } };
  const m = new MeshStandardMaterial({ color: "#ffffff", roughness: 0.42, metalness: 0.15 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `attribute float along; varying float vAlong;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvAlong = along;");
    shader.fragmentShader = `uniform vec3 was; uniform vec3 now; uniform float front; uniform float pulse; varying float vAlong;\n${shader.fragmentShader}`
      .replace("#include <color_fragment>", `${dashed ? "if (fract(vAlong * 3.2) > 0.58) discard;" : ""}\ndiffuseColor.rgb = vAlong <= front ? now : was;\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03, 0.02, 0.12), pulse * step(vAlong, front) * smoothstep(0.45, 0.0, front - vAlong));`);
  };
  m.customProgramCacheKey = () => (dashed ? "dashed" : "wire");
  return { m, uniforms };
}
function wireGeometry({ runs: pieces, vias }) {
  const parts = pieces.map(({ level, a, b, d, long }) => {
    const acrossU = Math.abs(b[0] - a[0]) > 1e-6, g = new BoxGeometry(acrossU ? long + WIRE : WIRE, WIRE, acrossU ? WIRE : long + WIRE);
    const p = g.attributes.position, sign = acrossU ? Math.sign(b[0] - a[0]) : Math.sign(b[1] - a[1]);
    g.setAttribute("along", new BufferAttribute(new Float32Array(p.count).map((_, i) => d + clamp((acrossU ? p.getX(i) : p.getZ(i)) * sign + long / 2, 0, long)), 1));
    return g.translate((a[0] + b[0]) / 2, level, (a[1] + b[1]) / 2);
  });
  vias.forEach(({ at, low, high, d }) => {
    const g = new CylinderGeometry(0.065, 0.065, high - low + WIRE * 1.3, 18);
    g.setAttribute("along", new BufferAttribute(new Float32Array(g.attributes.position.count).fill(d), 1));
    parts.push(g.translate(at[0], (low + high) / 2, at[1]));
  });
  return mergeGeometries(parts);
}

export function start(root, steps, board) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const stage = find("stage"), layer = find("labels"), toggle = find("toggle"), cube = find("cube"), reset = find("reset");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setClearColor("#ffffff");
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.shadowMap.autoUpdate = false; // nothing on the board moves
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.prepend(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(12, 1, 1, 200);
  const studio = new PMREMGenerator(renderer);
  scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;
  studio.dispose();
  scene.add(new AmbientLight("#ffffff", 0.55));
  const lamp = new DirectionalLight("#ffffff", 1.45);
  lamp.position.set(-5, 14, 5);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.radius = 5;
  lamp.shadow.blurSamples = 16;
  lamp.shadow.bias = -0.0005;
  lamp.shadow.normalBias = 0.03;
  Object.assign(lamp.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 30 });
  scene.add(lamp);
  const floor = new Mesh(new PlaneGeometry(60, 60), new ShadowMaterial({ color: "#1d1838", opacity: 0.16 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.14;
  floor.receiveShadow = true;
  scene.add(floor);

  // Solids live in the board's own directions. On an upright stage the board
  // is laid along the screen, so the signal runs from top to bottom.
  const model = new Group(), marks = [];
  model.matrixAutoUpdate = false;
  scene.add(model);
  const solid = (color, roughness = 0.5) => new MeshStandardMaterial({ color, roughness, metalness: 0.08 });
  const put = (geometry, material, u, v, y) => {
    const m = new Mesh(geometry, material);
    m.position.set(u, y, v);
    m.castShadow = m.receiveShadow = true;
    model.add(m);
    return m;
  };
  const box = (u, v, along, across, y, tall, color, round = 0.05) => put(new RoundedBoxGeometry(along, tall, across, 3, round), typeof color === "string" ? solid(color) : color, u, v, y + tall / 2);
  const mark = (map, size, u, v, y, down = 0) => { // down moves it toward the reader
    const m = new Mesh(new PlaneGeometry(...size), new MeshBasicMaterial({ map, transparent: true }));
    m.rotation.x = -Math.PI / 2;
    marks.push({ m, u, v, y, down });
    scene.add(m);
    return m;
  };

  // One register cell, its bit on top.
  const digits = { light: [0, 1].map((b) => digit(b, "#ffffff")), dark: [0, 1].map((b) => digit(b, INK)) };
  const cell = (u, v, along, across) => {
    const body = box(u, v, along, across, 0.06, 0.38, IDLE), face = mark(digits.dark[0], [0.42, 0.42], u, v, 0.445);
    return (bit, wrong = false, lift = 0) => {
      body.position.y = 0.25 + lift;
      face.position.y = 0.445 + lift;
      face.visible = bit != null;
      body.material.color.set(bit == null ? IDLE : wrong ? FAULTY : bit ? ONE : ZERO);
      if (bit != null) face.material.map = digits[bit && !wrong ? "light" : "dark"][bit];
    };
  };
  const tray = (u, v0, v1, along) => box(u, (v0 + v1) / 2, along, v1 - v0, -0.12, 0.18, "#c9c6d8");

  // The pattern register, with its chain and its exclusive or gate.
  tray(BLOCKS.pattern, -2.7, 2.55, 1.05);
  const pattern = INPUTS.map((_, i) => cell(BLOCKS.pattern, lane(i), 0.84, 0.84));
  // The same bits while they move one place on.
  const movers = INPUTS.map(() => {
    const body = box(0, 0, 0.62, 0.62, 0, 0.24, IDLE), face = new Mesh(new PlaneGeometry(0.4, 0.4), new MeshBasicMaterial({ map: digits.dark[0], transparent: true }));
    body.castShadow = false;
    face.rotation.x = -Math.PI / 2;
    scene.add(face);
    return (shown, bit, u, v) => {
      body.visible = face.visible = shown;
      if (!shown) return;
      body.position.set(u, 0.58, v);
      face.position.copy(P(u, v, 0.706));
      body.material.color.set(bit ? ONE : ZERO);
      face.material.map = digits[bit ? "light" : "dark"][bit];
    };
  });
  const link = solid("#a9a5bd", 0.4);
  INPUTS.slice(1).forEach((_, i) => box(BLOCKS.pattern, lane(i) + 0.5, 0.1, 0.18, 0.2, 0.08, link, 0.02));
  put(new CylinderGeometry(MIX.half, MIX.half, 0.42, 40), solid(BODY), MIX.u, MIX.v, 0.27);
  [[0.3, 0.05], [0.05, 0.3]].forEach(([a, b]) => { const m = new Mesh(new BoxGeometry(a, 0.02, b), new MeshBasicMaterial({ color: "#ffffff" })); m.position.set(MIX.u, 0.49, MIX.v); model.add(m); });

  // The switch that lets test patterns in, beside the chip's own inputs, which wait.
  const wedge = new Shape();
  wedge.moveTo(-2.75, -0.35).lineTo(2.75, -0.35).lineTo(2.35, 0.35).lineTo(-2.35, 0.35).closePath();
  const slab = new ExtrudeGeometry(wedge, { depth: 0.34, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 });
  slab.applyMatrix4(new Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1));
  put(slab, solid("#b9b5cb"), BLOCKS.mux, 0, 0.08);
  INPUTS.forEach((_, i) => { box(BLOCKS.mux - 0.62, lane(i) + 0.4, 0.5, WIRE * 0.8, 0.22, WIRE * 0.8, solid("#cfcdd6"), 0.02); });

  // The circuit on its own plate, six NAND gates and nothing else.
  box(0.1, 0, 5.3, 5, -0.12, 0.16, PLATE, 0.06);
  box(0.1, 0, 5.44, 5.14, -0.14, 0.1, "#b4afd0", 0.04);
  const shape = new Shape();
  const long = 0.5, half = GATE.half;
  shape.moveTo(-GATE.back, -half).lineTo(long - half - 0.13, -half).absarc(long - half - 0.13, 0, half, -Math.PI / 2, Math.PI / 2).lineTo(-GATE.back, half).closePath();
  const gateSolid = new ExtrudeGeometry(shape, { depth: 0.34, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3, curveSegments: 28 });
  gateSolid.rotateX(Math.PI / 2).translate(0, 0.42, 0);
  const metal = new MeshStandardMaterial({ color: "#d6d3e2", roughness: 0.28, metalness: 0.75 }), nand = word("NAND"), gates = {}, names = [];
  Object.entries(PLACES).forEach(([name, [u, v]]) => {
    const material = solid(BODY, 0.42);
    put(gateSolid, material, u, v, 0);
    put(new SphereGeometry(0.085, 24, 16), material, u + GATE.front - 0.1, v, 0.26);
    // A metal sleeve where each wire meets the gate.
    [[u - GATE.back - 0.03, v - 0.25], [u - GATE.back - 0.03, v + 0.25], [u + GATE.front + 0.02, v]].forEach(([a, b]) => box(a, b, 0.12, 0.15, 0.185, 0.15, metal, 0.03));
    gates[name] = material;
    names.push(mark(nand, [0.56, 0.21], u - 0.06, v, 0.452, -0.09), mark(word(name), [0.5, 0.1875], u - 0.06, v, 0.452, 0.11));
  });

  // The signature register, the stored signature, and the comparator between them.
  const bits = [7, 6, 5, 4, 3, 2, 1, 0];
  tray(BLOCKS.signature, -2.7, 2.55, 0.7);
  tray(BLOCKS.rom, -2.7, 2.55, 0.7);
  const signature = bits.map((bit) => cell(BLOCKS.signature, bitLane(bit), 0.52, 0.5));
  const stored = bits.map((bit) => cell(BLOCKS.rom, bitLane(bit), 0.52, 0.5));
  bits.slice(1).forEach((bit) => box(BLOCKS.signature, bitLane(bit) - 0.31, 0.09, 0.14, 0.2, 0.07, link, 0.02));
  box(BLOCKS.comparator, 0, 0.66, 5.1, -0.12, 0.42, BODY, 0.06);
  const same = bits.map((bit) => put(new RoundedBoxGeometry(0.34, 0.12, 0.34, 3, 0.05), solid(IDLE), BLOCKS.comparator, bitLane(bit), 0.34));
  const signs = [digit("=", "#ffffff"), digit("\u2260", INK)], verdicts = bits.map((bit) => mark(signs[0], [0.34, 0.34], BLOCKS.comparator, bitLane(bit), 0.47));
  box(BLOCKS.comparator, 2.68, 0.09, 0.4, 0.1, 0.08, link, 0.02);
  const light = put(new CylinderGeometry(0.27, 0.3, 0.3, 48), solid(IDLE, 0.3), BLOCKS.comparator, 3.02, 0.03);
  box(CONTROLLER.u, CONTROLLER.v, 1.9, 0.8, -0.12, 1.2, "#a5a3ad", 0.06);

  const lines = {};
  ROUTES.forEach((r) => {
    const { m, uniforms } = wireMaterial(r.kind === "control"), g = wireGeometry(r);
    const mesh = put(g, m, 0, 0, 0);
    mesh.castShadow = r.kind !== "control";
    const far = Math.max(...g.attributes.along.array);
    if (r.kind === "control") uniforms.now.value.set(CONTROL);
    lines[r.name] = (now, was = now, front = 1) => { uniforms.now.value.set(now); uniforms.was.value.set(was); uniforms.front.value = front * far + 0.001; uniforms.pulse.value = front > 0 && front < 1 ? 0.8 : 0; };
  });

  // ---- Labels, at one size on every stage. An earlier one wins the space. ----
  const tags = new Map();
  let taken = [];
  function label(key, text, point, shown, { cls = "", ax = 0.5, ay = 1, dx = 0, dy = 0, gap = 6 } = {}) {
    let el = tags.get(key);
    if (!el) { el = document.createElement("span"); tags.set(key, el); layer.append(el); }
    if (el.textContent !== text) el.textContent = text;
    el.className = `film-label ${cls}`;
    const p = point.clone().project(camera), w = el.offsetWidth, h = el.offsetHeight;
    const place = (p.x * 0.5 + 0.5) * W - ax * w + dx, x = Math.abs(place + w / 2 - W / 2) < W / 2 + 12 ? clamp(place, 0, W - w) : place, y = (0.5 - p.y * 0.5) * H - ay * h + dy;
    const free = x >= 0 && y >= 0 && x + w <= W && y + h <= H && !taken.some((b) => x < b[2] + gap && x + w > b[0] - gap && y < b[3] + 2 && y + h > b[1] - 2);
    if (shown > 0.3 && free) taken.push([x, y, x + w, y + h]);
    el.style.opacity = free ? shown : 0;
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  let W = 1, H = 1, upright = false, time = calm ? TOTAL : 0;
  const P = (u, v, y = 0) => (upright ? V(v, y, u) : V(u, y, v));
  const tests = [runTest(), runTest(FAULT)];
  const view = { turn: 0, lean: 0, x: 0, z: 0, zoom: 1 }, goal = { ...view };

  function aim(t) {
    const shot = ([u0, u1, v0, v1]) => {
      const [x0, x1, z0, z1] = upright ? [v0, v1, u0, u1] : [u0, u1, v0, v1], room = H < 300 ? 0.9 : 1.15;
      const c = Math.abs(Math.cos(view.turn)), s = Math.abs(Math.sin(view.turn)), across = (x1 - x0) * c + (z1 - z0) * s, deep = (z1 - z0) * c + (x1 - x0) * s; // a turned board still fits
      return [(x0 + x1) / 2, (z0 + z1) / 2, Math.max(deep * Math.sin(TILT) + room, (across * (upright ? 1.1 : 1.04)) / camera.aspect)];
    };
    const i = MOVES.findLastIndex(([from]) => t >= from), to = shot(SHOTS[MOVES[i][1]]), from = i ? shot(SHOTS[MOVES[i - 1][1]]) : to;
    const k = i ? over(t, MOVES[i][0], MOVES[i][0] + 1.5) : 1, [x, z, tall] = to.map((value, n) => mix(from[n], value, k));
    const far = tall / view.zoom / 2 / Math.tan((camera.fov * Math.PI) / 360), lean = clamp(TILT + view.lean, 0.12, 1.5), target = V(x + view.x, 0.1, z + view.z);
    camera.position.set(Math.sin(view.turn) * Math.cos(lean), Math.sin(lean), Math.cos(view.turn) * Math.cos(lean)).multiplyScalar(far).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    return { scale: H / (tall / view.zoom), shown: (name) => (MOVES[i][1] === name ? k : i && MOVES[i - 1][1] === name ? 1 - k : 0) };
  }

  // ---- One moment of the film ----
  function paint() {
    const t = time, now = stateAt(t), rows = tests[+now.faulty], healthy = tests[0];
    const row = now.n ? rows[now.n - 1] : null, last = now.n > 1 ? rows[now.n - 2] : null, { phase } = now;
    const { scale, shown } = aim(t);
    const tone = (at, net) => {
      if (!at) return now.faulty && net === FAULT.net ? FAULTY : IDLE;
      const wrong = now.faulty && (net === FAULT.net || at.value[net] !== healthy[rows.indexOf(at)].value[net]);
      return wrong ? FAULTY : at.value[net] ? ONE : ZERO;
    };
    INPUTS.forEach((net, i) => {
      const from = clamp((phase - WHEN.p[0]) / (WHEN.p[1] - WHEN.p[0]), -0.01);
      const sliding = now.slide < 1, k = now.slide;
      pattern[i](row && !sliding ? row.bits[i] : null);
      // The first bit comes from the mix, around the corner of its wire.
      const [u, v] = i ? [BLOCKS.pattern, lane(i - 1) + k] : k < 0.6 ? [MIX.u, mix(MIX.v, lane(0), k / 0.6)] : [mix(MIX.u, BLOCKS.pattern, (k - 0.6) / 0.4), lane(0)];
      movers[i](sliding, row?.bits[i], u, v);
      lines[`p${net}`](tone(row, net), tone(last, net), from);
    });
    [...INPUTS, ...Object.keys(PLACES).map(Number)].forEach((net) => {
      const [a, b] = WHEN[net];
      lines[net](tone(row, net), tone(last, net), now.faulty && net === FAULT.net ? 1 : phase < a ? -0.01 : clamp((phase - a) / (b - a)));
    });
    Object.entries(gates).forEach(([name, material]) => {
      const a = WHEN[name][0], busy = row && phase < 0.97 ? over(phase, a - 0.06, a) * (1 - over(phase, a + 0.06, a + 0.14)) : 0;
      material.color.set(BODY).lerp(new Color(ONE), busy * 0.55);
    });
    ["x7", "x3", "x1"].forEach((name, i) => { const b = row && [row.bits[4], row.bits[2], row.bits[4] ^ row.bits[2]][i]; lines[name](row ? (b ? ONE : ZERO) : IDLE); });

    const folded = now.done ? toBits(rows[now.done - 1].signature) : [0, 0, 0, 0, 0, 0, 0, 0], keep = toBits(healthy.at(-1).signature);
    lines.m7(folded[0] ? ONE : ZERO);
    const before = toBits(now.done > 1 ? rows[now.done - 2].signature : 0), beat = BEATS.find((b) => b.faulty === now.faulty && b.n === now.done);
    const hop = beat?.long >= 1.8 ? Math.sin(Math.PI * clamp((t - beat.from - beat.long * 0.9) / 0.5)) * 0.16 : 0; // a cell that changes lifts for a moment
    bits.forEach((bit, i) => {
      const seen = now.compared > i, wrong = seen && folded[i] !== keep[i];
      signature[i](folded[i], wrong, folded[i] !== before[i] ? hop : 0);
      stored[i](keep[i]);
      lines[`s${bit}`](seen ? (wrong ? FAULTY : folded[i] ? ONE : ZERO) : IDLE);
      lines[`r${bit}`](seen ? (keep[i] ? ONE : ZERO) : IDLE);
      same[i].material.color.set(seen ? (wrong ? FAULTY : ONE) : IDLE);
      verdicts[i].visible = seen;
      verdicts[i].material.map = signs[+wrong];
    });
    const failed = now.verdict && folded.some((b, i) => b !== keep[i]);
    light.material.color.set(now.verdict ? (failed ? FAULTY : ONE) : IDLE);
    names.forEach((m) => { m.material.opacity = over(scale * 0.2, 9.5, 11.5); });
    renderer.render(scene, camera);

    taken = [];
    const tight = W < 420, whole = shown("all"), end = shown("end"), circuit = shown("circuit"), close = explore && view.zoom > 1.6;
    const atBlock = (u, deep) => (upright ? P(u - deep, 0, 0.45) : P(u, -2.7, 0.45)); // over the far edge of a register
    if (now.faulty) label("stuck", upright ? "Stuck at 1" : "Wire 10 stuck at 1", P(0.3, -1.5, 0.3), Math.max(circuit, end) * over(t, SWITCH, SWITCH + 0.5), { cls: "is-fault", dy: upright ? 0 : -10, ax: upright ? 1 : 0.5, dx: upright ? -7 : 0 });
    label("result", failed ? "Fail" : "Pass", P(BLOCKS.comparator, 3.02, 0.3), now.verdict ? 1 : 0, { cls: failed ? "is-fault" : "", ax: upright ? 0.5 : 0, ay: upright ? 1 : 0.5, dx: upright ? 0 : 18, dy: upright ? -12 : 0 });
    label("pattern", "Pattern register", atBlock(BLOCKS.pattern, 1.62), Math.max(whole, shown("pattern")), { dy: upright && shown("pattern") ? -27 : -6 });
    label("signature", tight && !shown("signature") ? "Signature" : "Signature register", atBlock(BLOCKS.signature, 0.72), Math.max(whole, shown("signature"), shown("compare"), end), { dy: -6 });
    label("comparator", "Comparator", upright ? atBlock(BLOCKS.comparator, 0.45) : P(BLOCKS.comparator, 3.02, 0.3), Math.max(shown("signature"), shown("compare")), upright ? { dy: -6 } : { ax: 1, ay: 0.5, dx: -18 });
    label("rom", upright || W > 560 || shown("compare") ? "Stored signature" : "Stored", atBlock(BLOCKS.rom, 0.45), Math.max(whole, shown("signature"), shown("compare"), end), { dy: -6 });
    label("circuit", "c17 circuit, six NAND gates", upright ? P(-2.66, 0, 0) : P(0.1, -2.6, 0), Math.max(circuit, whole, end), { dy: -4 });
    label("mux", "Switch", upright ? P(BLOCKS.mux, 0, 0.45) : P(BLOCKS.mux, 2.75, 0.3), shown("pattern"), { ay: upright ? 0.5 : 0, dy: upright ? 0 : 6 });
    label("control", "Controller", P(CONTROLLER.u, CONTROLLER.v, 1.1), whole, { cls: "is-quiet", ay: upright ? 1 : 0.5, ax: upright ? 0.5 : 0, dx: upright ? 0 : scale * 1.05, dy: upright ? -scale * 0.9 : 0 });
    label("again", "The same 31 patterns again", upright ? P(2.7, 0, 0) : P(0.1, 2.5, 0), now.faulty ? circuit : 0, { cls: "is-quiet", ay: 0, dy: 6 });
    label("mix", upright ? "Mixes 3 and 7" : "Mixes bits\n3 and 7", P(MIX.u, MIX.v, 0.3), shown("pattern") * over(t, 5.7, 6.2), { cls: "is-pin", ax: upright ? 0 : 1, dx: upright ? 18 : -scale * 0.34, ay: upright ? 1 : 0.5, dy: upright ? -14 : 0 });
    // The eight bits by number, and in the end the three that differ.
    const numbered = Math.max(shown("signature") * over(t, 30.7, 31.2), shown("compare"), end);
    const slim = upright || Math.abs(Math.sin(view.turn)) > 0.4; // side by side there is only room for the number
    bits.forEach((bit, i) => {
      const wrong = now.compared > i && folded[i] !== keep[i];
      label(`bit${bit}`, slim ? `${bit}` : `Bit ${bit}`, upright ? P(BLOCKS.rom + 0.36, bitLane(bit), 0.2) : P(BLOCKS.rom + 0.5, bitLane(bit), 0.2), numbered, { cls: wrong ? (slim ? "is-pin is-off" : "is-fault") : "is-pin", ax: upright ? 0.5 : 0, ay: upright ? 0 : 0.5, gap: 1, dx: upright ? 0 : 4 });
    });
    const near = Math.max(circuit, close ? 1 : 0);
    INPUTS.forEach((net, i) => label(`in${net}`, `${net}`, P(upright ? -3.45 : -2.95, lane(i), 0.3), near, { cls: "is-pin", ay: upright ? 0.5 : 1, ax: upright ? 0 : 0.5, dy: upright ? 0 : -5, dx: upright ? 6 : 0 }));
    // While a pattern runs slowly, each gate shows what it works out.
    const works = now.slow && circuit > 0.5 ? circuit : 0;
    if (works) Object.entries(GATES).forEach(([name, [a, b]]) => {
      const from = WHEN[name][0] - 0.05, k = works * over(phase, from, from + 0.03) * (1 - over(phase, from + 0.19, from + 0.22)), v = row.value, stuck = now.faulty && +name === FAULT.net;
      const [u, across] = PLACES[name];
      label(`gate${name}`, stuck ? (v[a] & v[b] ? "Should be 0" : "") : `${v[a]}, ${v[b]} \u2192 ${v[name]}`, upright ? P(u - 0.4, across, 0.4) : P(u, across + 0.36, 0.4), stuck && !(v[a] & v[b]) ? 0 : k, { cls: stuck ? "is-fault" : "", ay: upright ? 1 : 0, dy: upright ? -3 : 3 });
    });
    OUTPUTS.forEach((net) => label(`out${net}`, works && phase > 0.94 ? `${net} gives ${row.value[net]}` : `${net}`, P(upright ? 2.95 : 2.72, PLACES[net][1], 0.3), near, { cls: works && phase > 0.94 && row.value[net] !== healthy[now.n - 1].value[net] ? "is-fault" : "is-pin", ay: upright ? 0.5 : 1, ax: 0, dy: upright ? 0 : -5, dx: upright ? 6 : 0 }));
    INPUTS.forEach((net, i) => label(`cell${net}`, upright ? `${net}` : `Input ${net}`, P(BLOCKS.pattern + 0.5, lane(i) + (upright ? 0 : -0.12), 0.3), shown("pattern") * over(t, 1.9, 2.4), { cls: "is-pin", ax: upright ? 0.5 : 0, ay: upright ? 0 : 1, dy: upright ? 4 : 0 }));
    tags.forEach((el, key) => { if (!works && key.startsWith("gate")) el.style.opacity = 0; });
    if (!now.faulty) tags.get("stuck")?.style.setProperty("opacity", 0);

    board.write(now, tests);
    steps.show(STARTS.filter((from) => t >= from).length - 1);
    steps.reveal(t >= DONE);
    steps.say(SAY, t);
  }

  // ---- Clock. It runs only while something changes in view. ----
  let frame = null, clock = 0, playing = false, visible = false, started = false, explore = false;
  const ended = () => time >= TOTAL;
  function run(at) {
    frame = null;
    const gap = clamp((at - clock) / 1000, 0, 0.1);
    clock = at;
    if (playing) {
      const before = time;
      time = Math.min(TOTAL, time + gap);
      // When the film moves to another part, the visitor's zoom goes back and the turn stays.
      if (explore && !fingers.size && MOVES.some(([from]) => from > before && from <= time)) Object.assign(goal, { x: 0, z: 0, zoom: 1 });
      if (ended()) setPlaying(false);
    }
    let moving = false;
    Object.keys(goal).forEach((name) => {
      const left = goal[name] - view[name];
      if (Math.abs(left) < 0.0015) view[name] = goal[name];
      else { view[name] += left * (calm ? 1 : 1 - Math.exp(-gap * 10)); moving = true; }
    });
    paint();
    if ((visible && playing) || moving) frame = requestAnimationFrame(run);
  }
  function wake() {
    if (frame !== null) return;
    clock = performance.now();
    frame = requestAnimationFrame(run);
  }
  function setPlaying(on) {
    playing = on;
    steps.button(on ? "pause" : ended() ? "again" : "play");
    board.playing(on);
    wake();
  }
  function goTo(at) {
    started = true;
    time = at;
    setPlaying(false);
  }
  steps.ticks.forEach((tick, i) => tick.addEventListener("click", () => goTo(REST[i])));
  toggle.addEventListener("click", () => {
    if (calm) return goTo(ended() ? REST[0] : REST.find((at) => at > time + 0.01));
    started = true;
    if (!playing && ended()) time = 0;
    setPlaying(!playing);
  });
  // The chosen circuit is tested again from its first pattern, and its finished comparison shows.
  board.choose((faulty) => {
    tests[+faulty] = runTest(faulty ? FAULT : null);
    goTo(faulty ? TOTAL : REST[3]);
  });

  // ---- The cube lets the board be turned, moved and looked at closely. The film plays on ----
  function close() {
    explore = false;
    cube.setAttribute("aria-pressed", false);
    stage.classList.remove("is-open");
    stage.tabIndex = -1;
    if (document.activeElement === reset) cube.focus({ preventScroll: true });
    reset.hidden = true;
    fingers.clear();
    Object.assign(goal, { turn: 0, lean: 0, x: 0, z: 0, zoom: 1 });
    wake();
  }
  function open() {
    explore = true;
    cube.setAttribute("aria-pressed", true);
    stage.classList.add("is-open");
    stage.tabIndex = 0;
    reset.hidden = false;
    wake();
  }
  const fingers = new Map();
  const turnBy = (dx, dy) => { goal.turn -= dx * 0.007; goal.lean = clamp(goal.lean + dy * 0.006, 0.15 - TILT, 1.48 - TILT); wake(); };
  function moveBy(dx, dy) {
    const k = ((camera.position.distanceTo(V(camera.position.x, 0, camera.position.z)) / Math.sin(clamp(TILT + view.lean, 0.12, 1.5))) * 2 * Math.tan((camera.fov * Math.PI) / 360)) / H;
    const c = Math.cos(view.turn), s = Math.sin(view.turn);
    goal.x = clamp(goal.x - (dx * c + dy * s) * k, -14, 14);
    goal.z = clamp(goal.z - (-dx * s + dy * c) * k, -14, 14);
    wake();
  }
  const zoomBy = (by) => { goal.zoom = clamp(goal.zoom * by, 0.5, 7); wake(); };
  cube.addEventListener("click", () => (explore ? close() : open()));
  reset.addEventListener("click", close);
  document.addEventListener("pointerdown", (e) => { if (explore && !root.contains(e.target)) close(); });
  let sideways = false;
  stage.addEventListener("pointerdown", (e) => {
    if (!explore) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    sideways = e.button === 2 || e.shiftKey;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const at = [e.clientX, e.clientY], dx = at[0] - was[0], dy = at[1] - was[1];
    if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1], apart = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]);
      if (apart(was) > 10) zoomBy(apart(at) / apart(was));
      moveBy(dx / 2, dy / 2);
    } else (sideways ? moveBy : turnBy)(dx, dy);
    fingers.set(e.pointerId, at);
  });
  ["pointerup", "pointercancel"].forEach((type) => stage.addEventListener(type, (e) => fingers.delete(e.pointerId)));
  stage.addEventListener("contextmenu", (e) => { if (explore) e.preventDefault(); });
  stage.addEventListener("wheel", (e) => {
    if (!explore) return;
    e.preventDefault();
    zoomBy(Math.exp(-clamp(e.deltaY, -60, 60) * (e.ctrlKey ? 0.012 : 0.004)));
  }, { passive: false });
  stage.addEventListener("keydown", (e) => {
    if (!explore) return;
    const act = { ArrowLeft: () => turnBy(-30, 0), ArrowRight: () => turnBy(30, 0), ArrowUp: () => turnBy(0, -30), ArrowDown: () => turnBy(0, 30), "+": () => zoomBy(1.25), "=": () => zoomBy(1.25), "-": () => zoomBy(0.8) }[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  });

  root.addEventListener("keydown", (e) => { if (explore && e.key === "Escape") close(); });

  // ---- Fitting the stage ----
  function layout() {
    W = stage.clientWidth || 1;
    H = stage.clientHeight || 1;
    upright = W / H < 1.25;
    SHOTS.signature[3] = upright ? 2.6 : 3.3; // a wide stage has room for the lamp of the comparator
    model.matrix.identity();
    if (upright) model.matrix.set(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
    model.matrixWorldNeedsUpdate = true;
    marks.forEach(({ m, u, v, y, down }) => { m.position.copy(P(u, v, y)); m.position.z += down; });
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    paint();
  }
  layout();
  setPlaying(false);
  document.fonts.ready.then(paint);
  new ResizeObserver(() => { if (stage.clientWidth !== W || stage.clientHeight !== H) layout(); }).observe(stage);
  // Plays once by itself when half of it is in view, and rests when out of view.
  new IntersectionObserver((entries) => {
    const seen = entries.at(-1).intersectionRatio;
    visible = seen >= 0.2;
    if (seen >= 0.5 && !started && !calm) {
      started = true;
      setPlaying(true);
    } else if (visible) wake();
    else if (explore && seen === 0) close();
  }, { threshold: [0, 0.2, 0.5] }).observe(stage);
}
