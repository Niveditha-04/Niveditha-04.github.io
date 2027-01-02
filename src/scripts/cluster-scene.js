// The film on the grid computing page. It plays the four strategies that
// cluster-lifetime.js calculates, and every moment depends only on the time.
import {
  AmbientLight, BufferAttribute, BufferGeometry, Color, DirectionalLight, DynamicDrawUsage, Group, InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, PMREMGenerator, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, SphereGeometry, VSMShadowMap, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { writeBars } from "./cluster-bars.js";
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
const STARTS = [0, 22, 38, 52, 70.8];
const DONE = 99.4, TOTAL = 103;
const REST = [21.9, 36.7, 51.9, 70.7, TOTAL];
const SAY = [
  [0.2, "A hundred sensors stand in a field, each with its own battery."], [5, "Every round, each one sends a reading to the base station."],
  [11, "Each trip uses battery, and the far ones use the most."], [18.5, "The farthest sensor is empty at round 90."],
  [22.2, "Now all batteries are full again, and five sensors become leaders."], [26.5, "Each sensor sends its reading to the nearest leader."],
  [31, "The leader combines them into one packet."], [34.3, "Only that packet makes the long trip."],
  [38.2, "The same five leaders do this every round."], [41.8, "Their batteries fall fast while the others stay almost full."], [47.5, "This leader is empty at round 48, sooner than without groups."],
  [52.2, "Now five new sensors lead every round."], [57.4, "All batteries go down slowly, but not equally."], [67, "The first one is empty at round 472."],
  [71, "Last, the five fullest batteries lead each round."], [75.2, "A weaker battery is spared the long trip."], [79.4, "So all 100 batteries go down together."],
  [86.5, "The first battery is empty only at round 961."], [90.2, "The others are almost empty too, so very little was wasted."],
  [95, "Flat columns mean the work was shared, so this way lasts the longest."],
];
// Each strategy plays its first rounds slowly, each [from, to], then all the
// rounds up to its first empty battery.
const PLAYS = [
  { key: "direct", from: 0, slow: [[5.4, 11]], fast: [11.2, 18.5], beats: 4 },
  { key: "fixed", from: 22, kits: 24, slow: [[27.8, 38]], fast: [38.4, 47.5], beats: 6 },
  { key: "turns", from: 52, kits: 53, slow: [[53.8, 55.6], [55.6, 57.4], [57.4, 59.2]], fast: [59.2, 67], beats: 5 },
  { key: "energy", from: 70.8, kits: 71.8, slow: [[72.6, 74.4], [74.4, 76.2], [76.2, 78]], fast: [78, 86.5], beats: 6 },
];
const NAMES = { direct: "Direct", fixed: "Fixed leaders", turns: "Taking turns", energy: "Following the energy" };
// Parts of one round. Readings reach the leader, wait as one packet, and leave.
const PACKED = 0.5, LEAVES = 0.62;
const EXPLAIN = [[27.8, 0], [31.4, PACKED], [34.9, LEAVES], [38, 1]]; // the one round shown up close
const MOVES = [[0, "field"], [1.9, "corner"], [6.4, "field"], [16, "corner"], [22, "field"], [26.3, "group"], [34.4, "field"], [45.2, "first0"], [52, "field"], [64.8, "first57"], [70.8, "field"], [84.4, "first57"], [90, "field"]];
const FARTHEST = 1, SHOWN = 1; // the sensor followed in step one, and the group shown up close

// Sensors closer than a device is wide are drawn a little apart. The
// calculation keeps the real positions.
const AT = data.film.positions;
const DRAWN = (() => {
  const p = AT.map(([x, y]) => [(x - 50) / 10, (y - 50) / 10]), apart = 0.4;
  for (let n = 0; n < 200; n++) p.forEach((a, i) => p.slice(0, i).forEach((b) => {
    const dx = a[0] - b[0], dy = a[1] - b[1], d = Math.hypot(dx, dy) || 1e-6, push = (apart - d) / 2;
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
  const appear = play.kits ? over(t, play.kits, play.kits + 0.6) : 1;
  if (t < slow[0][0]) return { ...base, used: 0, round: 0, lead: frames[1], kit: appear, phase: null };
  const s = slow.findIndex(([, b]) => t < b), swaps = key === "turns" || key === "energy";
  if (s >= 0) {
    const [a, b] = slow[s], k = clamp((t - a) / (b - a));
    const e = EXPLAIN.findLastIndex(([at]) => t >= at), phase = key === "fixed" ? mix(EXPLAIN[e][1], EXPLAIN[e + 1][1], (t - EXPLAIN[e][0]) / (EXPLAIN[e + 1][0] - EXPLAIN[e][0])) : k;
    return { ...base, used: s + ease(k), round: s + 1, lead: frames[s + 1], kit: swaps ? Math.min(s ? over(t, a, a + 0.25) : 1, 1 - over(t, b - 0.2, b)) : 1, phase, slow: true };
  }
  const from = slow.length, usedAt = (at) => mix(from, last, over(at, fast[0], fast[1])), used = usedAt(t), round = clamp(Math.ceil(used), from, last);
  if (t >= fast[1]) return { ...base, done: [...done, key], used: last, round: last, lead: frames[last], kit: swaps ? over(t, fast[1], fast[1] + 0.3) : 1, phase: null, since: t - fast[1] };
  const long = (fast[1] - fast[0]) / play.beats, beat = Math.max(0, Math.floor((t - fast[0]) / long)), k = clamp((t - fast[0] - beat * long) / long);
  const held = clamp(Math.floor(usedAt(fast[0] + beat * long)) + 1, 1, last); // one round stands for the many that pass
  return { ...base, used, round, lead: frames[held], kit: swaps ? Math.min(over(k, 0, 0.12), 1 - over(k, 0.9, 1)) : 1, phase: k, beat };
}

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
  const tags = new Map();
  let taken = [], used = new Set();
  function label(key, text, point, { side = "top", cls = "", dx = 0, dy = 0, shown = 1, at } = {}) {
    let el = tags.get(key);
    if (!el) { el = document.createElement("span"); tags.set(key, el); layer.append(el); }
    used.add(key);
    if (el.textContent !== text) el.textContent = text;
    el.className = `film-label ${cls}`;
    const w = el.offsetWidth, h = el.offsetHeight;
    let px, py, x, y;
    if (at) [x, y] = at(w, h);
    else {
      const p = point.clone().project(camera);
      px = (p.x * 0.5 + 0.5) * W;
      py = (0.5 - p.y * 0.5) * H;
      x = clamp((side === "left" ? px - w - 8 : side === "right" ? px + 8 : px - w / 2) + dx, 0, W - w);
      y = (side === "top" ? py - h - 6 : side === "bottom" ? py + 6 : py - h / 2) + dy;
    }
    const free = (at || (px > -4 && px < W + 4)) && y >= 0 && y + h <= H && !taken.some((b) => x < b[2] + 6 && x + w > b[0] - 6 && y < b[3] + 2 && y + h > b[1] - 2);
    if (free && shown > 0.3) taken.push([x, y, x + w, y + h]);
    el.style.opacity = free ? shown : 0;
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    return free;
  }

  // ---- The camera is fitted to real points, so each subject fills the stage ----
  const tall = LOW + TALL;
  function pointsOf(name) {
    const around = ([a, b], r, high) => [[-r, -r], [r, -r], [-r, r], [r, r]].flatMap(([x, y]) => [P([a + x, b + y]), P([a + x, b + y], high)]);
    if (name === "corner") return around([DRAWN[FARTHEST][0] + 0.75, DRAWN[FARTHEST][1] + 0.9], 1.25, 1.5);
    if (name === "group") {
      const lead = framesOf("fixed")[1].memberLeader;
      return [...DRAWN.filter((_, i) => i === SHOWN || lead[i] === SHOWN).flatMap((at) => [P(at), P(at, tall * size)]), P(DRAWN[SHOWN], (tall + 1.45) * size)];
    }
    if (name.startsWith("first")) return around(DRAWN[+name.slice(5)], 1.15, 2.75);
    const corners = [[-5.1, -5.1], [5.1, -5.1], [-5.1, 5.1], [5.1, 5.1]].map((p) => P(p));
    const foot = [[-1.1, -1.1], [1.1, 1.1], [-1.1, 1.1], [1.1, -1.1]].map(([a, b]) => P([STATION[0] + a, STATION[1] + b]));
    return [...corners, ...foot, P(STATION, 4.75), P(upright ? [-5, 5] : DRAWN[FARTHEST], upright ? 1.2 : 2.75), P([-3.2, upright ? 5 : 1], upright ? 1.9 : 3)];
  }
  let fitted = new Map();
  function fit(name) {
    const key = `${name} ${view.turn} ${view.lean}`;
    if (fitted.has(key)) return fitted.get(key);
    if (fitted.size > 40) fitted = new Map();
    const points = pointsOf(name), far0 = name === "field", turn = (upright ? 0 : 0.1) + view.turn, lean = clamp((upright ? 0.9 : 0.7) - (far0 ? 0 : 0.12) + view.lean, 0.1, 1.5);
    const [left, right, top, bottom] = far0 ? (upright ? [6, 6, 44, 58] : [10, 16, 20, 30]) : upright ? [14, 14, 84, 20] : name === "corner" || name === "group" ? [150, W * 0.2, H < 320 ? 14 : 44, 16] : [W * 0.14, W * 0.14, H < 320 ? 14 : 44, 16];
    const way = V(Math.sin(turn) * Math.cos(lean), Math.sin(lean), Math.cos(turn) * Math.cos(lean)), target = points.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / points.length);
    let far = 110;
    for (let n = 0; n < 14; n++) {
      camera.position.copy(target).addScaledVector(way, far);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      const q = points.map((p) => p.clone().project(camera)), x = q.map((p) => p.x), y = q.map((p) => p.y), x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y);
      const ax = -1 + (2 * left) / W, bx = 1 - (2 * right) / W, ay = -1 + (2 * bottom) / H, by = 1 - (2 * top) / H, unit = far * Math.tan((camera.fov * Math.PI) / 360);
      const X = V(1, 0, 0).applyQuaternion(camera.quaternion), Y = V(0, 1, 0).applyQuaternion(camera.quaternion);
      far *= Math.max((x1 - x0) / (bx - ax), (y1 - y0) / (by - ay));
      target.addScaledVector(X, ((x0 + x1) / 2 - (ax + bx) / 2) * unit * camera.aspect).addScaledVector(Y, ((y0 + y1) / 2 - (ay + by) / 2) * unit);
    }
    const shot = { target, far, lean };
    fitted.set(key, shot);
    return shot;
  }
  // Returns how much each place is in view, from 0 to 1.
  function aim(t) {
    const i = slid ? 0 : MOVES.findLastIndex(([from]) => t >= from), k = i ? over(t, MOVES[i][0], MOVES[i][0] + 1.6) : 1, now = MOVES[i][1], was = i ? MOVES[i - 1][1] : now;
    const a = fit(was), b = fit(now), turn = (upright ? 0 : 0.1) + view.turn, lean = mix(a.lean, b.lean, k), far = (a.far * (b.far / a.far) ** k) / view.zoom, target = a.target.clone().lerp(b.target, k);
    camera.position.copy(target).addScaledVector(V(Math.sin(turn) * Math.cos(lean), Math.sin(lean), Math.cos(turn) * Math.cos(lean)), far);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    return (name) => (now === name ? k : 0) + (was === name && was !== now ? 1 - k : 0);
  }

  // ---- One moment of the film ----
  const o = new Object3D(), tone = new Color(), pale = new Color(COLORS.charge), strong = new Color(COLORS.lead);
  const random = seeded(5), jitter = range(SENSORS, (i) => (i === FARTHEST ? 0 : random()));
  const arc = (a, b, k, rise) => a.clone().lerp(b, k).setY(mix(a.y, b.y, k) + Math.sin(Math.PI * k) * rise);
  let shade = "";
  function paint() {
    const t = time, now = slid ? { strategy: slid.strategy, used: slid.round, round: slid.round, lead: framesOf(slid.strategy)[Math.max(1, slid.round)], kit: 1, phase: null, refill: 1, done: PLAYS.map((p) => p.key) } : momentAt(t);
    const frames = framesOf(now.strategy), low = frames[Math.floor(now.used)], high = frames[Math.ceil(now.used)], part = now.used % 1;
    const inView = aim(t), alone = inView("group"), leaders = now.lead.leaders, { phase } = now, direct = !leaders.length;
    const level = (i) => { const e = clamp(mix(low.energy[i], high.energy[i], part) / BATTERY); return now.before ? mix(clamp(now.before.energy[i] / BATTERY), 1, now.refill) : e; };
    const dead = (i) => !now.before && now.used % 1 === 0 && !low.alive[i];
    taken = [[0, 0, hud.offsetWidth, hud.offsetHeight], [W - (explore ? 96 : 48), H - 48, W, H]];
    used = new Set();

    const dots = [], put = (m, i) => { o.updateMatrix(); m.setMatrixAt(i, o.matrix); }, hide = (m, i) => { o.scale.setScalar(0); put(m, i); };
    const head = (i, y = tall + 0.1) => P(DRAWN[i], y * size), stack = (i) => head(i, tall + 1.06), dish = P(STATION, 2.5).add(upright ? V(0, 0, 0.5) : V(-0.5, 0, 0));
    const trail = (a, b, k, rise, gap, count, wide) => { const long = Math.max(1, a.distanceTo(b)); for (let n = 1; n <= count; n++) { const q = k - (n * gap) / long; if (q > 0) dots.push([arc(a, b, q, rise), wide * (1 - n / (count + 1)) * size]); } };
    const come = leaders.map(() => 0), all = leaders.map(() => 0);
    let line = 0;
    const join = (m, a, b) => { m.geometry.attributes.position.array.set([...a.toArray(), ...b.toArray()], line * 6); line++; };
    DRAWN.forEach((at, i) => {
      const full = level(i), g = leaders.indexOf(now.lead.memberLeader[i]), leads = leaders.includes(i), gone = dead(i);
      o.position.copy(P(at));
      o.rotation.set(0, upright ? 0 : (jitter[i] - 0.5) * 0.5, 0);
      o.scale.setScalar(size);
      put(bodies, i);
      bodies.setColorAt(i, tone.set(gone ? "#8d7f78" : "#ffffff"));
      o.position.y = LOW * size;
      o.scale.set(size, full * TALL * size, size).multiplyScalar(full > 0.004 ? 1 : 0);
      put(fills, i);
      fills.setColorAt(i, tone.copy(pale).lerp(strong, leads ? now.kit : 0));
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
    links.material.opacity = now.kit * (slid || phase !== null ? 0.75 : 0);

    kits.forEach((kit, g) => {
      kit.visible = g < leaders.length && now.kit > 0.01;
      if (kit.visible) { kit.position.copy(P(DRAWN[leaders[g]])); kit.scale.setScalar(size * mix(0.6, 1, now.kit)); }
    });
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
    [bodies, fills, empties, packets, tails, crosses].forEach((m) => { m.instanceMatrix.needsUpdate = true; });

    // Two distances on the ground, drawn only while the whole field is in view.
    const wide = inView("field"), q = upright ? 1.75 : 2.1, near = upright ? -5.45 : 5.5, tick = (a, b) => (upright ? [[a, b - 0.15], [a, b + 0.15]] : [[b - 0.15, a], [b + 0.15, a]]);
    rules.geometry.attributes.position.array.set([
      [q, 5], [q, 12.5], [q - 0.15, 5], [q + 0.15, 5], [q - 0.15, 12.5], [q + 0.15, 12.5],
      ...(upright ? [[-5, near], [5, near]] : [[near, -5], [near, 5]]), ...tick(-5, near), ...tick(5, near),
    ].flatMap((p) => P(p, 0.01).toArray()));
    rules.material.opacity = over(wide, 0.7, 1);
    [links, rules].forEach((m) => { m.geometry.attributes.position.needsUpdate = true; });

    const cast = `${leaders} ${now.kit > 0.5} ${upright} ${size}`;
    if (cast !== shade) { shade = cast; renderer.shadowMap.needsUpdate = true; }
    renderer.render(scene, camera);

    // ---- The words on the drawing ----
    const crown = (i) => P(DRAWN[i], (tall + (leaders.includes(i) ? 0.8 : 0.16)) * size);
    if (now.since !== undefined) {
      const i = DRAWN.findIndex((_, n) => dead(n));
const top = P(DRAWN[i], (tall + (leaders.includes(i) ? 1.1 : 0.42)) * size), c = top.clone().project(camera), half = (H * size * 0.2) / (camera.position.distanceTo(top) * Math.tan((camera.fov * Math.PI) / 360) * 2), cx = (c.x * 0.5 + 0.5) * W, cy = (0.5 - c.y * 0.5) * H;
      taken.push([cx - half, cy - half, cx + half, cy + half]);
      const beside = cx + half + 170 < W ? { side: "right", dx: half + 2 } : cx - half > 170 ? { side: "left", dx: -half - 2 } : { dy: -half };
      label("empty", `Empty at round ${FIRST[now.strategy]}`, top, { ...beside, cls: "is-key", shown: over(now.since, 0.1, 0.5) });
      // One neighbor shows how much the others still have, where there is room beside it.
      const shown = over(now.since, 1, 1.5) * (1 - over(wide, 0, 0.4));
      if (shown) ({ direct: [64, 10], fixed: [17, 12, 15, 7, 37], turns: [68, 84, 14, 15], energy: [68, 84, 14, 15] })[now.strategy].some((n) => label("beside", `${Math.round(level(n) * 100)}% left`, P(DRAWN[n], (LOW + TALL / 2) * size), { side: "right", dx: 8, shown }));
    }
    label("base", "Base station", P(STATION, upright ? 3.6 : 4.55), { side: upright ? "right" : "left", dx: upright ? 12 : -4, shown: over(wide, 0.7, 1) });
    // Up close, the station is out of view, so a label points the way.
    const close = 1 - over(wide, 0, 0.5);
    if (close > 0 && phase !== null && !explore) label("way", upright ? "Base station \u2191" : "Base station \u2192", null, { shown: close, at: (w, h) => (upright ? [W - w - 6, 8] : [W - w - 6, H * 0.42 - h / 2]) });
    if (!slid && t > 2.6 && t < 6.6) label("battery", "Battery", P(DRAWN[FARTHEST], (LOW + TALL * 0.5) * size), { side: "left", dx: -6, shown: Math.min(over(t, 2.8, 3.3), 1 - over(t, 6.2, 6.6)) });
    if (!slid && t > 5.9 && t < 7.4) { const k = phase / 0.7, a = head(FARTHEST); label("reading", "One reading", arc(a, dish, ease(k), a.distanceTo(dish) * 0.05), { side: "top", dy: -6, shown: Math.min(over(t, 5.9, 6.2), 1 - over(t, 7, 7.4)) }); }
    if (!slid && inView("group") > 0.5 && phase > PACKED && phase < LEAVES + 0.1) label("packet", "One packet", stack(SHOWN), { side: "right", dx: 26, cls: "is-key", shown: over(phase, PACKED, PACKED + 0.04) * (1 - over(phase, LEAVES + 0.04, LEAVES + 0.09)) });
    if ((now.slow || phase === null) && now.since === undefined && leaders.length) leaders.slice(0, upright && wide > 0.5 ? 2 : LEADERS).filter((i) => wide > 0.5 || i === SHOWN).forEach((i) => {
      if (!dead(i)) label(`lead${leaders.indexOf(i)}`, "Leader", phase === null || wide > 0.5 ? crown(i) : P(DRAWN[i], 0.3 * size), { side: phase === null || wide > 0.5 ? "top" : "right", dx: phase === null || wide > 0.5 ? 0 : 22, shown: now.kit });
    });
    label("far", "75 meters", P([q, 8.7]), { side: upright ? "right" : "bottom", cls: "is-soft", shown: over(wide, 0.8, 1) });
    label("side", "100 meters", upright ? P([0, near - 0.05]) : P([near + 0.05, 0]), { side: "bottom", cls: "is-soft", shown: over(wide, 0.8, 1) });
    tags.forEach((el, key) => { if (!used.has(key)) el.style.opacity = 0; });

    // ---- The words and bars around it ----
    hud.classList.toggle("is-over", wide < 0.99);
    const alive = low.alive.reduce((a, b) => a + b, 0), write = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    write(find("strategy-name"), NAMES[now.strategy]);
    write(find("round"), String(now.round));
    write(find("alive"), alive < SENSORS && !now.before ? `${alive} still working` : "");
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
    shade = "";
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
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
