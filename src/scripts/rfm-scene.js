// The film on the fintech page. The first two steps are a real 3D plot of the
// customers in rfm-customers.js. The payments after it are flat and always face
// the reader. Every moment depends only on the time.
import {
  AmbientLight, CanvasTexture, CircleGeometry, DirectionalLight, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshMatcapMaterial, MeshStandardMaterial,
  PerspectiveCamera, RingGeometry, SRGBColorSpace, Scene, SphereGeometry, Vector3, WebGLRenderer,
} from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { CATEGORIES, DAYS, MOST, study } from "./rfm-customers.js";

const INK = "#0a0a0a", OTHER = "#4fa8d8", DEEP = ["#003839", "#016159", "#00928c", "#00959b"], GRID = "#e6e8e9";
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const over = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const V = (x, y, z) => new Vector3(x, y, z);
const rupees = (n) => `\u20b9${n.toLocaleString("en-IN")}`;

const STARTS = [0, 12.5, 23.5, 34.5];
const DONE = 46.5, TOTAL = 49;
const REST = [12.4, 23.4, 34.4, TOTAL];
const FLAT = STARTS[2] - 0.5; // from here on nothing can be turned
const BIGGER = 1; // how much a followed customer grows
const ONE = 23; // the customer that shows how a place is found
const SAY = [
  [0.3, "Each ball is one customer of a payment app."], [5.7, "Take one of them and ask three questions."],
  [7.3, "How long ago did they last pay?"], [8.9, "How many payments did they make?"], [10.5, "How much did they spend in total?"],
  [12.6, "Two customers have the same three values."], [14.6, "So they share one point, and one ball stands for both."],
  [17.9, "RFM gives each value a rank from 1 to 5."], [20.4, "Both get 3 3 3, so RFM can't tell them apart."],
  [23.6, "Now open the ten payments of each customer."], [25.2, "Customer A only pays bills."], [27.2, "Customer B pays bills, merchants and people."],
  [29.6, "Same days and same amounts. Only the purpose differs."],
  [34.6, "Sort the payments by what they were for."], [40.3, "Entropy adds up how mixed they are."],
  [42.2, "One category is no mix at all, so A has 0 bits."], [44.4, "Three categories are close to an even mix, so B has 1.57 bits."],
];

// ---- The space. Its origin is the nearest corner, and recent payments lie far from it. ----
const SIZE = { x: 4.6, y: 3.1, z: 3.7 };
const MAX = { recency: 60, spent: 15000, payments: 20 };
const at = {
  x: (recency) => SIZE.x * (0.5 - recency / MAX.recency),
  y: (spent) => (SIZE.y * spent) / MAX.spent,
  z: (payments) => SIZE.z * (0.5 - payments / MAX.payments),
};
const AXES = {
  x: { name: "Days since last payment", ticks: [60, 40, 20, 0], text: String },
  y: { name: "Total spent (\u20b9)", ticks: [0, 5000, 10000, 15000], text: (n) => n.toLocaleString("en-IN") },
  z: { name: "Number of payments", ticks: [0, 5, 10, 15, 20], text: String },
};
const CORNERS = [-1, 1].flatMap((a) => [0, 1].flatMap((b) => [-1, 1].map((c) => V((a * SIZE.x) / 2, b * SIZE.y, (c * SIZE.z) / 2))));
const HOME = { turn: -0.62, lean: 0.4 };

// A light gloss over a tile, a soft shine above and a little shade below. Its gradients are in RfmFilm.astro.
const GLOSS = '<rect width="24" height="24" rx="5" fill="url(#tile-gloss)"/><path d="M5 0H19A5 5 0 0 1 24 5V8.5C17 11.5 7 11.5 0 8.5V5A5 5 0 0 1 5 0Z" fill="url(#tile-shine)"/><rect x="0.5" y="0.5" width="23" height="23" rx="4.5" fill="none" stroke="url(#tile-edge)"/>';
const GLYPHS = {
  bills: '<rect width="24" height="24" rx="5" fill="#137990"/>' + GLOSS + '<path d="M7 4.5H17V19.6L15 18.1L13.5 19.6L12 18.1L10.5 19.6L9 18.1L7 19.6Z" fill="#fff"/><path d="M9.2 8.6H14.8M9.2 12.2H14.8" stroke="#137990" stroke-width="1.6"/>',
  shops: '<rect width="24" height="24" rx="5" fill="#34456b"/>' + GLOSS + '<path d="M5.8 9H18.2L19 19.5H5Z" fill="#fff"/><path d="M9 11V7.5a3 3 0 0 1 6 0V11" fill="none" stroke="#fff" stroke-width="1.7"/>',
  person: '<rect width="24" height="24" rx="5" fill="#7f9a80"/>' + GLOSS + '<circle cx="12" cy="8.4" r="3.3" fill="#fff"/><path d="M5.5 19C5.5 15.2 8.3 13 12 13S18.5 15.2 18.5 19Z" fill="#fff"/>',
};
GLYPHS.mark = `<circle cx="12" cy="12" r="11" fill="${DEEP[1]}"/>`;
const NAMES = { bills: "Bills and recharges", shops: "Merchants", person: "Person to person" };

