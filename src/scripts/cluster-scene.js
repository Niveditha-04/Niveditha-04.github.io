// The film on the grid computing page. It plays the four strategies that
// cluster-lifetime.js calculates, and every moment depends only on the time.
import {
  AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, DynamicDrawUsage, Group, InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, PMREMGenerator, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, SphereGeometry, TorusGeometry, VSMShadowMap, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { writeBars, writeLeft } from "./cluster-bars.js";
import { BASE, BATTERY, LEADERS, SENSORS, simulate } from "./cluster-lifetime.js";
import { COLORS, LOW, TALL, baseStation, bundle, crossGeometry, field, leaderKit, packetGeometry, sensorGeometry, tubeGeometry } from "./cluster-models.js";
import data from "../data/clusterLifetime.json";

const V = (x, y, z) => new Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const over = (t, a, b) => ease((t - a) / (b - a));
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// ---- The timetable ----
const STARTS = [0, 15.2, 25.6, 34.2, 47.4];
const DONE = 59.2, TOTAL = 63;
const REST = [15, 24.4, 34, 47.2, TOTAL];
const SAY = [
  [0.2, "100 sensors, each with its own battery."], [3.5, "Every round, each one sends a reading to the station."],
  [7.6, "Each trip uses battery, and far ones use the most."], [11.6, "The farthest sensor is empty at round 90."],
  [15.4, "Now five sensors become leaders."], [18.1, "Each sensor sends its reading to the nearest leader."], [21.8, "The leader combines them and sends one packet."],
  [25.8, "The same five keep leading, so their batteries fall fast."], [30.1, "One leader is empty at round 48, sooner than without groups."],
  [34.4, "Now the job moves to five new sensors every round."], [40.2, "All batteries go down slowly, but not equally."], [44, "The first one is empty at round 472."],
  [47.6, "Now the five fullest batteries lead each round."], [51.8, "Weaker ones rest, so all 100 go down together."],
  [55.6, "The first one is empty only at round 961."], [59.2, "Even levels mean the work was shared."],
];
// Each strategy plays its first rounds slowly, each [from, to], then all the
// rounds up to its first empty battery.
const PLAYS = [
  { key: "direct", from: 0, slow: [[4, 7.6]], fast: [7.8, 11.6], beats: 3 },
  { key: "fixed", from: 15.2, kits: 15.9, slow: [[18.3, 25.6]], fast: [25.8, 30.1], beats: 3 },
  { key: "turns", from: 34.2, kits: 34.8, slow: [[35.4, 37], [37, 38.9], [38.9, 40.8]], fast: [40.8, 44], beats: 2 },
  { key: "energy", from: 47.4, kits: 48, slow: [[48.4, 50], [50, 51.9]], fast: [51.9, 55.6], beats: 2 },
];
const HOP = 0.85; // how long the job takes to move to the next leaders
const NAMES = { direct: "Direct", fixed: "Fixed leaders", turns: "Taking turns", energy: "Following the energy" };
// Parts of one round. Readings reach the leader, wait as one packet, and leave.
const PACKED = 0.5, LEAVES = 0.62;
const EXPLAIN = [[18.3, 0], [21.4, PACKED], [22.8, LEAVES], [25.6, 1]]; // the one round shown up close
const MOVES = [[0, "field"], [0.9, "corner"], [5.2, "field"], [16.4, "group"], [22.4, "field"], [30.1, "end0"], [34.2, "field"], [44, "end57"], [47.4, "field"]];
// The leaders in view when the first battery is empty. The others are well outside it.
const ENDS = { end0: [0, 2, 3, 4], end57: [55, 56, 57, 58, 59] };
// The other sensor whose level is written out when the first one is empty.
const PAIR = { turns: [1, 1], energy: [1] }; // which leader is followed at each change
const NEIGHBOR = { direct: 64, fixed: 17, turns: 68, energy: 84 };
const FARTHEST = 1, SHOWN = 1; // the sensor followed in step one, and the group shown up close

// Sensors closer than a device is wide are drawn a little apart. The
// calculation keeps the real positions.
const AT = data.film.positions;
const DRAWN = (() => {
  const p = AT.map(([x, y]) => [(x - 50) / 10, (y - 50) / 10]), near = (i, j) => (i === 57 || j === 57 ? 0.8 : 0.4);
  for (let n = 0; n < 200; n++) p.forEach((a, i) => p.slice(0, i).forEach((b, j) => {
    const dx = a[0] - b[0], dy = a[1] - b[1], d = Math.hypot(dx, dy) || 1e-6, push = (near(i, j) - d) / 2;
    if (push > 0) { a[0] += (dx / d) * push; a[1] += (dy / d) * push; b[0] -= (dx / d) * push; b[1] -= (dy / d) * push; }
  }));
  return p;
})();
const STATION = [(BASE[0] - 50) / 10, (BASE[1] - 50) / 10];

const kept = {};
const framesOf = (strategy) => (kept[strategy] ??= simulate(AT, strategy, { record: true }).frames);
const FIRST = Object.fromEntries(PLAYS.map(({ key }) => [key, data.film[key][0]]));

// What is true at one moment. used is how many rounds of energy are gone, and
// phase how far the round on show has come, or null while nothing is sent.
function momentAt(t) {
  const n = PLAYS.findLastIndex(({ from }) => t >= from), play = PLAYS[n], { key, slow, fast } = play, frames = framesOf(key), last = FIRST[key];
  const done = PLAYS.slice(0, n).map((p) => p.key), refill = n ? over(t, play.from + 0.1, play.from + 1.3) : 1;
  const base = { strategy: key, done, refill, before: n && refill < 1 ? framesOf(PLAYS[n - 1].key)[FIRST[PLAYS[n - 1].key]] : null, beat: 0 };
  const appear = play.kits ? over(t, play.kits, play.kits + 0.6) : 1, moves = key === "turns" || key === "energy";
  if (t < slow[0][0]) return { ...base, used: 0, round: 0, lead: frames[1], kit: appear, phase: null };
  const s = slow.findIndex(([, b]) => t < b);
  if (s >= 0) {
    // From the second round on, the job first moves to the new leaders, and then they work.
    const [a, b] = slow[s], from = s && moves ? a + HOP : a, k = clamp((t - from) / (b - from));
    const e = EXPLAIN.findLastIndex(([at]) => t >= at), phase = key === "fixed" ? mix(EXPLAIN[e][1], EXPLAIN[e + 1][1], (t - EXPLAIN[e][0]) / (EXPLAIN[e + 1][0] - EXPLAIN[e][0])) : t < from ? null : k;
    return { ...base, used: s + ease(k), round: s + 1, lead: frames[s + 1], was: s && moves ? frames[s] : null, hop: over(t, a, from), seen: s, kit: 1, phase, slow: true };
  }
  const from = slow.length, usedAt = (at) => mix(from, last, over(at, fast[0], fast[1])), long = (fast[1] - fast[0]) / play.beats;
  const held = (beat) => frames[beat < 0 ? from : clamp(Math.floor(usedAt(fast[0] + beat * long)) + 1, 1, last)]; // one round stands for the many that pass
  if (t >= fast[1]) return { ...base, done: [...done, key], used: last, round: last, lead: frames[last], was: moves ? held(play.beats - 1) : null, hop: over(t, fast[1], fast[1] + 0.5), kit: 1, phase: null, since: t - fast[1] };
  const used = usedAt(t), beat = Math.max(0, Math.floor((t - fast[0]) / long)), k = clamp((t - fast[0] - beat * long) / long), hop = moves ? 0.28 : 0;
  return { ...base, used, round: clamp(Math.ceil(used), from, last), lead: held(beat), was: moves ? held(beat - 1) : null, hop: moves ? over(k, 0, hop) : 1, seen: from - 1, fade: 1 - over(t, fast[0], fast[0] + 0.8), kit: 1, phase: k < hop ? null : (k - hop) / (1 - hop), beat };
}

// How much of all the batteries is left, in percent.
export const batteryLeft = (energy) => Math.round((100 * energy.reduce((sum, e) => sum + Math.max(0, e), 0)) / (energy.length * BATTERY));

export function start(root, steps) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const stage = find("stage"), layer = find("labels"), toggle = find("toggle"), cube = find("cube"), reset = find("reset"), hud = find("hud");
  const slider = find("slider"), choices = [...root.querySelectorAll("[data-strategy]")];
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setClearColor("#ffffff");
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.shadowMap.autoUpdate = false; // only a change of leaders changes the shadows
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.prepend(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(8, 1, 1, 600);
  const studio = new PMREMGenerator(renderer);
  scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  studio.dispose();
  scene.add(new AmbientLight("#ffffff", 0.6));
  const lamp = new DirectionalLight("#fff6ee", 1.6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(4096, 4096);
  lamp.shadow.radius = 4;
  lamp.shadow.blurSamples = 16;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.02;
  Object.assign(lamp.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 50 });
  scene.add(lamp, lamp.target);
  const floor = new Mesh(new PlaneGeometry(60, 60), new ShadowMaterial({ color: "#3a1d10", opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  let W = 1, H = 1, upright = false, size = 1, time = calm ? TOTAL : 0, slid = null, explore = false;
  const view = { turn: 0, lean: 0, zoom: 1 }, goal = { ...view };
  // Wide, the signal runs left to right. Upright, it runs up the page.
  const P = ([a, b], y = 0) => (upright ? V(a, y, -b) : V(b, y, a));
  const soil = field(seeded(11), 10, ([x, z]) => DRAWN.every(([a, b]) => Math.hypot(b - x, a - z) > 0.24)), station = baseStation();
  scene.add(soil, station);

  const many = (geometry, material, n, shadow = false) => {
    const m = new InstancedMesh(geometry, material, n);
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.castShadow = m.receiveShadow = shadow;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const TAIL = 7;
  const bodies = many(sensorGeometry(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.06 }), SENSORS, true);
  const fills = many(tubeGeometry(), new MeshStandardMaterial({ roughness: 0.34 }), SENSORS);
  const empties = many(tubeGeometry(), new MeshStandardMaterial({ color: "#f6f1ec", roughness: 0.2, transparent: true, opacity: 0.72 }), SENSORS);
  const packets = many(packetGeometry(), new MeshStandardMaterial({ color: COLORS.packet, roughness: 0.34 }), SENSORS);
  const crosses = many(crossGeometry(), new MeshBasicMaterial({ vertexColors: true }), SENSORS);
  const tails = many(new SphereGeometry(0.036, 12, 8), new MeshStandardMaterial({ color: "#e88a6a", roughness: 0.6 }), SENSORS * TAIL + LEADERS * TAIL * 2);
  const marks = many(new TorusGeometry(0.34, 0.022, 10, 48).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: "#c98f93", roughness: 0.7 }), LEADERS * 2); // where the job has been
  const kits = range(LEADERS, () => leaderKit()), bundles = range(LEADERS, () => bundle());
  scene.add(...kits, ...bundles);
  const lines = (color, count) => {
    const m = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color, transparent: true }));
    m.geometry.setAttribute("position", new BufferAttribute(new Float32Array(count * 6), 3));
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const links = lines("#dd9a74", SENSORS), rules = lines("#8d827a", 6);

  // ---- Labels, at one size on every stage. An earlier one wins the space. ----
  const tags = new Map(), ties = new Map(), places = new Map();
  const sheet = layer.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
  let taken = [], avoid = [], used = new Set(), shot = "field", lead = [];
  const onStage = (point, cam = camera) => { const p = point.clone().project(cam); return [(p.x * 0.5 + 0.5) * W, (0.5 - p.y * 0.5) * H]; };
  function label(key, text, point, { side = "top", cls = "", dx = 0, dy = 0, shown = 1, at, tie = false, prefer = [0, -1] } = {}) {
    let el = tags.get(key);
    if (!el) { el = document.createElement("span"); tags.set(key, el); layer.append(el); }
    used.add(key);
    if (el.textContent !== text) el.textContent = text;
    el.className = `film-label ${cls}`;
    const w = el.offsetWidth, h = el.offsetHeight, [px, py] = at ? [0, 0] : onStage(point);
    let x, y;
    if (at) [x, y] = at(w, h);
    else if (tie) { const [ox, oy] = openPlace(key + text, w, h, point, prefer); x = px + ox; y = py + oy; }
    else {
      x = clamp((side === "left" ? px - w - 8 : side === "right" ? px + 8 : px - w / 2) + dx, 0, W - w);
      y = (side === "top" ? py - h - 6 : side === "bottom" ? py + 6 : py - h / 2) + dy;
    }
    const free = (at || (px > -4 && px < W + 4)) && x >= 0 && x + w <= W && y >= 0 && y + h <= H && !taken.some((b) => x < b[2] + 6 && x + w > b[0] - 6 && y < b[3] + 2 && y + h > b[1] - 2);
    if (free && shown > 0.3) taken.push([x, y, x + w, y + h]);
    el.style.opacity = free ? shown : 0;
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    if (tie) {
      let line = ties.get(key);
      if (!line) { line = sheet.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "path")); ties.set(key, line); }
      const ax = clamp(px, x + 4, x + w - 4), ay = py < y ? y : py > y + h ? y + h : y + h / 2, bx = ay === y + h / 2 ? (px < x ? x : x + w) : ax;
      line.setAttribute("d", `M${bx.toFixed(1)} ${ay.toFixed(1)}L${px.toFixed(1)} ${py.toFixed(1)}m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0`);
      line.style.opacity = free ? shown : 0;
    }
    return free;
  }
  // The open ground nearest to a point, as the camera will see it once it rests.
  // A line then ties the label to its sensor, so it never has to cover one.
  const probe = new PerspectiveCamera(8, 1, 1, 600);
  let boxes = { key: "", all: [] };
  function openPlace(name, w, h, point, [ax, ay]) {
    const key = `${shot} ${W} ${H} ${goal.turn.toFixed(2)} ${goal.lean.toFixed(2)} ${goal.zoom.toFixed(2)} ${lead}`, known = places.get(name);
    if (known && (known.key === key || (explore && Object.keys(goal).some((n) => view[n] !== goal[n])))) return known.by;
    aimAt(probe, fit(shot, goal), goal);
    if (boxes.key !== key) boxes = { key, all: DRAWN.flatMap((at, i) => {
      const leads = lead.includes(i), a = onStage(P(at), probe), b = onStage(P(at, (tall + (leads ? 0.85 : 0.12)) * size), probe), wide = (a[1] - b[1]) * (leads ? 0.11 : 0.16);
      const ring = (a[1] - b[1]) * 0.24;
      return [[a[0] - wide, b[1], a[0] + wide, a[1] + 3, leads ? 5 : 1], ...(leads ? [[a[0] - ring, a[1] - ring * 0.9, a[0] + ring, a[1] + ring * 0.9, 5]] : [])];
    }) };
    const [px, py] = onStage(point, probe);
    let best = Infinity, by = [0, 0];
    for (const far of [16, 26, 38, 52, 70, 90, 115, 145]) for (let n = 0; n < 24; n++) {
      const a = (n / 24) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), x = px + c * (far + w / 2) - w / 2, y = py + d * (far + h / 2) - h / 2;
      if (x < 4 || x + w > W - 4 || y < 4 || y + h > H - 4 || taken.some((b) => x < b[2] + 8 && x + w > b[0] - 8 && y < b[3] + 4 && y + h > b[1] - 4)) continue;
      let cost = far * 2.2 - (c * ax + d * ay) * 14;
      boxes.all.forEach((b) => { const ox = Math.min(x + w + 3, b[2]) - Math.max(x - 3, b[0]), oy = Math.min(y + h + 2, b[3]) - Math.max(y - 2, b[1]); if (ox > 0 && oy > 0) cost += ox * oy * b[4]; });
      avoid.forEach(([ax, ay]) => { if (ax > x - 3 && ax < x + w + 3 && ay > y - 3 && ay < y + h + 3) cost += 150; });
      // The line itself should not run through other words.
      const ex = clamp(px, x, x + w), ey = clamp(py, y, y + h);
      for (let m = 0; m <= 12; m++) { const lx = mix(px, ex, m / 12), ly = mix(py, ey, m / 12); if (taken.some((b) => lx > b[0] - 2 && lx < b[2] + 2 && ly > b[1] - 2 && ly < b[3] + 2)) cost += 400; }
      if (cost < best) { best = cost; by = [x - px, y - py]; }
    }
    places.set(name, { key, by });
    return by;
  }

  // ---- The camera is fitted to real points, so each subject fills the stage ----
  const tall = LOW + TALL;
  function pointsOf(name) {
    const around = ([a, b], r, high) => [[-r, -r], [r, -r], [-r, r], [r, r]].flatMap(([x, y]) => [P([a + x, b + y]), P([a + x, b + y], high)]);
    if (name === "corner") return around([DRAWN[FARTHEST][0] + 0.75, DRAWN[FARTHEST][1] + 0.9], 1.25, 1.5);
    if (name === "group") {
      const lead = framesOf("fixed")[1].memberLeader;
      return [...DRAWN.filter((_, i) => i === SHOWN || lead[i] === SHOWN).flatMap((at) => [P(at), P(at, tall * size)]), ...[-0.45, 0.45].map((a) => P([DRAWN[SHOWN][0] + a * size, DRAWN[SHOWN][1]], (tall + 1.45) * size)), ...[-0.45, 0.45].map((a) => P([DRAWN[SHOWN][0], DRAWN[SHOWN][1] + a * size]))];
    }
    if (ENDS[name]) return ENDS[name].flatMap((i) => [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]].map(([a, b]) => P([DRAWN[i][0] + a * size, DRAWN[i][1] + b * size])).concat(P(DRAWN[i], (tall + 1.45) * size)));
    const corners = [[-5.1, -5.1], [5.1, -5.1], [-5.1, 5.1], [5.1, 5.1]].map((p) => P(p));
    const foot = [[-1.1, -1.1], [1.1, 1.1], [-1.1, 1.1], [1.1, -1.1]].map(([a, b]) => P([STATION[0] + a, STATION[1] + b]));
    return [...corners, ...foot, P(STATION, 4.75), P(upright ? [-5, 5] : DRAWN[FARTHEST], upright ? 1.2 : 2.75), P([-3.2, upright ? 5 : 1], upright ? 1.9 : 3)];
  }
  const gauge = new PerspectiveCamera(8, 1, 1, 600);
  let fitted = new Map();
  function fit(name, by = view) {
    const key = `${name} ${by.turn} ${by.lean}`;
    if (fitted.has(key)) return fitted.get(key);
    if (fitted.size > 40) fitted = new Map();
    const points = pointsOf(name), far0 = name === "field", turn = (upright ? 0 : 0.1) + by.turn, lean = clamp((upright ? (name === "end57" ? 1.1 : 0.9) : 0.7) - (far0 || ENDS[name] ? 0 : 0.12) + by.lean, 0.1, 1.5);
    const [left, right, top, bottom] = far0 ? (upright ? [6, 6, 10, 58] : [10, W < 900 ? 34 : 16, 10, 30]) : ENDS[name] ? (upright ? [14, 14, name === "end57" ? 38 : 12, 52] : [W * 0.12, W * 0.12, 12, 20]) : upright ? [14, 14, 40, 20] : [W * 0.12, W * 0.2, H < 320 ? 14 : 30, 16];
    const way = V(Math.sin(turn) * Math.cos(lean), Math.sin(lean), Math.cos(turn) * Math.cos(lean)), target = points.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / points.length);
    let far = 110;
    for (let n = 0; n < 14; n++) {
      gauge.position.copy(target).addScaledVector(way, far);
      gauge.lookAt(target);
      gauge.updateMatrixWorld();
      const q = points.map((p) => p.clone().project(gauge)), x = q.map((p) => p.x), y = q.map((p) => p.y), x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y);
      const ax = -1 + (2 * left) / W, bx = 1 - (2 * right) / W, ay = -1 + (2 * bottom) / H, by = 1 - (2 * top) / H, unit = far * Math.tan((gauge.fov * Math.PI) / 360);
      const X = V(1, 0, 0).applyQuaternion(gauge.quaternion), Y = V(0, 1, 0).applyQuaternion(gauge.quaternion);
      far *= Math.max((x1 - x0) / (bx - ax), (y1 - y0) / (by - ay));
      target.addScaledVector(X, ((x0 + x1) / 2 - (ax + bx) / 2) * unit * gauge.aspect).addScaledVector(Y, ((y0 + y1) / 2 - (ay + by) / 2) * unit);
    }
    const shot = { target, far, lean };
    fitted.set(key, shot);
    return shot;
  }
  function aimAt(cam, { target, far, lean }, by = view) {
    const turn = (upright ? 0 : 0.1) + by.turn;
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    cam.position.copy(target).addScaledVector(V(Math.sin(turn) * Math.cos(lean), Math.sin(lean), Math.cos(turn) * Math.cos(lean)), far / by.zoom);
    cam.lookAt(target);
    cam.updateMatrixWorld();
  }
  // Returns how much each place is in view, from 0 to 1.
  function aim(t) {
    const i = slid ? 0 : MOVES.findLastIndex(([from]) => t >= from), k = i ? over(t, MOVES[i][0], MOVES[i][0] + 1.5) : 1, was = i ? MOVES[i - 1][1] : MOVES[i][1];
    shot = MOVES[i][1];
    const a = fit(was), b = fit(shot);
    aimAt(camera, { target: a.target.clone().lerp(b.target, k), far: a.far * (b.far / a.far) ** k, lean: mix(a.lean, b.lean, k) });
    return (name) => (shot === name ? k : 0) + (was === name && was !== shot ? 1 - k : 0);
  }

  // ---- One moment of the film ----
  const o = new Object3D(), tone = new Color(), pale = new Color(COLORS.charge), strong = new Color(COLORS.lead);
  const random = seeded(5), jitter = range(SENSORS, (i) => (i === FARTHEST ? 0 : random()));
  const arc = (a, b, k, rise) => a.clone().lerp(b, k).setY(mix(a.y, b.y, k) + Math.sin(Math.PI * k) * rise);
  let shade = "";
  function paint() {
    const t = time, now = slid ? { strategy: slid.strategy, used: slid.round, round: slid.round, lead: framesOf(slid.strategy)[Math.max(1, slid.round)], was: null, hop: 1, kit: 1, phase: null, refill: 1, done: PLAYS.map((p) => p.key) } : momentAt(t);
    const frames = framesOf(now.strategy), low = frames[Math.floor(now.used)], high = frames[Math.ceil(now.used)], part = now.used % 1;
    const inView = aim(t), alone = inView("group"), leaders = now.lead.leaders, { phase } = now, direct = !leaders.length;
    const level = (i) => { const e = clamp(mix(low.energy[i], high.energy[i], part) / BATTERY); return now.before ? mix(clamp(now.before.energy[i] / BATTERY), 1, now.refill) : e; };
    const dead = (i) => !now.before && now.used % 1 === 0 && !low.alive[i];
    lead = leaders;
    taken = [[W - (explore ? 96 : 48), H - 48, W, H]];
    used = new Set();

    const dots = [], put = (m, i) => { o.updateMatrix(); m.setMatrixAt(i, o.matrix); }, hide = (m, i) => { o.scale.setScalar(0); put(m, i); };
    const head = (i, y = tall + 0.1) => P(DRAWN[i], y * size), stack = (i) => head(i, tall + 1.06), dish = P(STATION, 2.5).add(upright ? V(0, 0, 0.5) : V(-0.5, 0, 0));
    const trail = (a, b, k, rise, gap, count, wide) => { const long = Math.max(1, a.distanceTo(b)); for (let n = 1; n <= count; n++) { const q = k - (n * gap) / long; if (q > 0) dots.push([arc(a, b, q, rise), wide * (1 - n / (count + 1)) * size]); } };
    const come = leaders.map(() => 0), all = leaders.map(() => 0);
    let line = 0;
    const join = (m, a, b) => { m.geometry.attributes.position.array.set([...a.toArray(), ...b.toArray()], line * 6); line++; };
    DRAWN.forEach((at, i) => {
      const full = level(i), had = now.was ? now.was.leaders.includes(i) : false, g = leaders.indexOf(now.lead.memberLeader[i]), leads = leaders.includes(i), gone = dead(i);
      o.position.copy(P(at));
      o.rotation.set(0, upright ? 0 : (jitter[i] - 0.5) * 0.5, 0);
      o.scale.setScalar(size);
      put(bodies, i);
      bodies.setColorAt(i, tone.set(gone ? "#8d7f78" : "#ffffff"));
      o.position.y = LOW * size;
      o.scale.set(size, full * TALL * size, size).multiplyScalar(full > 0.004 ? 1 : 0);
      put(fills, i);
      fills.setColorAt(i, tone.copy(pale).lerp(strong, now.kit * (leads && had ? 1 : leads ? (now.was ? over(now.hop, 0.7, 1) : 1) : had ? 1 - over(now.hop, 0, 0.3) : 0)));
      o.position.y = (LOW + full * TALL) * size;
      o.scale.set(size, Math.max(0.001, (1 - full) * TALL) * size, size);
      put(empties, i);
      if (gone) {
        o.position.copy(head(i, tall + (leads ? 1.1 : 0.42)));
        o.quaternion.copy(camera.quaternion);
        o.scale.setScalar(size * (slid ? 0.8 : 1.15 * over(now.since ?? 1, 0, 0.35)));
        put(crosses, i);
      } else hide(crosses, i);

      // Its reading, on the way to the leader or straight to the base station.
      const sends = now.lead.alive[i] || !slid, k = phase === null || leads || (!direct && g < 0) ? -1 : direct ? (phase - jitter[i] * 0.3) / 0.7 : (phase - jitter[i] * 0.17) / (PACKED - 0.18);
      if (g >= 0) { all[g]++; if (k >= 1) come[g]++; }
      o.rotation.set(0.2, 0.5, 0.1);
      if (k > 0 && k < 1) {
        const a = head(i), b = direct ? dish : stack(leaders[g]), rise = direct ? a.distanceTo(b) * 0.05 : 0.15 + a.distanceTo(b) * 0.13;
        o.position.copy(arc(a, b, ease(k), rise));
        const shown = direct || leaders[g] === SHOWN ? 1 : 1 - alone; // up close, only the group on show sends
        o.scale.setScalar(size * Math.min(1, k * 8) * shown);
        put(packets, i);
        if (shown > 0.5) trail(a, b, ease(k), rise, 0.17, TAIL, 1);
      } else hide(packets, i);
      if (g >= 0 && sends) join(links, P(at, 0.015), P(DRAWN[leaders[g]], 0.015));
    });
    links.geometry.setDrawRange(0, line * 2);
    links.material.opacity = now.kit * (slid ? 0.75 : phase === null ? 0 : 0.75 * over(phase, 0, 0.06));

    // The ring and antenna go over to the next leader, so the job can be seen moving.
    const hopping = now.was && now.hop < 1;
    kits.forEach((kit, g) => {
      kit.visible = g < leaders.length && now.kit > 0.01;
      if (!kit.visible) return;
      const to = P(DRAWN[leaders[g]]);
      kit.position.copy(to);
      kit.scale.setScalar(size * mix(0.6, 1, now.kit));
      if (!hopping) return;
      const from = P(DRAWN[now.was.leaders[g]]), rise = 1.1 + from.distanceTo(to) * 0.1;
      kit.position.copy(arc(from, to, now.hop, rise));
      kit.scale.y *= mix(1, 0.3, Math.min(over(now.hop, 0, 0.2), 1 - over(now.hop, 0.8, 1))); // ring and antenna travel as one piece
      if (now.slow) trail(from.setY(0.7), to.clone().setY(0.7), now.hop, rise, 0.24, TAIL * 2, 1.4);
    });
    // A pale ring stays where the job has been, until the rounds speed up.
    for (let n = 0; n < marks.count; n++) {
      const round = Math.floor(n / LEADERS), i = now.seen > round ? frames[round + 1].leaders[n % LEADERS] : -1, k = i < 0 || leaders.includes(i) ? 0 : (now.fade ?? 1) * (round === now.seen - 1 && now.slow ? over(now.hop, 0.1, 0.4) : 1);
      o.rotation.set(0, 0, 0);
      o.position.copy(P(DRAWN[Math.max(0, i)], 0.03));
      o.scale.setScalar(k * size);
      put(marks, n);
    }
    bundles.forEach((b, g) => {
      const share = phase === null || g >= leaders.length ? 0 : all[g] ? come[g] / all[g] : +(phase > PACKED), k = (phase - LEAVES) / (1 - LEAVES);
      b.visible = share > 0 && k < 1;
      if (!b.visible) return;
      const from = stack(leaders[g]), rise = from.distanceTo(dish) * 0.03;
      b.position.copy(arc(from, dish, ease(k), rise));
      b.rotation.set(0.25, 0.6, 0.1);
      b.scale.setScalar(size * mix(0.45, 1.1, share) * (leaders[g] === SHOWN ? 1 : 1 - alone));
      if (k > 0 && (leaders[g] === SHOWN || alone < 0.5)) trail(from, dish, ease(k), rise, 0.24, TAIL * 2, 1.5);
    });
    for (let i = 0; i < tails.count; i++) {
      if (!dots[i]) { hide(tails, i); continue; }
      o.position.copy(dots[i][0]);
      o.scale.setScalar(dots[i][1]);
      put(tails, i);
    }
    [bodies, fills].forEach((m) => { m.instanceColor.needsUpdate = true; });
    [bodies, fills, empties, packets, tails, crosses, marks].forEach((m) => { m.instanceMatrix.needsUpdate = true; });

    // Two distances on the ground, drawn only while the whole field is in view.
    const wide = inView("field"), q = upright ? 1.75 : 2.1, near = upright ? -5.45 : 5.5, tick = (a, b) => (upright ? [[a, b - 0.15], [a, b + 0.15]] : [[b - 0.15, a], [b + 0.15, a]]);
    rules.geometry.attributes.position.array.set([
      [q, 5], [q, 12.5], [q - 0.15, 5], [q + 0.15, 5], [q - 0.15, 12.5], [q + 0.15, 12.5],
      ...(upright ? [[-5, near], [5, near]] : [[near, -5], [near, 5]]), ...tick(-5, near), ...tick(5, near),
    ].flatMap((p) => P(p, 0.01).toArray()));
    avoid = wide > 0.7 ? [[[q, 5], [q, 12.5]], upright ? [[-5, near], [5, near]] : [[near, -5], [near, 5]]].flatMap(([a, b]) => range(25, (n) => onStage(P([mix(a[0], b[0], n / 24), mix(a[1], b[1], n / 24)])))) : [];
    rules.material.opacity = over(wide, 0.7, 1);
    [links, rules].forEach((m) => { m.geometry.attributes.position.needsUpdate = true; });

    const cast = `${leaders} ${now.kit > 0.5} ${hopping ? now.hop : ""} ${upright} ${size}`;
    if (cast !== shade) { shade = cast; renderer.shadowMap.needsUpdate = true; }
    renderer.render(scene, camera);

    // ---- The words on the drawing ----
    const crown = (i) => P(DRAWN[i], (tall + (leaders.includes(i) ? 0.8 : 0.16)) * size);
    if (now.since !== undefined) {
      const i = DRAWN.findIndex((_, n) => dead(n)), rest = over(t, MOVES.findLast(([from]) => t >= from)[0] + 1.3, MOVES.findLast(([from]) => t >= from)[0] + 1.7);
      const top = P(DRAWN[i], (tall + (leaders.includes(i) ? 1.1 : 0.42)) * size), [cx, cy] = onStage(top), half = (H * size * 0.2) / (camera.position.distanceTo(top) * Math.tan((camera.fov * Math.PI) / 360) * 2);
      taken.push([cx - half, cy - half, cx + half, cy + half]);
      const beside = upright && shot === "end57" ? { dy: -half } : cx + half + 150 < W ? { side: "right", dx: half + 2 } : cx - half > 150 ? { side: "left", dx: -half - 2 } : { dy: -half };
      label("empty", `Empty at round ${FIRST[now.strategy]}`, top, { ...beside, cls: "is-key", shown: over(now.since, 0.1, 0.5) });
      // One other sensor shows how much the rest still have.
      const n = NEIGHBOR[now.strategy];
      label("beside", `${Math.round(level(n) * 100)}% left`, P(DRAWN[n], (LOW + TALL * 0.5) * size), { tie: true, shown: rest * over(now.since, 0.8, 1.2) });
    }
    label("base", "Base station", P(STATION, upright ? 3.6 : 4.55), { side: upright ? "right" : "left", dx: upright ? 12 : -4, shown: over(wide, 0.7, 1) });
    // Up close, the station is out of view, so a label points the way.
    const close = 1 - over(wide, 0, 0.5);
    if (close > 0 && phase !== null && !explore) label("way", upright ? "Base station \u2191" : "Base station \u2192", null, { shown: close, at: (w) => [W - w - 6, 8] });
    if (!slid && t > 1.8 && t < 4) label("battery", "Battery", P(DRAWN[FARTHEST], (LOW + TALL * 0.5) * size), { side: "left", dx: -6, shown: Math.min(over(t, 2, 2.4), 1 - over(t, 3.6, 4)) });
    if (!slid && t > 4.3 && t < 5.9) { const k = phase / 0.7, a = head(FARTHEST); label("reading", "One reading", arc(a, dish, ease(k), a.distanceTo(dish) * 0.05), { side: "top", dy: -6, shown: Math.min(over(t, 4.3, 4.6), 1 - over(t, 5.5, 5.9)) }); }
    const near1 = inView("group");
    if (!slid && near1 > 0.5 && phase > PACKED - 0.02 && phase < LEAVES) label("packet", "One packet", stack(SHOWN), { side: "right", dx: 26, cls: "is-key", shown: over(phase, PACKED, PACKED + 0.03) * over(near1, 0.6, 1) });
    if (now.strategy === "fixed" && !slid && now.slow && phase > LEAVES + 0.05 && wide > 0.8) {
      const a = stack(leaders[3]), shown = over(wide, 0.8, 1) * (1 - over(phase, 0.93, 0.97));
      if (upright) label("packets", "One packet each", P([-5, 9.6]), { side: "right", dx: -44, cls: "is-key", shown });
      else label("packets", "One packet from each leader", arc(a, dish, ease((phase - LEAVES) / (1 - LEAVES)), a.distanceTo(dish) * 0.03), { dy: -14, cls: "is-key", shown });
    }
    if (!slid && now.slow && near1 > 0.9) label("leader", "Leader", P(DRAWN[SHOWN], (tall + 0.3) * size), { tie: true, shown: over(near1, 0.9, 1) });
    if (now.strategy === "fixed" && !slid && t < 17.2) leaders.slice(0, upright ? 3 : LEADERS).forEach((i, n) => label(`lead${n}`, "Leader", crown(i), { side: "top", shown: now.kit * (1 - over(t, 16.4, 17)) }));
    // Where the job was, and where it is now, on one pair.
    if (now.was && now.slow) {
      const g = PAIR[now.strategy][now.round - 2], shown = over(now.hop, 0.75, 1);
      label("now", "New leader", P(DRAWN[leaders[g]], (tall + 0.5) * size), { tie: true, cls: "is-key", shown });
      label("was", "Had its turn", P(DRAWN[now.was.leaders[g]], (LOW + TALL) * size), { tie: true, shown });
    }
    label("far", "75 meters", P([q, 8.7]), { side: upright ? "right" : "bottom", cls: "is-soft", shown: over(wide, 0.8, 1) });
    label("side", "100 meters", upright ? P([0, near - 0.05]) : P([near + 0.05, 0]), { side: "bottom", cls: "is-soft", shown: over(wide, 0.8, 1) });
    tags.forEach((el, key) => { if (!used.has(key)) { el.style.opacity = 0; if (ties.has(key)) ties.get(key).style.opacity = 0; } });

    // ---- The words and bars around it ----
    const alive = low.alive.reduce((a, b) => a + b, 0), write = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    write(find("strategy-name"), NAMES[now.strategy]);
    write(find("round"), String(now.round));
    write(find("alive"), alive < SENSORS && !now.before ? `${alive} still working` : "");
    writeLeft(root, slid || now.since !== undefined ? batteryLeft(low.energy) : null, slid ? 1 : over(now.since ?? 0, 0.2, 0.6));
    writeBars(root, { current: now.strategy, round: now.used, done: now.done, winner: !slid && t >= STARTS[4] && now.done.length === 4, mark: slid ? Math.min(1000, slid.round) : null });
    choices.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.strategy === now.strategy)));
    slider.max = String(frames.length - 1);
    slider.value = String(now.round);
    write(find("round-out"), String(now.round));
    if (slid) return steps.say([[0, ""]], 0);
    steps.show(STARTS.findLastIndex((from) => t >= from));
    steps.reveal(t >= DONE);
    steps.say(SAY, t);
  }

  // ---- Clock. It runs only while something moves in view. ----
  let frame = null, clock = 0, playing = false, visible = false, started = false;
  const ended = () => time >= TOTAL;
  function run(at) {
    frame = null;
    const gap = clamp((at - clock) / 1000, 0, 0.1);
    clock = at;
    if (playing && visible) {
      time = Math.min(TOTAL, time + gap);
      if (ended()) setPlaying(false);
    }
    let moving = false;
    Object.keys(goal).forEach((name) => {
      const left = goal[name] - view[name];
      if (Math.abs(left) < 0.0015) view[name] = goal[name];
      else { view[name] += left * (calm ? 1 : 1 - Math.exp(-gap * 10)); moving = true; }
    });
    paint();
    if ((visible && playing) || moving) wake(at);
  }
  function wake(at = performance.now()) { if (frame === null) { clock = at; frame = requestAnimationFrame(run); } }
  function setPlaying(on) { playing = on; steps.button(on ? "pause" : ended() ? "again" : "play"); wake(); }
  function goTo(at) { started = true; slid = null; time = at; setPlaying(false); }
  steps.ticks.forEach((tick, i) => tick.addEventListener("click", () => goTo(REST[i])));
  toggle.addEventListener("click", () => {
    if (calm) return goTo(ended() ? REST[0] : REST.find((at) => at > time + 0.01));
    started = true;
    slid = null;
    if (!playing && ended()) time = 0;
    setPlaying(!playing);
  });

  // ---- The reader's own choice of strategy and round ----
  function slide(strategy, round) {
    started = true;
    slid = { strategy, round: clamp(round, 0, framesOf(strategy).length - 1) };
    setPlaying(false);
  }
  choices.forEach((b) => b.addEventListener("click", () => slide(b.dataset.strategy, FIRST[b.dataset.strategy])));
  slider.addEventListener("input", () => slide(slid?.strategy ?? momentAt(time).strategy, +slider.value));

  // ---- The cube lets the field be turned and zoomed. The film plays on. ----
  const fingers = new Map();
  function close() {
    explore = false;
    cube.setAttribute("aria-pressed", false);
    stage.classList.remove("is-open");
    stage.tabIndex = -1;
    if (document.activeElement === reset) cube.focus({ preventScroll: true });
    reset.hidden = true;
    fingers.clear();
    Object.assign(goal, { turn: 0, lean: 0, zoom: 1 });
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
  const turnBy = (dx, dy) => { goal.turn -= dx * 0.007; goal.lean = clamp(goal.lean + dy * 0.006, -0.55, 0.6); wake(); };
  const zoomBy = (by) => { goal.zoom = clamp(goal.zoom * by, 0.6, 5); wake(); };
  cube.addEventListener("click", () => (explore ? close() : open()));
  reset.addEventListener("click", close);
  document.addEventListener("pointerdown", (e) => { if (explore && !root.contains(e.target)) close(); });
  stage.addEventListener("pointerdown", (e) => {
    if (!explore) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const at = [e.clientX, e.clientY];
    if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1], apart = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]);
      if (apart(was) > 10) zoomBy(apart(at) / apart(was));
    } else turnBy(at[0] - was[0], at[1] - was[1]);
    fingers.set(e.pointerId, at);
  });
  ["pointerup", "pointercancel"].forEach((type) => stage.addEventListener(type, (e) => fingers.delete(e.pointerId)));
  stage.addEventListener("wheel", (e) => {
    if (!explore) return;
    e.preventDefault();
    zoomBy(Math.exp(-clamp(e.deltaY, -60, 60) * 0.004));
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
    upright = W / H < 1.1;
    size = upright ? 1.22 : 1.06;
    fitted = new Map();
    places.clear();
    sheet.setAttribute("viewBox", `0 0 ${W} ${H}`);
    shade = "";
    gauge.aspect = W / H;
    gauge.updateProjectionMatrix();
    lamp.target.position.copy(P([0, 3.5]));
    lamp.position.copy(lamp.target.position).add(V(-7, 15, 6));
    station.position.copy(P(STATION));
    station.rotation.y = upright ? Math.PI / 2 : 0;
    soil.rotation.y = upright ? Math.PI / 2 : 0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    paint();
  }
  layout();
  setPlaying(false);
  document.fonts.ready.then(() => wake());
  new ResizeObserver(() => { if (stage.clientWidth !== W || stage.clientHeight !== H) layout(); }).observe(stage);
  new IntersectionObserver((entries) => {
    const seen = entries.at(-1).intersectionRatio;
    visible = seen >= 0.2;
    if (seen >= 0.5 && !started && !calm) { started = true; setPlaying(true); }
    else if (visible) wake();
    else if (explore && seen === 0) close();
  }, { threshold: [0, 0.2, 0.5] }).observe(stage);
  root.dataset.ready = "";
}
