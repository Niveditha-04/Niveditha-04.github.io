// The film on the grid computing page. A real field of 100 sensors, drawn to
// scale, with the base station well outside it. simulate() runs live on the
// page's own 100 positions: nothing here is a stored outcome.
import {
  AmbientLight, BoxGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Group, LineBasicMaterial,
  LineSegments, BufferGeometry, BufferAttribute, Mesh, MeshBasicMaterial, MeshStandardMaterial, PMREMGenerator, PerspectiveCamera,
  PlaneGeometry, SRGBColorSpace, Scene, ShadowMaterial, TorusGeometry, VSMShadowMap, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { BASE, FIELD, SENSORS, simulate } from "./cluster-lifetime.js";
import data from "../data/clusterLifetime.json";

const SCALE = 1 / 10; // metres to scene units
const INK = "#0a0a0a", ACCENT = "#e2652b", DEAD = "#600012", NEUTRAL = "#c9beb4", FLOOR_LINE = "#d8d2c9", PALE = "#fbe3d6";
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const over = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = (x, y, z) => new Vector3(x, y, z);
const POSITIONS = data.film.positions;
const MAX_HEIGHT = 1.35;

const NAMES = { direct: "Direct", fixed: "Fixed leaders", turns: "Taking turns", energy: "Following the energy" };

// ---- The timetable. Steps 1 and 2 show one round's pattern. Steps 3 to 5
// play through rounds 0 to the first death, slowing as it nears. ----
const STARTS = [0, 4.4, 9.4, 17.6, 26.6];
const DONE = 35.4, TOTAL = 37.4;
const REST = [4.3, 9.3, 17.5, 26.5, TOTAL];
const PLAN = [
  { strategy: "direct", from: STARTS[0], to: STARTS[1], round: 1 },
  { strategy: "fixed", from: STARTS[1], to: STARTS[2], round: 1 },
  { strategy: "fixed", from: STARTS[2], to: STARTS[3], round: "play" },
  { strategy: "turns", from: STARTS[3], to: STARTS[4], round: "play" },
  { strategy: "energy", from: STARTS[4], to: DONE, round: "play" },
];
const SAY = [
  [0.2, "Every sensor sends its own data to a distant station."], [4.6, "Now five leaders collect the data and send it on."],
  [9.6, "The leaders never change, so the first one dies at round 48."], [17.8, "When sensors take turns, the first loss comes at round 472."],
  [26.8, "When the fullest batteries lead, it comes at round 961."],
];

// ---- The frames of one strategy's run, computed live and cached. ----
const cache = new Map();
function framesOf(strategy) {
  if (!cache.has(strategy)) cache.set(strategy, simulate(POSITIONS, strategy, { record: true }).frames);
  return cache.get(strategy);
}
const firstRound = { direct: data.film.direct[0], fixed: data.film.fixed[0], turns: data.film.turns[0], energy: data.film.energy[0] };

// Which frame is shown during the narrated film, for one moment t.
function planAt(t) {
  const step = PLAN.findLast((p) => t >= p.from) ?? PLAN[0];
  const frames = framesOf(step.strategy);
  if (step.round !== "play") return { strategy: step.strategy, round: step.round, frame: frames[Math.min(step.round, frames.length - 1)] };
  const last = firstRound[step.strategy];
  const round = Math.round(last * over(t, step.from, step.to));
  return { strategy: step.strategy, round, frame: frames[Math.min(round, frames.length - 1)] };
}

function digit(text) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = 192;
  c.height = 72;
  g.font = `600 52px ${getComputedStyle(document.body).fontFamily}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#ffffff";
  g.fillText(text, 96, 40);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

export function start(root, steps) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const stage = find("stage"), layer = find("labels"), toggle = find("toggle"), cube = find("cube"), reset = find("reset");
  const hud = find("hud"), explorer = find("explorer"), slider = find("slider"), roundOut = find("round-out");
  const strategyButtons = [...root.querySelectorAll("[data-strategy]")];
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setClearColor("#ffffff");
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.prepend(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(20, 1, 1, 200);
  const studio = new PMREMGenerator(renderer);
  scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;
  studio.dispose();
  scene.add(new AmbientLight("#ffffff", 0.55));
  const lamp = new DirectionalLight("#ffffff", 1.45);
  lamp.position.set(-6, 14, 7);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.radius = 5;
  lamp.shadow.blurSamples = 16;
  lamp.shadow.bias = -0.0006;
  Object.assign(lamp.shadow.camera, { left: -14, right: 14, top: 18, bottom: -14, near: 1, far: 40 });
  scene.add(lamp);

  const floor = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ color: "#3a2a20", opacity: 0.14 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  scene.add(floor);
  // The field's own boundary, to scale.
  const half = (FIELD / 2) * SCALE;
  const bound = new LineSegments(new BufferGeometry().setFromPoints([V(-half, 0.002, -half), V(half, 0.002, -half), V(half, 0.002, -half), V(half, 0.002, half), V(half, 0.002, half), V(-half, 0.002, half), V(-half, 0.002, half), V(-half, 0.002, -half)]), new LineBasicMaterial({ color: FLOOR_LINE }));
  scene.add(bound);

  const model = new Group();
  scene.add(model);
  const solid = (color, roughness = 0.55, metalness = 0.05) => new MeshStandardMaterial({ color, roughness, metalness });
  const neutralMat = solid(NEUTRAL), deadMat = solid(DEAD, 0.5), accentMat = solid(ACCENT, 0.42);

  // One thin column per sensor, its height the share of battery left.
  const colGeo = new RoundedBoxGeometry(0.16, 1, 0.16, 2, 0.03);
  const columns = POSITIONS.map(([x, y]) => {
    const mesh = new Mesh(colGeo, neutralMat.clone());
    mesh.position.set((x - 50) * SCALE, 0, (y - 50) * SCALE);
    mesh.castShadow = mesh.receiveShadow = true;
    model.add(mesh);
    return mesh;
  });
  // A flat marker with a cross, shown once a sensor's battery is spent.
  const crossGeo = new BoxGeometry(0.24, 0.018, 0.045);
  const crosses = POSITIONS.map(([x, y]) => {
    const g = new Group();
    [0, Math.PI / 2].forEach((r) => { const bar = new Mesh(crossGeo, deadMat); bar.rotation.y = r; g.add(bar); });
    g.position.set((x - 50) * SCALE, 0.01, (y - 50) * SCALE);
    g.visible = false;
    model.add(g);
    return g;
  });
  // A ring around a leader's column, never color alone.
  const ringGeo = new TorusGeometry(0.17, 0.022, 10, 28).rotateX(Math.PI / 2);
  const rings = Array.from({ length: 5 }, () => { const m = new Mesh(ringGeo, accentMat); m.visible = false; model.add(m); return m; });

  // The base station, a small dark post with a dish, well outside the field.
  const baseGroup = new Group();
  const post = new Mesh(new RoundedBoxGeometry(0.22, 0.85, 0.22, 2, 0.03), solid("#3a332d", 0.5));
  post.position.y = 0.425;
  post.castShadow = true;
  const dish = new Mesh(new ConeGeometry(0.26, 0.2, 20, 1, true), solid("#55493e", 0.4));
  dish.position.y = 0.95;
  dish.rotation.x = Math.PI;
  dish.castShadow = true;
  baseGroup.add(post, dish);
  baseGroup.position.set((BASE[0] - 50) * SCALE, 0, (BASE[1] - 50) * SCALE);
  scene.add(baseGroup);

  // Lines from a member to its leader, or from any sensor straight to the base.
  const LINE_N = SENSORS;
  const lineGeom = new BufferGeometry();
  const linePos = new Float32Array(LINE_N * 2 * 3);
  lineGeom.setAttribute("position", new BufferAttribute(linePos, 3));
  const lines = new LineSegments(lineGeom, new LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.55 }));
  lines.frustumCulled = false;
  scene.add(lines);

  // ---- Labels, always facing the reader. ----
  const tags = new Map();
  function label(key, text, point, shown, cls = "") {
    let el = tags.get(key);
    if (!el) { el = document.createElement("span"); tags.set(key, el); layer.append(el); }
    if (el.textContent !== text) el.textContent = text;
    el.className = `film-label ${cls}`;
    const p = point.clone().project(camera);
    const x = (p.x * 0.5 + 0.5) * W - el.offsetWidth / 2, y = (0.5 - p.y * 0.5) * H - el.offsetHeight - 10;
    el.style.opacity = shown;
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  let W = 1, H = 1, time = calm ? TOTAL : 0;
  const home = { turn: 0.72, lean: 0.62 }, view = { turn: 0, lean: 0, zoom: 1 }, goal = { ...view };
  const middle = V(0, 0.3, (BASE[1] - 50) * SCALE * 0.22);
  let far = 16;

  function place(turn, lean, dist) {
    camera.position.set(Math.sin(turn) * Math.cos(lean), Math.sin(lean), Math.cos(turn) * Math.cos(lean)).multiplyScalar(dist).add(middle);
    camera.lookAt(middle);
    camera.updateMatrixWorld();
  }

  let explore = false, slid = null; // slid: an explicit {strategy, round} chosen by the reader, overrides the film's own time
  function currentState() {
    if (slid) { const frames = framesOf(slid.strategy); return { strategy: slid.strategy, round: slid.round, frame: frames[Math.min(slid.round, frames.length - 1)] }; }
    return planAt(time);
  }

  function paint() {
    const lean = clamp(home.lean + view.lean, 0.1, 1.45), turn = home.turn + view.turn;
    place(turn, lean, far / view.zoom);
    lamp.position.copy(camera.position).add(V(-5, 9, 4));
    const { strategy, round, frame } = currentState();

    let used = 0;
    columns.forEach((mesh, i) => {
      const alive = !!frame.alive[i], energyLeft = Math.max(0, frame.energy[i]);
      const isLeader = frame.leaders.includes(i);
      mesh.visible = alive;
      crosses[i].visible = !alive;
      if (!alive) return;
      const h = Math.max(0.02, (energyLeft / 0.5) * MAX_HEIGHT);
      mesh.scale.y = h;
      mesh.position.y = h / 2;
      mesh.material.color.set(isLeader ? ACCENT : NEUTRAL);
      if (isLeader && used < rings.length) {
        const ring = rings[used++];
        ring.visible = true;
        ring.position.set(mesh.position.x, 0.015, mesh.position.z);
      }
    });
    rings.forEach((ring, i) => { if (i >= used) ring.visible = false; });

    // Who sends to whom, this round.
    let seg = 0;
    const setSeg = (a, b) => {
      linePos[seg * 6] = a.x; linePos[seg * 6 + 1] = a.y + 0.05; linePos[seg * 6 + 2] = a.z;
      linePos[seg * 6 + 3] = b.x; linePos[seg * 6 + 4] = b.y + 0.05; linePos[seg * 6 + 5] = b.z;
      seg += 1;
    };
    if (frame.leaders.length === 0) {
      columns.forEach((mesh, i) => { if (frame.alive[i]) setSeg(mesh.position, baseGroup.position); });
    } else {
      columns.forEach((mesh, i) => {
        if (!frame.alive[i] || frame.leaders.includes(i)) return;
        const leaderIdx = frame.memberLeader[i];
        if (leaderIdx >= 0) setSeg(mesh.position, columns[leaderIdx].position);
      });
      frame.leaders.forEach((i) => setSeg(columns[i].position, baseGroup.position));
    }
    lineGeom.setDrawRange(0, seg * 2);
    lineGeom.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);

    label("base", "Base station", V(baseGroup.position.x, 1.25, baseGroup.position.z), 1);
    const aliveCount = frame.alive.reduce((a, b) => a + b, 0);
    if (hud) hud.textContent = `${NAMES[strategy]} \u00b7 Round ${round} \u00b7 ${aliveCount} of 100 alive`;

    if (!slid) {
      steps.show(STARTS.filter((from) => time >= from).length - 1);
      steps.reveal(time >= DONE);
      steps.say(SAY, time);
    }
    if (explorer) explorer.hidden = !(slid || time >= DONE);
  }

  // ---- Clock ----
  let frame = null, clock = 0, playing = false, visible = false, started = false;
  const ended = () => time >= TOTAL;
  function run(at) {
    frame = null;
    const gap = clamp((at - clock) / 1000, 0, 0.1);
    clock = at;
    if (playing && !slid) {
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
    if ((visible && playing) || moving) frame = requestAnimationFrame(run);
  }
  function wake() { if (frame === null) { clock = performance.now(); frame = requestAnimationFrame(run); } }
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

  // ---- The reader's own exploration, after the film ends. ----
  if (explorer) {
    const setStrategy = (strategy) => {
      const frames = framesOf(strategy);
      slid = { strategy, round: Math.min(slid?.round ?? 0, frames.length - 1) };
      strategyButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.strategy === strategy)));
      if (slider) { slider.max = String(frames.length - 1); slider.value = String(slid.round); }
      if (roundOut) roundOut.textContent = `Round ${slid.round}`;
      paint();
    };
    strategyButtons.forEach((b) => b.addEventListener("click", () => { playing = false; steps.button("again"); setStrategy(b.dataset.strategy); }));
    slider?.addEventListener("input", () => {
      if (!slid) setStrategy(strategyButtons[0]?.dataset.strategy ?? "direct");
      slid.round = Number(slider.value);
      if (roundOut) roundOut.textContent = `Round ${slid.round}`;
      paint();
    });
  }

  // ---- The cube lets the field be turned and zoomed. The film plays on. ----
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
  const fingers = new Map();
  const turnBy = (dx, dy) => { goal.turn -= dx * 0.007; goal.lean = clamp(goal.lean + dy * 0.006, 0.08 - home.lean, 1.45 - home.lean); wake(); };
  const zoomBy = (by) => { goal.zoom = clamp(goal.zoom * by, 0.55, 3.2); wake(); };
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
    const at = [e.clientX, e.clientY], dx = at[0] - was[0], dy = at[1] - was[1];
    if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1], apart = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]);
      if (apart(was) > 10) zoomBy(apart(at) / apart(was));
    } else turnBy(dx, dy);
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
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    far = Math.max(half * 2.6, (BASE[1] - 50) * SCALE * 1.05) / Math.tan((camera.fov * Math.PI) / 360) / Math.min(1, camera.aspect) + 2;
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    paint();
  }
  layout();
  setPlaying(false);
  document.fonts.ready.then(paint);
  new ResizeObserver(() => { if (stage.clientWidth !== W || stage.clientHeight !== H) layout(); }).observe(stage);
  new IntersectionObserver((entries) => {
    const seen = entries.at(-1).intersectionRatio;
    visible = seen >= 0.2;
    if (seen >= 0.5 && !started && !calm) { started = true; setPlaying(true); }
    else if (visible) wake();
    else if (explore && seen === 0) close();
  }, { threshold: [0, 0.2, 0.5] }).observe(stage);
}