// A followed customer carries this gradient, from petrol to sea blue, and it always faces the reader.
function gradient() {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = 256;
  const across = g.createLinearGradient(40, 200, 216, 56);
  DEEP.forEach((color, i) => across.addColorStop([0, 0.35, 0.75, 1][i], color));
  g.fillStyle = across;
  g.fillRect(0, 0, 256, 256);
  const shine = g.createRadialGradient(168, 82, 0, 168, 82, 70);
  shine.addColorStop(0, "rgba(255, 255, 255, 0.45)");
  shine.addColorStop(1, "rgba(255, 255, 255, 0)");
  g.fillStyle = shine;
  g.fillRect(0, 0, 256, 256);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  return map;
}

export function start(root, steps) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const stage = find("stage"), layer = find("labels"), toggle = find("toggle"), cube = find("cube"), reset = find("reset");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const customers = study(), pair = customers.slice(-2), shared = pair[0], score = shared.score.join(" ");

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setClearColor("#ffffff");
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  stage.prepend(canvas);
  const scene = new Scene(), camera = new PerspectiveCamera(22, 1, 1, 80);
  scene.add(new AmbientLight("#ffffff", 1.9));
  const lamp = new DirectionalLight("#ffffff", 2);
  scene.add(lamp);

  const lineMaterials = [];
  const lines = (segments, color, width) => {
    const material = new LineMaterial({ color, linewidth: width, depthWrite: false, transparent: true }), line = new LineSegments2(new LineSegmentsGeometry().setPositions(segments.flat().flatMap((p) => p.toArray())), material);
    lineMaterials.push(material);
    line.frustumCulled = false;
    line.renderOrder = color === GRID ? -2 : color === INK ? 1 : -1; // darker lines go over lighter ones
    scene.add(line);
    return line;
  };
  // The floor and each wall carry the ticks. Only the walls behind the dots show.
  const X = AXES.x.ticks.map(at.x), Y = AXES.y.ticks.map(at.y), Z = AXES.z.ticks.map(at.z), hx = SIZE.x / 2, hz = SIZE.z / 2;
  lines([...X.map((x) => [V(x, 0, -hz), V(x, 0, hz)]), ...Z.map((z) => [V(-hx, 0, z), V(hx, 0, z)])], GRID, 1);
  const walls = [-1, 1].flatMap((side) => [
    { axis: "x", side, line: lines([...Y.map((y) => [V(side * hx, y, -hz), V(side * hx, y, hz)]), ...Z.map((z) => [V(side * hx, 0, z), V(side * hx, SIZE.y, z)])], GRID, 1) },
    { axis: "z", side, line: lines([...Y.map((y) => [V(-hx, y, side * hz), V(hx, y, side * hz)]), ...X.map((x) => [V(x, 0, side * hz), V(x, SIZE.y, side * hz)])], GRID, 1) },
  ]);
  const axisLines = { x: lines([[V(0, 0, 0), V(1, 0, 0)]], "#6b7478", 1.5), y: lines([[V(0, 0, 0), V(1, 0, 0)]], "#6b7478", 1.5), z: lines([[V(0, 0, 0), V(1, 0, 0)]], "#6b7478", 1.5) };
  const rays = Array.from({ length: 4 }, () => lines([[V(0, 0, 0), V(1, 0, 0)]], INK, 1.6));
  const draw = (line, a, b) => line.geometry.setPositions([...a.toArray(), ...b.toArray()]);

  // One sphere for each customer, always where its own three values put it.
  const ball = new SphereGeometry(0.082, 32, 24), spot = new CircleGeometry(0.06, 24).rotateX(-Math.PI / 2);
  const blue = new MeshStandardMaterial({ color: OTHER, roughness: 0.6 }), teal = new MeshMatcapMaterial({ matcap: gradient(), transparent: true, depthTest: false }), under = new MeshBasicMaterial({ color: "#e1e4e5", depthWrite: false });
  const dots = customers.map((c, i) => {
    const group = new Group(), sphere = new Mesh(ball, blue), foot = new Mesh(spot, under);
    sphere.position.set(at.x(c.recency), at.y(c.monetary), at.z(c.frequency));
    foot.position.set(sphere.position.x, 0.004, sphere.position.z);
    group.add(sphere, foot);
    scene.add(group);
    return { sphere, foot, from: 1.3 + i * 0.085 };
  });
  // A thin stem shows which spot of the floor each ball stands over.
  const stems = lines(dots.slice(0, -1).map(({ sphere: { position: p } }) => [V(p.x, 0, p.z), p]), "#b9d9ea", 1);
  const [dotA, dotB] = dots.slice(-2), point = dotA.sphere.position;
  if (!point.equals(dotB.sphere.position)) throw new Error("The two customers must share one point");
  dotB.sphere.visible = dotB.foot.visible = false; // one sphere stands for both
  const ring = new Mesh(new RingGeometry(0.15, 0.178, 64), new MeshBasicMaterial({ color: INK, side: DoubleSide }));
  ring.position.copy(point);
  scene.add(ring);

  // ---- Everything written or flat, at one size on every stage ----
  const tags = new Map();
  let taken = [], later = [], used = new Set();
  function tag(key, make) {
    let el = tags.get(key);
    if (!el) { el = make(); tags.set(key, el); layer.append(el); }
    used.add(key);
    return el;
  }
  function text(key, words, x, y, shown, { cls = "", ax = 0, ay = 0, free = false, push } = {}) {
    const el = tag(key, () => document.createElement("span"));
    if (el.textContent !== words) el.textContent = words;
    if (el.dataset.cls !== cls) { el.dataset.cls = cls; el.className = `film-label ${cls}`; }
    const w = el.offsetWidth, h = el.offsetHeight;
    let left = x - ax * w, top = y - ay * h;
    if (free) { // in the space, an earlier label wins the room
      if (left > -14 && left + w < W + 14) left = clamp(left, 0, W - w);
      const open = (x0, y0, boxes) => x0 >= 0 && y0 >= 0 && x0 + w <= W && y0 + h <= H && !boxes.some((b) => x0 < b[2] + 5 && x0 + w > b[0] - 5 && y0 < b[3] + 1 && y0 + h > b[1] - 1);
      // The name of an axis moves outward until it is clear of every number, also of those still to come.
      if (push) for (let d = 0, x0 = left, y0 = top; d < 64; d += 3) {
        const px = x0 + push[0] * d > -40 && x0 + push[0] * d + w < W + 40 ? clamp(x0 + push[0] * d, 0, W - w) : x0 + push[0] * d, py = y0 + push[1] * d;
        if (open(px, py, [...taken, ...later])) { left = px; top = py; break; }
      }
      if (cls === "is-value") later.push([left, top, left + w, top + h]);
      if (!open(left, top, taken)) shown = 0;
      else if (shown > 0.3) taken.push([left, top, left + w, top + h]);
    }
    el.style.opacity = shown;
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    return [w, h];
  }
  function tile(key, category, x, y, size, shown) {
    const el = tag(key, () => {
      const box = document.createElement("span");
      box.className = "film-tile";
      box.innerHTML = `<svg viewBox="0 0 24 24">${GLYPHS[category]}</svg>`;
      return box;
    });
    el.style.width = el.style.height = `${size}px`;
    el.style.opacity = shown;
    el.style.transform = `translate(${x}px, ${y}px)`;
  }
  function rule(key, x, y, width, shown) {
    const el = tag(key, () => Object.assign(document.createElement("span"), { className: "film-rule" }));
    el.style.width = `${width}px`;
    el.style.opacity = shown;
    el.style.transform = `translate(${x}px, ${Math.round(y)}px)`;
  }

  // ---- Camera ----
  let W = 1, H = 1, narrow = false, fits = [];
  let time = calm ? TOTAL : 0;
  const view = { turn: 0, lean: 0, x: 0, y: 0, zoom: 1, room: 0, back: 0 }, goal = { ...view };
  const middle = V(0, SIZE.y / 2, 0);

  const screen = (p) => { const q = p.clone().project(camera); return [(q.x * 0.5 + 0.5) * W, (0.5 - q.y * 0.5) * H]; };
  function place(turn, lean, far, target = middle) {
    camera.position.set(Math.sin(turn) * Math.cos(lean), Math.sin(lean), Math.cos(turn) * Math.cos(lean)).multiplyScalar(far).add(target);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }
  // How far the camera stands, and how much the picture moves, for the box to fill one part of the stage.
  function fit([x0, y0, x1, y1]) {
    camera.clearViewOffset();
    const box = () => { const p = CORNERS.map(screen), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
    let near = 8, far = 60;
    for (let i = 0; i < 24; i++) {
      const mid = (near + far) / 2;
      place(HOME.turn, HOME.lean, mid);
      const b = box();
      if (b[2] - b[0] > x1 - x0 || b[3] - b[1] > y1 - y0) near = mid;
      else far = mid;
    }
    place(HOME.turn, HOME.lean, far);
    const b = box();
    return [far, (x0 + x1 - b[0] - b[2]) / 2, (y0 + y1 - b[1] - b[3]) / 2];
  }

  // The card with the shared measures, beside the space or under it.
  const cardBox = () => (narrow ? { x: 0, y: H - 148, w: W } : { x: W - clamp(W * 0.38, 232, 270), y: H / 2 - 82, w: clamp(W * 0.38, 232, 270) });

  // ---- The space at one moment ----
  function paintSpace(t, shown) {
    const match = over(t, STARTS[1], STARTS[1] + 1.4), [far, sx, sy] = fits[0].map((v, i) => mix(v, fits[1][i], match * (1 - view.room)));
    const lean = clamp(HOME.lean + view.lean, 0.03, 1.5), turn = HOME.turn + view.turn;
    camera.setViewOffset(W, H, -sx, -sy, W, H);
    camera.updateProjectionMatrix();
    const target = middle.clone().add(V(Math.cos(turn), 0, -Math.sin(turn)).multiplyScalar(view.x)).add(V(0, view.y, 0));
    place(turn, lean, (far * (1 + 0.14 * view.back)) / view.zoom, target);
    lamp.position.copy(camera.position).add(V(-4, 9, 0));

    const sideX = camera.position.x < 0 ? -1 : 1, sideZ = camera.position.z < 0 ? -1 : 1;
    walls.forEach(({ axis, side, line }) => { line.visible = side === -(axis === "x" ? sideX : sideZ); });
    // Each axis stands on the edge nearest the reader, so its numbers stay clear of the dots.
    const posts = [[sideX, -sideZ], [-sideX, sideZ]].map(([a, b]) => [a * hx, b * hz]).sort((a, b) => screen(V(a[0], 0, a[1]))[0] - screen(V(b[0], 0, b[1]))[0]);
    const [px, pz] = posts[0], ez = sideZ * hz, ex = sideX * hx, grow = over(t, 0, 1.1);
    const edges = { x: (v) => V(v, 0, ez), y: (v) => V(px, v, pz), z: (v) => V(ex, 0, v) };
    const ends = { x: [-hx, hx], y: [0, SIZE.y], z: [hz, -hz] };
    Object.entries(axisLines).forEach(([k, line]) => draw(line, edges[k](ends[k][0]), edges[k](mix(ends[k][0], ends[k][1], Math.max(grow, 0.001)))));
    dots.forEach(({ sphere, foot, from }, i) => {
      const k = over(t, from, from + 0.45);
      const one = i >= 40 ? 1 + BIGGER * match : 1;
      sphere.scale.setScalar(Math.max(k * one, 0.001));
      foot.scale.setScalar(Math.max(k, 0.001));
    });
    stems.visible = t > 4.6;
    stems.material.opacity = over(t, 4.6, 5.6);
    dotA.sphere.material = t >= STARTS[1] + 0.5 ? teal : blue;
    // First one customer is traced to the three axes, then the shared point.
    const first = t < STARTS[1] + 0.5, who = first ? customers[ONE] : shared, point = (first ? dots[ONE] : dotA).sphere.position;
    const gone = first ? 1 - over(t, STARTS[1], STARTS[1] + 0.4) : 1;
    const begin = first ? 5.7 : STARTS[1] + 0.5, asked = first ? [1.1, 1.6, 3.2, 4.8] : [1.2, 2, 2, 2];
    dots[ONE].sphere.material = first && t >= begin ? teal : blue;
    [dotA, dots[ONE]].forEach(({ sphere }) => { sphere.renderOrder = sphere.material === teal ? 4 : 0; }); // no stem crosses a followed customer
    dots[ONE].sphere.scale.multiplyScalar(first ? 1 + BIGGER * over(t, begin, begin + 0.6) * gone : 1);
    const ringed = over(t, begin, begin + 0.8) * gone;
    ring.position.copy(point);
    ring.visible = ringed > 0.01;
    ring.scale.setScalar(mix(2.6, 1.3, ringed));
    ring.quaternion.copy(camera.quaternion);
    const foot = V(point.x, 0, point.z);
    [[point, foot], [foot, edges.x(point.x)], [foot, edges.z(point.z)], [point, edges.y(point.y)]].forEach(([a, b], i) => {
      const k = over(t, begin + asked[i], begin + asked[i] + 0.8) * gone;
      rays[i].visible = k > 0.01;
      if (k > 0.01) draw(rays[i], a, a.clone().lerp(b, k));
    });
    canvas.style.opacity = shown;
    if (shown > 0.01) renderer.render(scene, camera);

    // Labels. Each one leans away from the middle of the box.
    taken = [];
    later = [];
    const [cx, cy] = screen(middle), hold = (k) => k * shown;
    const away = (k, v) => {
      const [x0, y0] = screen(edges[k](ends[k][0])), [x1, y1] = screen(edges[k](ends[k][1])), long = Math.hypot(x1 - x0, y1 - y0) || 1;
      let nx = (y1 - y0) / long, ny = -(x1 - x0) / long;
      if (nx * ((x0 + x1) / 2 - cx) + ny * ((y0 + y1) / 2 - cy) < 0) { nx = -nx; ny = -ny; }
      return [...screen(edges[k](v)), nx, ny];
    };
    const beside = (key, words, k, v, gap, opacity, cls) => { const [x, y, nx, ny] = away(k, v); text(key, words, x + nx * gap, y + ny * gap, hold(opacity), { cls, ax: (1 - nx) / 2, ay: (1 - ny) / 2, free: true, push: cls === "is-name" && [nx, ny] }); };
    const found = (i) => over(t, begin + asked[i] + 0.7, begin + asked[i] + 1.1) * gone, [sxp, syp] = screen(point);
    text("two", first ? "1 customer" : "2 customers", sxp - 19, syp - 4, hold(ringed), { cls: "is-over", ax: 1, ay: 1, free: true });
    beside("vx", `${who.recency} days`, "x", point.x, 9, found(1), "is-value");
    beside("vz", `${who.frequency} payments`, "z", point.z, 9, found(2), "is-value");
    beside("vy", rupees(who.monetary), "y", point.y, 9, found(3), "is-value");
    const named = over(t, 0.6, 1.2), wrap = (s) => s.replace(/^(Days since|Number of) /, "$1\n");
    Object.entries(AXES).forEach(([k, axis]) => axis.ticks.forEach((v, i) => {
      if (k !== "x" && k !== "z" && v === 0) return; // the floor is zero
      beside(`t${k}${i}`, axis.text(v), k, at[k](v), 9, named, "is-tick");
    }));
    beside("nx", wrap(AXES.x.name), "x", 0, 28, named, "is-name");
    beside("nz", wrap(AXES.z.name), "z", 0, 28, named, "is-name");
    { const [x, y] = screen(edges.y(SIZE.y)); text("ny", AXES.y.name, x - 34, y - 12, hold(named), { cls: "is-name", ay: 1, free: true }); }

    // The same values for both, side by side.
    const card = cardBox(), rows = [["Last payment", `${shared.recency} days ago`], ["Payments", `${shared.frequency}`], ["Total spent", rupees(shared.monetary)], ["RFM score", score]];
    const c1 = card.x + card.w - (narrow ? clamp(W * 0.3, 88, 120) : 84), c2 = card.x + card.w, line = 27, from = STARTS[1] + 3.4, seen = shown * (1 - view.room), head = seen * over(t, from, from + 0.5);
    text("ca", "A", c1, card.y, head, { cls: "is-head", ax: 1 });
    text("cb", "B", c2, card.y, head, { cls: "is-head", ax: 1 });
    text("cc", "Customer", card.x, card.y, head, { cls: "is-plain" });
    rows.forEach(([name, value], i) => {
      const at = from + (i === 3 ? 4.1 : 0.5 + i * 0.45), k = seen * over(t, at, at + 0.4), y = card.y + (i + 1) * line, short = value.replace(" ago", "");
      rule(`cr${i}`, card.x, y - 3, card.w, k);
      text(`cn${i}`, name, card.x, y + 1, k, { cls: i === 3 ? "is-head" : "is-plain" });
      text(`c1${i}`, short, c1, y + 1, k, { cls: i === 3 ? "is-head" : "is-plain is-dark", ax: 1 });
      text(`c2${i}`, short, c2, y + 1, k, { cls: i === 3 ? "is-head" : "is-plain is-dark", ax: 1 });
    });
  }

  // ---- The flat payments at one moment ----
  function paintRows(t, shown) {
    const open = STARTS[2], sum = STARTS[3], [sx, sy] = origin, low = H < 360, big = W > 900 && H >= 540;
    // A phone has no room for ten payments side by side, so each customer gets two rows of five.
    const two = narrow && H >= 440, pitch = W / 10, seats = two ? W / 5 : pitch, room = Math.min(pitch - (narrow ? 4 : 14), low ? 34 : big ? 64 : 46), size = two ? 38 : room, wide = seats >= 50;
    const nextA = two ? size + 44 : 0, nextB = two ? size + 8 : 0, under = two ? 22 : 38;
    const key = narrow ? 84 : 20, apart = nextA + size + (wide ? 86 : 68), top = Math.max(0, (H - 26 - apart - nextB - size - under - key) / 2), rowA = top + 26, rowB = rowA + apart, keyY = rowB + nextB + size + under;
    // The comparison after it, one line for each category.
    const cw = clamp(W * 0.31, 80, 200), col = (W - cw) / 2, head = 28, five = col < 210, step = five ? Math.min(20, (col - 8) / 5) : Math.min(big ? 30 : 22, (col - 20) / 10), little = step - 3;
    const talls = CATEGORIES.map((c) => (five && pair.some((p) => p.payments.filter((q) => q.category === c).length > 5) ? 2 : 1) * step), deep = talls.map((tall) => Math.max(narrow ? 76 : 0, tall + 44));
    const y0 = Math.max(0, (H - head - 34 - deep.reduce((a, b) => a + b) - (low ? 84 : 106)) / 2), colX = (who) => cw + who * col + (narrow ? 2 : 12);
    const rowY = (i) => y0 + head + 34 + deep.slice(0, i).reduce((a, b) => a + b, 0), end = rowY(3);
    const leave = over(t, sum, sum + 0.25), named = over(t, sum + 0.8, sum + 1.2), moved = t > sum + 0.5;
    // Customer B's payments wait below the table. Each shrinks up into a free lane, goes sideways and then up, so it crosses nothing.
    const laneY = end + 8, waitY = laneY + little + 8, wait = over(t, sum + 0.2, sum + 0.75), aside = over(t, sum + 0.1, sum + 0.5), closed = over(t, sum + 0.48, sum + 0.75), go = (i) => sum + 0.7 + i * 1.6;
    const lead = (who) => (who ? 2.9 : 0.5);

    pair.forEach((customer, who) => {
      const seat = { bills: 0, shops: 0, person: 0 };
      customer.payments.forEach(({ category, amount, ago }, i) => {
        const c = CATEGORIES.indexOf(category), n = seat[category]++, from = open + lead(who) + i * 0.12, k = over(t, from, from + 0.9), lift = who ? over(t, go(c), go(c) + 0.3) : 1;
        const g = who ? over(t, go(c) + 0.25, go(c) + 0.8) : over(t, sum + 0.4, sum + 0.95), up = who ? over(t, go(c) + 0.7, go(c) + 1.25) : over(t, sum + 0.1, sum + 0.45);
        const seatX = two ? i % 5 : i, seatY = two ? Math.floor(i / 5) : 0, full = who ? mix(size, room, aside) : size; // on a phone the two rows slide apart first, then close into one
        const rx = mix(seatX * seats + (seats - size) / 2, i * pitch + (pitch - room) / 2, who ? aside : 0), ry = who ? mix(mix(rowB, waitY, wait) + seatY * nextB * (1 - closed), laneY, lift) : rowA + seatY * nextA;
        const gx = colX(who) + (five ? n % 5 : n) * step, gy = rowY(c) + 8 + (five ? Math.floor(n / 5) * step : 0);
        const s = mix(mix(who ? size * 0.6 : 8, full, k), little, who ? lift : up);
        // Customer A's come out of the shared point. B's rise into place, clear of A's dates.
        const fromX = who ? rx + size * 0.2 : sx - 4, fromY = who ? ry + size * 0.6 : sy - 4;
        tile(`p${who}${i}`, category, mix(mix(fromX, rx, k), gx, g), mix(mix(fromY, ry, k), gy, up), s, shown * over(t, from, from + 0.25));
        if (!who && wide) {
          const d = over(t, open + 2.1, open + 2.6) * (1 - leave) * shown, x = (seatX + 0.5) * seats;
          text(`d${i}`, `Day ${DAYS - ago}`, x, ry + size + 7, d, { cls: "is-plain is-fine", ax: 0.5 });
          text(`m${i}`, rupees(amount), x, ry + size + 24, d, { cls: "is-plain is-fine is-dark", ax: 0.5 });
        }
      });
      const seen = over(t, open + lead(who), open + lead(who) + 0.5) * shown;
      text(`who${who}`, `Customer ${"AB"[who]}`, moved ? colX(who) : 0, moved ? y0 : (who ? rowB : rowA) - 26, seen * (moved ? named : 1 - leave), { cls: "is-head" });
    });
    if (!wide) text("same", "Same days and amounts", 0, rowA + size + 12, over(t, open + 4.6, open + 5.1) * (1 - leave) * shown, { cls: "is-plain" });

    CATEGORIES.forEach((category, i) => {
      const k = over(t, open + 5.3 + i * 0.25, open + 5.8 + i * 0.25) * shown, icon = 20;
      const lx = narrow ? 0 : i * (W / 3) + 4, ly = keyY + (narrow ? i * 28 : 0), g = +moved, calm = moved ? named : 1 - leave;
      const x = mix(lx, 0, g), y = mix(ly, rowY(i) + 8, g);
      tile(`l${i}`, category, x, y, icon, k * calm);
      text(`n${i}`, NAMES[category], narrow && g > 0.5 ? x : x + icon + 7, narrow && g > 0.5 ? y + icon + 2 : y + 1, k * calm, { cls: narrow && g > 0.5 ? "is-plain is-dark is-wrapped" : "is-plain is-dark" });
      rule(`g${i}`, 0, rowY(i), W, named * shown);
      const parts = over(t, go(i) + 1.25, go(i) + 1.6) * shown;
      pair.forEach((customer, who) => {
        const { shares, parts: bits } = customer.entropy, ty = rowY(i) + 11 + talls[i];
        const [w] = text(`s${who}${i}`, `${Math.round(shares[i] * 100)}%`, colX(who), ty, parts, { cls: "is-head" });
        text(`b${who}${i}`, `${bits[i] ? bits[i].toFixed(2) : 0} bits`, colX(who) + (narrow ? w + 6 : 44), ty, parts * over(t, sum + 5.9, sum + 6.5), { cls: "is-plain" });
      });
    });
    const last = over(t, sum + 7, sum + 7.6) * shown, known = over(t, sum + 1.05, sum + 1.5) * shown; // once the customer names are in place
    text("rs", "RFM score", 0, y0 + head + 5, known, { cls: "is-plain is-dark" });
    rule("gs", 0, y0 + head, W, known);
    rule("ge", 0, end, W, last);
    text("en", "Entropy", 0, end + 12, last, { cls: "is-head" });
    pair.forEach((customer, who) => {
      text(`r${who}`, score, colX(who), y0 + head + 5, known, { cls: "is-head" });
      text(`e${who}`, `${customer.entropy.total ? customer.entropy.total.toFixed(2) : 0} bits`, colX(who), end + 8, last, { cls: "is-big" });
    });
// Where both totals lie between no mix and an even one.
    const scaled = last * over(t, sum + 7.8, sum + 8.3), ly = end + 72;
    if (low) text("most", `The most possible with three categories is ${MOST.toFixed(3)} bits.`, 0, end + 46, scaled, { cls: "is-plain is-note" });
    else {
      rule("scale", 0, ly, W, scaled);
      text("none", "0, no mix", 0, ly + 9, scaled, { cls: "is-plain is-fine" });
      text("even", `${MOST.toFixed(3)}, an even mix`, W, ly + 9, scaled, { cls: "is-plain is-fine", ax: 1 });
      pair.forEach((customer, who) => {
        const k = over(t, sum + 8 + who * 2, sum + 9.2 + who * 2), x = 7 + (W - 14) * (customer.entropy.total / MOST) * k;
        tile(`em${who}`, "mark", x - 6, ly - 5.5, 12, scaled * over(t, sum + 7.9 + who * 2, sum + 8.2 + who * 2));
        text(`el${who}`, "AB"[who], x, ly - 26, scaled * over(t, sum + 7.9 + who * 2, sum + 8.2 + who * 2), { cls: "is-head", ax: 0.5 });
      });
    }
  }

  let origin = [0, 0];
  function paint() {
    // Once the payments are flat, the cube shows the space as it was before them.
    const t = held ? Math.min(time, REST[1]) : time, flat = over(t, STARTS[2], STARTS[2] + 0.8);
    used = new Set();
    if (flat < 1) paintSpace(t, 1 - flat);
    else canvas.style.opacity = 0;
    if (flat > 0) paintRows(t, 1);
    tags.forEach((el, key) => { el.hidden = !used.has(key); });
    steps.show(STARTS.filter((from) => t >= from).length - 1);
    steps.reveal(time >= DONE);
    steps.say(SAY, held ? SAY[6][0] + 1 : time);
  }

  // ---- Clock. It runs only while something changes in view. ----
  let frame = null, clock = 0, playing = false, visible = false, started = false, explore = false, held = false;
  const ended = () => time >= TOTAL;
  function run(now) {
    frame = null;
    const gap = clamp((now - clock) / 1000, 0, 0.1);
    clock = now;
    if (playing) {
      const before = time;
      time = Math.min(TOTAL, time + gap);
      // The visitor's zoom goes back with each new step and the turn stays. Before the flat payments, the view goes home.
      if (explore && !fingers.size && before < STARTS[1] && time >= STARTS[1]) Object.assign(goal, { x: 0, y: 0, zoom: 1, room: 0 });
      if (explore && time >= FLAT) close();
      if (ended()) setPlaying(false);
    }
    let moving = false;
    Object.keys(goal).forEach((name) => {
      const left = goal[name] - view[name];
      if (Math.abs(left) < 0.0015) view[name] = goal[name];
      else { view[name] += left * (calm ? 1 : 1 - Math.exp(-gap * 10)); moving = true; }
    });
    paint();
    if (visible && (playing || moving)) frame = requestAnimationFrame(run);
  }
  function wake() {
    if (frame !== null) return;
    clock = performance.now();
    frame = requestAnimationFrame(run);
  }
  function setPlaying(on) {
    playing = on;
    steps.button(on ? "pause" : ended() ? "again" : "play");
    wake();
  }
  function goTo(to) {
    started = true;
    time = to;
    setPlaying(false);
  }
  steps.ticks.forEach((tick, i) => tick.addEventListener("click", () => { if (held || REST[i] > FLAT + 0.5) close(); goTo(REST[i]); }));
  toggle.addEventListener("click", () => {
    if (held && (calm || !ended())) close();
    if (calm) return goTo(ended() ? REST[0] : REST.find((to) => to > time + 0.01));
    started = true;
    if (!playing && ended()) {
      time = goal.room = 0;
      held = false;
    }
    setPlaying(!playing);
  });

  // ---- The cube lets the space be turned, moved and looked at closely. The film plays on ----
  const fingers = new Map();
  function close() {
    if (!explore) return;
    explore = held = false;
    cube.setAttribute("aria-pressed", false);
    stage.classList.remove("is-open");
    stage.tabIndex = -1;
    if (document.activeElement === reset || document.activeElement === stage) cube.focus({ preventScroll: true });
    reset.hidden = true;
    fingers.clear();
    view.turn = ((view.turn + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; // the short way back
    Object.assign(goal, { turn: 0, lean: 0, x: 0, y: 0, zoom: 1, room: 0, back: 0 });
    wake();
  }
  function open() {
    explore = true;
    if (time >= FLAT && playing) time = STARTS[1]; // back to the space, where the film plays on
    held = time > REST[1];
    goal.back = 1; // room to turn
    goal.room = +held; // the card makes way for the space
    cube.setAttribute("aria-pressed", true);
    stage.classList.add("is-open");
    stage.tabIndex = 0;
    stage.focus({ preventScroll: true });
    reset.hidden = false;
    wake();
  }
  const turnBy = (dx, dy) => { goal.turn -= dx * 0.007; goal.lean = clamp(goal.lean + dy * 0.006, 0.03 - HOME.lean, 1.5 - HOME.lean); wake(); };
  function moveBy(dx, dy) {
    const k = ((fits[0][0] / view.zoom) * 2 * Math.tan((camera.fov * Math.PI) / 360)) / H;
    goal.x = clamp(goal.x - dx * k, -2.2, 2.2);
    goal.y = clamp(goal.y + dy * k, -1.5, 1.5);
    goal.room = 1;
    wake();
  }
  // The closest view still stands outside the box.
  const zoomBy = (by) => { goal.zoom = clamp(goal.zoom * by, 0.6, Math.min(4, fits[0][0] / 6.2)); if (goal.zoom > 1.1) goal.room = 1; wake(); };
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
    const to = [e.clientX, e.clientY], dx = to[0] - was[0], dy = to[1] - was[1];
    if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1], apart = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]);
      if (apart(was) > 10) zoomBy(apart(to) / apart(was));
      moveBy(dx / 2, dy / 2);
    } else (sideways ? moveBy : turnBy)(dx, dy);
    fingers.set(e.pointerId, to);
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
    const go = e.shiftKey ? (x, y) => moveBy(-x, -y) : turnBy;
    const act = { ArrowLeft: () => go(-30, 0), ArrowRight: () => go(30, 0), ArrowUp: () => go(0, -30), ArrowDown: () => go(0, 30), "+": () => zoomBy(1.25), "=": () => zoomBy(1.25), "-": () => zoomBy(0.8) }[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  });
  root.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

  // ---- Fitting the stage ----
  function layout() {
    W = stage.clientWidth || 1;
    H = stage.clientHeight || 1;
    narrow = W < 560;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    lineMaterials.forEach((m) => m.resolution.set(W, H));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    const foot = narrow ? 70 : 68, side = narrow ? 50 : 62;
    fits = narrow
      ? [fit([side, 40, W - 14, H - foot]), fit([side, 34, W - 14, H - 148 - 74])]
      : [fit([side, 36, W - 30, H - foot]), fit([side, 36, cardBox().x - 26, H - foot])];
    camera.setViewOffset(W, H, -fits[1][1], -fits[1][2], W, H);
    camera.updateProjectionMatrix();
    place(HOME.turn, HOME.lean, fits[1][0]);
    origin = screen(point);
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
