// The film on the smart wearables page. One arm, one watch and one desk from
// start to end. The six traces come from wrist-motion.js, which reads them off
// the animated wrist. No trained network runs here, so nothing is scored.
// One unit of the drawing is one centimeter.
import {
  BoxGeometry, BufferAttribute, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, EdgesGeometry, Euler, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, RepeatWrapping, Scene, ShadowMaterial, Shape, SphereGeometry,
  SRGBColorSpace, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { makeHand } from "./wrist-hand.js";
import { circle, LENGTH, lower, PEN, raise, RATE, reach, record, WATCH, WINDOW, wrist } from "./wrist-motion.js";

// Ask, Sense, Record, Read, Answer, Ignore.
const STARTS = [0, 9.4, 21.4, 33.6, 52.2, 59.6];
const REST = [9, 21, 33.2, 51.8, 59.2, 78]; // where a step button stops
const TOTAL = REST[5], ANSWER = 75;
const SLOW = 0.5; // the recorded movements play at half speed, so they can be followed
const FIRST = 5.6, WRITE = 23.8, AGAIN = 62.4; // when the circle, its recording and the reach for the pen begin
const MARKS = [1.12, 1.5, 1.88]; // three moments of the circle, at its right, its bottom and its left
const FOV = 20;
const SAGE = "#4b7a5f", DEEP = "#234a36", LAVENDER = "#8176b3", SLATE = "#6d7780", GHOST = "#c3c9cd", SKIN = "#bd9072";

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const over = (t, a, b) => ease((t - a) / (b - a));
const during = (t, a, b, fade = 0.4) => Math.min(over(t, a, a + fade), 1 - over(t, b - fade, b));

// ---- What the watch records ----
const SAMPLES = { circle: record(circle), reach: record(reach) };
// Every trace starts from its value at rest. Both movements share one scale.
const SCALE = [0.62, 0.62, 0.62, 1.35, 1.35, 1.35], ROWS = [28, 23.3, 18.6, 8.8, 4.5, 0.3]; // centimeters for each m/s² and each rad/s, and where each trace lies
const lifted = (kind, c, i) => (SAMPLES[kind][i][c] - SAMPLES[kind][0][c]) * SCALE[c];
const WIDE = 34, along = (seconds) => seconds / LENGTH * WIDE;
const MIDDLE = range(6, (c) => { const all = Object.keys(SAMPLES).flatMap((kind) => SAMPLES[kind].map((_, i) => lifted(kind, c, i))); return (Math.max(...all) + Math.min(...all)) / 2; });
// An illustrative filter. Each tile holds how much one trace changes inside one tenth of a second.
const TILES = 20, CHANGE = range(6, (c) => range(TILES, (b) => {
  const from = Math.round((WINDOW[0] + b * 0.1) * RATE), part = range(11, (i) => lifted("circle", c, from + i));
  return Math.max(...part) - Math.min(...part);
})), MOST = Math.max(...CHANGE.flat());

export async function start(root, steps) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const stage = find("stage"), layer = find("labels"), toggle = find("toggle"), cube = find("cube"), reset = find("reset");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const renderer = new WebGLRenderer({ antialias: true, alpha: false });
  renderer.setClearColor("#fff", 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.prepend(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(FOV, 1, 10, 2000);
  const room = new PMREMGenerator(renderer);
  scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.48;
  room.dispose();
  const sun = new DirectionalLight("#fff", 1.75);
  sun.position.set(-26, 70, 42);
  sun.target.position.set(6, 6, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 7;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 160 });
  const lamp = new DirectionalLight("#fff", 0); // follows the visitor around the back
  scene.add(sun, sun.target, lamp, lamp.target);

  const matte = (color, roughness = 0.6, more = {}) => new MeshStandardMaterial({ color, roughness, ...more });
  const solid = (geometry, material, parent = scene) => {
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const lines = [];
  const thread = (points, color, linewidth, parent = scene, more = {}) => {
    const line = new LineSegments2(new LineSegmentsGeometry().setPositions(points), new LineMaterial({ color, linewidth, transparent: true, ...more }));
    line.frustumCulled = false;
    lines.push(line);
    parent.add(line);
    return line;
  };
  // Words and drawings printed on the objects themselves, sharp enough to read up close.
  const prints = [];
  const printed = (width, height, paint) => {
    const sheet = document.createElement("canvas"), map = Object.assign(new CanvasTexture(sheet), { colorSpace: SRGBColorSpace, anisotropy: 16 });
    sheet.width = width;
    sheet.height = height;
    map.repaint = (...more) => {
      const g = sheet.getContext("2d");
      g.reset();
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineCap = g.lineJoin = "round";
      paint(g, (weight, px, style = "") => { g.font = `${style} ${weight} ${px}px ${getComputedStyle(stage).fontFamily}`; }, ...more);
      map.needsUpdate = true;
    };
    prints.push(map);
    return map;
  };
  const stroke = (g, points) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const flat = (w, d, map, parent, more = {}) => {
    const plane = new Mesh(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), new MeshStandardMaterial({ map, roughness: 0.85, ...more }));
    plane.receiveShadow = true;
    parent.add(plane);
    return plane;
  };
  const scatter = (geometry, material, parent, spots) => { // the same small part in many places
    const many = new InstancedMesh(geometry, material, spots.length), m = new Matrix4();
    spots.forEach(([x, y, z, turn = [0, 0, 0]], i) => many.setMatrixAt(i, m.makeRotationFromEuler(new Euler(...turn)).setPosition(x, y, z)));
    many.castShadow = many.receiveShadow = true;
    parent.add(many);
    return many;
  };
  const joined = (points) => points.slice(1).flatMap((p, i) => [...points[i].toArray(), ...p.toArray()]);

  // ---- The desk, the notebook and the pen ----
  const desk = new Mesh(new PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.13, depthWrite: false }));
  desk.receiveShadow = true;
  scene.add(desk);
  const book = new Group();
  book.position.set(20, 0, 4);
  book.rotation.y = 0.12;
  scene.add(book);
  const metal = matte("#c9ced2", 0.25, { metalness: 0.6 });
  solid(new RoundedBoxGeometry(17, 0.24, 21, 3, 0.11), matte("#7f9a8a", 0.7), book).position.y = 0.12;
  range(5, (i) => { solid(new RoundedBoxGeometry(16.3 - i * 0.03, 0.07, 20.2 - i * 0.04, 2, 0.03), matte(i % 2 ? "#f1efe8" : "#fbfaf6", 0.9), book).position.set(0.15, 0.275 + i * 0.07, 0); });
  flat(16.1, 20, printed(1610, 2000, (g, font) => {
    g.fillStyle = "#fdfcf9";
    g.fillRect(0, 0, 1610, 2000);
    g.lineWidth = 3;
    g.strokeStyle = "#d8e0e0";
    range(15, (i) => stroke(g, [[0, 260 + i * 118], [1610, 260 + i * 118]]));
    g.strokeStyle = "#e3c9c4";
    stroke(g, [[250, 0], [250, 2000]]);
    g.textAlign = "left";
    g.fillStyle = "#31453b";
    font(600, 104, "italic");
    g.fillText("Plants and light", 300, 200);
    font(500, 78, "italic");
    ["Leaves catch sunlight.", "With water and air, the", "plant turns it into sugar,", "which is its food."].forEach((line, i) => g.fillText(line, 300, 452 + i * 118));
    // A leaf under the sun, drawn by the student.
    g.strokeStyle = "#4b7a5f";
    g.lineWidth = 9;
    g.beginPath();
    g.moveTo(420, 1720);
    g.bezierCurveTo(430, 1330, 690, 1160, 1010, 1130);
    g.bezierCurveTo(990, 1450, 800, 1710, 420, 1720);
    g.stroke();
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(330, 1830);
    g.quadraticCurveTo(620, 1520, 1010, 1130);
    g.stroke();
    range(5, (i) => { const k = 0.28 + i * 0.13, x = 420 + 560 * k, y = 1725 - 575 * k; stroke(g, [[x, y], [x + 30, y - 135 + i * 12]]); stroke(g, [[x, y], [x + 140 - i * 10, y - 10]]); });
    g.strokeStyle = "#b9975a";
    g.beginPath();
    g.arc(1310, 1000, 78, 0, 7);
    g.stroke();
    range(12, (i) => { const a = i * Math.PI / 6; stroke(g, [[1310 + Math.cos(a) * 108, 1000 + Math.sin(a) * 108], [1310 + Math.cos(a) * 158, 1000 + Math.sin(a) * 158]]); });
  }), book).position.set(0.15, 0.6, 0);
  scatter(new TorusGeometry(0.42, 0.07, 10, 28), metal, book, range(19, (i) => [-8.1, 0.42, -9 + i]));
  const pen = new Group(), slate = matte("#48525a", 0.35);
  solid(new CylinderGeometry(0.42, 0.42, 8.9, 40).rotateZ(Math.PI / 2).translate(-0.85, 0, 0), slate, pen);
  solid(new CylinderGeometry(0.44, 0.44, 1.7, 40).rotateZ(Math.PI / 2).translate(4.45, 0, 0), matte("#343c42", 0.85), pen);
  scatter(new TorusGeometry(0.435, 0.025, 8, 40).rotateY(Math.PI / 2), matte("#59646c", 0.7), pen, range(7, (i) => [3.75 + i * 0.22, 0, 0]));
  solid(new CylinderGeometry(0.42, 0.13, 1.5, 40).rotateZ(Math.PI / 2).translate(6.05, 0, 0), metal, pen);
  solid(new CylinderGeometry(0.07, 0.03, 0.34, 20).rotateZ(Math.PI / 2).translate(6.95, 0, 0), matte("#8d9499", 0.3, { metalness: 0.7 }), pen);
  solid(new CylinderGeometry(0.46, 0.46, 0.5, 40).rotateZ(Math.PI / 2).translate(-5.2, 0, 0), metal, pen);
  solid(new CylinderGeometry(0.2, 0.2, 0.5, 24).rotateZ(Math.PI / 2).translate(-5.6, 0, 0), metal, pen);
  solid(new RoundedBoxGeometry(3.6, 0.12, 0.4, 3, 0.05).translate(-3.3, 0.6, 0), metal, pen);
  solid(new RoundedBoxGeometry(0.36, 0.3, 0.36, 3, 0.08).translate(-4.9, 0.5, 0), metal, pen);
  scene.add(pen);

  // ---- The arm ----
  const arm = new Group(), hand = makeHand(matte(SKIN, 0.58));
  arm.add(hand.mesh);
  scene.add(arm);
  // The sleeve fades into the white page past the elbow.
  const knit = [[3.05, -8.2], [3.45, -8.15], [3.6, -8.5], [3.5, -8.9], [3.62, -9.3], [3.52, -9.7], [3.64, -10.1], [3.54, -10.5], [3.66, -10.9], [3.9, -11.8], [4.15, -15], [4.5, -20], [4.9, -26], [5.2, -34], [5.4, -42]];
  const cloth = new LatheGeometry(range(85, (i) => { const at = i / 84 * (knit.length - 1), a = Math.floor(at), b = Math.min(a + 1, knit.length - 1); return new Vector2(mix(knit[a][0], knit[b][0], at - a), mix(knit[a][1], knit[b][1], at - a)); }), 56);
  const shades = [];
  for (let i = 0; i < cloth.attributes.position.count; i++) shades.push(1, 1, 1, 1 - ease((-cloth.attributes.position.getY(i) - 20) / 17));
  cloth.setAttribute("color", new BufferAttribute(new Float32Array(shades), 4));
  cloth.rotateZ(-Math.PI / 2).scale(1, 0.82, 1);
  const weave = printed(64, 64, (g) => {
    g.fillStyle = "#777";
    g.fillRect(0, 0, 64, 64);
    g.lineWidth = 13;
    [[0, 0], [0, 32], [0, 64], [0, -32]].forEach(([x, y]) => { g.strokeStyle = "#ddd"; stroke(g, [[x + 6, y + 4], [x + 32, y + 28], [x + 58, y + 4]]); });
  });
  weave.colorSpace = "";
  weave.wrapS = weave.wrapT = RepeatWrapping;
  weave.repeat.set(44, 50);
  const sleeve = solid(cloth, matte("#5d7f6c", 0.95, { vertexColors: true, transparent: true, side: DoubleSide, bumpMap: weave, bumpScale: 0.9 }), arm);
  sleeve.castShadow = false;

  // ---- The watch ----
  const watch = new Group();
  watch.position.copy(WATCH);
  arm.add(watch);
  const band = matte("#2c3532", 0.75), steel = matte("#b9c0c2", 0.28, { metalness: 0.75 });
  const strap = new LatheGeometry([[-1, 0], [-1, 0.16], [-0.94, 0.22], [0.94, 0.22], [1, 0.16], [1, 0], [-1, 0]].map(([x, y]) => new Vector2(1 + y / 2.4, x)), 96).rotateZ(-Math.PI / 2).scale(1.12, 2.14, 2.83);
  solid(strap, band, arm).position.x = WATCH.x;
  const around = (a, out = 0.1) => [WATCH.x, Math.cos(a) * (2.14 * 1.092 + out), Math.sin(a) * (2.83 * 1.092 + out), [Math.PI / 2 - Math.atan2(Math.cos(a) / 2.14, Math.sin(a) / 2.83), 0, 0]];
  scatter(new CylinderGeometry(0.13, 0.13, 0.05, 24), matte("#0f1413", 0.9), arm, range(7, (i) => around(1.75 + i * 0.17, 0.0)));
  const [, by, bz, bt] = around(Math.PI + 0.25, 0.12), buckle = new Group(); // it closes under the wrist
  buckle.position.set(WATCH.x, by, bz);
  buckle.rotation.set(...bt);
  arm.add(buckle);
  [[0, 0.75, 2.5, 0.2], [0, -0.75, 2.5, 0.2], [1.15, 0, 0.2, 1.6], [-1.15, 0, 0.2, 1.6], [0, 0, 0.16, 1.5]].forEach(([x, z, w, d]) => { solid(new RoundedBoxGeometry(w, 0.2, d, 3, 0.08), steel, buckle).position.set(x, 0, z); });
  solid(new RoundedBoxGeometry(3.9, 0.95, 3.5, 6, 0.44), steel, watch).position.y = -0.05;
  [-1, 1].forEach((side) => { solid(new RoundedBoxGeometry(0.9, 0.62, 2.35, 4, 0.25), band, watch).position.set(side * 2.05, -0.28, 0); });
  const crown = new Group();
  crown.position.set(0.5, 0.02, 1.86);
  watch.add(crown);
  solid(new CylinderGeometry(0.3, 0.3, 0.34, 40).rotateX(Math.PI / 2), steel, crown);
  scatter(new BoxGeometry(0.045, 0.06, 0.32), steel, crown, range(30, (i) => { const a = i * Math.PI / 15; return [Math.sin(a) * 0.31, Math.cos(a) * 0.31, 0, [0, 0, -a]]; }));
  solid(new RoundedBoxGeometry(0.85, 0.24, 0.16, 4, 0.08), steel, watch).position.set(-0.75, 0.02, 1.76);
  scatter(new CylinderGeometry(0.055, 0.055, 0.05, 16).rotateX(Math.PI / 2), matte("#232a2c", 0.9), watch, range(6, (i) => [-0.6 + i * 0.24, 0.02, -1.745]));
  // The raised edge that the screen sits in.
  const plate = (w, d, corner) => { const o = new Shape(), x = w / 2, z = d / 2; o.moveTo(-x + corner, -z); o.lineTo(x - corner, -z); o.quadraticCurveTo(x, -z, x, -z + corner); o.lineTo(x, z - corner); o.quadraticCurveTo(x, z, x - corner, z); o.lineTo(-x + corner, z); o.quadraticCurveTo(-x, z, -x, z - corner); o.lineTo(-x, -z + corner); o.quadraticCurveTo(-x, -z, -x + corner, -z); return o; };
  const edge3 = plate(3.72, 3.32, 0.62);
  edge3.holes.push(plate(3.36, 2.96, 0.5));
  solid(new ExtrudeGeometry(edge3, { depth: 0.24, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 12 }).rotateX(-Math.PI / 2), steel, watch).position.y = 0.33;

  // ---- Inside the watch. The layout is simplified, and both sensors are drawn larger than real ones ----
  const inside3 = new Group();
  inside3.position.y = 0.43;
  watch.add(inside3);
  flat(3.34, 2.94, printed(1336, 1176, (g, font) => {
    g.fillStyle = "#1f4436";
    g.fillRect(0, 0, 1336, 1176);
    g.strokeStyle = "#3b6b57";
    g.lineWidth = 7;
    range(9, (i) => { stroke(g, [[560, 120 + i * 20], [700 + i * 9, 120 + i * 20], [780 + i * 9, 200 + i * 20]]); stroke(g, [[560, 1060 - i * 20], [690 + i * 9, 1060 - i * 20], [760 + i * 9, 990 - i * 20]]); });
    range(8, (i) => stroke(g, [[860 + i * 32, 500], [860 + i * 32, 680]]));
    range(6, (i) => stroke(g, [[1200, 180 + i * 34], [1290, 180 + i * 34], [1290, 560]]));
    g.fillStyle = "#c9b27a";
    range(10, (i) => { g.beginPath(); g.arc(590, 340 + i * 54, 11, 0, 7); g.fill(); });
    [[60, 60], [1276, 60], [60, 1116], [1276, 1116]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 30, 0, 7); g.fill(); });
  }), inside3);
  scatter(new CylinderGeometry(0.065, 0.065, 0.04, 20), metal, inside3, [[-1.52, 0.03, -1.32], [1.52, 0.03, -1.32], [-1.52, 0.03, 1.32], [1.52, 0.03, 1.32]]);
  const cell = solid(new RoundedBoxGeometry(1.2, 0.16, 2.2, 3, 0.07), matte("#aeb6b8", 0.45, { metalness: 0.3 }), inside3);
  cell.position.set(-0.93, 0.1, 0);
  flat(1, 1.9, printed(500, 950, (g, font) => {
    g.fillStyle = "#e9ecec";
    g.fillRect(0, 0, 500, 950);
    g.translate(250, 475);
    g.rotate(-Math.PI / 2);
    g.fillStyle = "#3a4448";
    font(600, 150);
    g.fillText("Battery", 0, 0);
  }), cell).position.y = 0.086;
  scatter(new RoundedBoxGeometry(0.15, 0.08, 0.08, 2, 0.02), matte("#b59a6c", 0.5), inside3, [[0.05, 0.05, -1.1], [0.05, 0.05, -0.9], [0.05, 0.05, 0.98], [0.05, 0.05, 1.18], [1.5, 0.05, -0.1], [1.5, 0.05, 0.1], [0.3, 0.05, 0.02], [0.52, 0.05, 0.02], [0.02, 0.05, 0.2], [0.02, 0.05, -0.2]]);
  // Two sensors. Each carries its name and the kind of movement it feels.
  const chips = [["Accelerometer", SAGE, -0.7], ["Gyroscope", LAVENDER, 0.7]].map(([name, color, z], i) => {
    const group = new Group();
    group.position.set(0.86, 0.02, z);
    inside3.add(group);
    const skin = matte(color, 0.45, { emissive: color, emissiveIntensity: 0 });
    solid(new RoundedBoxGeometry(1.06, 0.2, 1.06, 4, 0.05), skin, group).position.y = 0.11;
    scatter(new RoundedBoxGeometry(0.09, 0.05, 0.05, 2, 0.015), metal, group, range(12, (n) => [n < 6 ? -0.56 : 0.56, 0.03, -0.4 + (n % 6) * 0.16]));
    const top = flat(1, 1, printed(700, 700, (g, font) => {
      g.fillStyle = color;
      g.fillRect(0, 0, 700, 700);
      g.fillStyle = g.strokeStyle = "#fff";
      font(600, i ? 104 : 88);
      g.fillText(name, 350, 560);
      g.lineWidth = 24;
      if (i) {
        g.beginPath();
        g.arc(350, 265, 130, -0.4, 4.6);
        g.stroke();
        stroke(g, [[285, 100], [338, 136], [292, 184]]);
        g.beginPath();
        g.arc(350, 265, 22, 0, 7);
        g.fill();
      } else {
        stroke(g, [[150, 265], [550, 265]]);
        stroke(g, [[215, 205], [150, 265], [215, 325]]);
        stroke(g, [[485, 205], [550, 265], [485, 325]]);
      }
    }), group, { emissive: "#fff", emissiveIntensity: 0, roughness: 0.5 });
    top.position.y = 0.213;
    return { group, skin };
  });

  const calls3 = [-6.2, 6.6].map((z, i) => thread([0.86, 0.68, i ? 1.25 : -1.25, 0.86, 0.68, z], i ? LAVENDER : SAGE, 2, watch));

  // The screen lifts off and leans back, so the inside can be seen.
  const lid = new Group();
  watch.add(lid);
  solid(new ExtrudeGeometry(plate(3.26, 2.86, 0.46), { depth: 0.14, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 4, curveSegments: 16 }).rotateX(-Math.PI / 2), matte("#101614", 0.12), lid).position.y = -0.07;
  solid(new RoundedBoxGeometry(2.7, 0.06, 2.3, 2, 0.02), matte("#39434a", 0.5), lid).position.y = -0.12;
  scatter(new BoxGeometry(0.06, 0.02, 0.22), matte("#c9b27a", 0.3, { metalness: 0.6 }), lid, range(8, (i) => [-0.35 + i * 0.1, -0.155, 0.9]));
  const dialled = printed(1024, 1024, (g, font, k = 0) => {
    g.translate(512, 512);
    g.globalAlpha = 1 - k;
    g.strokeStyle = "#8fa79a";
    range(60, (i) => { const a = i * Math.PI / 30, long = i % 5 ? 14 : 44; g.lineWidth = i % 5 ? 6 : 16; stroke(g, [[Math.sin(a) * (440 - long), -Math.cos(a) * (440 - long)], [Math.sin(a) * 440, -Math.cos(a) * 440]]); });
    g.strokeStyle = "#f3f6f4";
    g.lineWidth = 36;
    [[-1.05, 205], [0.95, 310]].forEach(([a, long]) => stroke(g, [[0, 0], [Math.sin(a) * long, -Math.cos(a) * long]]));
    g.fillStyle = "#a9dcbf";
    g.beginPath();
    g.arc(0, 0, 30, 0, 7);
    g.fill();
    g.fillStyle = "#c9d6cf";
    font(500, 84);
    g.fillText("Listening", 0, 250);
    g.globalAlpha = k;
    g.strokeStyle = "#a9dcbf";
    g.lineWidth = 62;
    g.beginPath();
    g.arc(0, -110, 210, 0, 7);
    g.stroke();
    g.fillStyle = "#fff";
    font(600, 190);
    g.fillText("Yes sent", 0, 310);
  });
  const glass = new Mesh(new PlaneGeometry(2.55, 2.55).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), new MeshBasicMaterial({ map: dialled, transparent: true }));
  glass.position.y = 0.116;
  lid.add(glass);
  let shown = 0;
  function face(sent) { // the clock turns into the answer that was sent
    const k = Math.round(sent * 8) / 8;
    if (k !== shown) dialled.repaint(shown = k);
  }
  // The watch buzzes once the answer has arrived.
  const buzz3 = new Group(), buzz = [-1, 1].flatMap((side) => [0, 1].map((n) => thread(joined(range(13, (i) => { const a = (i / 12 - 0.5) * (1.1 - n * 0.1); return new Vector3(side * Math.cos(a) * (3.9 + n), Math.sin(a) * (3.9 + n), 0); })), n ? "#8aa797" : DEEP, 3, buzz3, { depthTest: false })));
  scene.add(buzz3);

  // Three axes that belong to the watch. A straight arrow is acceleration along
  // one of them, and a ring is turning around it.
  const AXES = [["x", new Vector3(1, 0, 0)], ["y", new Vector3(0, 1, 0)], ["z", new Vector3(0, 0, 1)]], UP = new Vector3(0, 1, 0), LONG = [6.4, 5.4, 5.6];
  const axes = AXES.map(([, way]) => {
    const group = new Group(), green = matte(SAGE, 0.4), purple = matte(LAVENDER, 0.4, { transparent: true });
    group.quaternion.setFromUnitVectors(UP, way);
    group.position.y = 0.6;
    const shaft = solid(new CylinderGeometry(0.13, 0.13, 1, 16).translate(0, 0.5, 0), green, group), tip = solid(new ConeGeometry(0.42, 1.2, 24), green, group);
    const ring = new Group();
    solid(new TorusGeometry(1.35, 0.1, 12, 48, Math.PI * 1.55).rotateX(Math.PI / 2), purple, ring);
    solid(new ConeGeometry(0.34, 0.85, 20).translate(1.35, 0, 0).applyMatrix4(new Matrix4().makeRotationX(-Math.PI / 2)), purple, ring).position.z = -0.25;
    group.add(ring);
    watch.add(group);
    return { group, shaft, tip, ring, purple };
  });

  // ---- Posing it ----
  const WRITTEN = circle(LENGTH);
  function pose(now, aside = 0) {
    const { place, turn } = wrist(now);
    arm.position.copy(place).setX(place.x - aside);
    arm.quaternion.copy(turn);
    hand.bend({ point: now[9], open: now[10], grip: now[11] }, now[7], now[8]);
    arm.updateMatrixWorld(true);
  }
  // The fingertip's path while the circle is drawn.
  const path = range(361, (i) => { pose(circle(i / 360 * LENGTH)); return hand.tipOf(0); });
  const trail = thread(joined(path), SAGE, 4.5);
  const heart = path.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(path.length);
  // The pen waits where the fingers close, and then keeps its place in the hand.
  pose(reach(PEN.lift));
  const pinch = hand.tipOf(0).add(hand.tipOf(1)).multiplyScalar(0.5).add(hand.tipOf(4)).multiplyScalar(0.5);
  const lying = { place: new Vector3(pinch.x, 0.6 + 0.44, pinch.z), turn: new Quaternion().setFromAxisAngle(UP, 0.62) };
  const held = new Matrix4().copy(arm.matrixWorld).invert().multiply(new Matrix4().compose(lying.place, lying.turn, new Vector3(1, 1, 1)));

  // ---- The classroom screen ----
  const board = new Group(), BOARD = { w: 19, h: 13 };
  solid(new RoundedBoxGeometry(BOARD.w, BOARD.h, 0.7, 5, 0.3), matte("#39434a", 0.4), board);
  solid(new CylinderGeometry(0.32, 0.32, 60, 24).translate(0, -30 - BOARD.h / 2, -0.3), matte("#b9c0c2", 0.4), board);
  solid(new RoundedBoxGeometry(2.6, 3.4, 0.5, 3, 0.15), matte("#9aa3a6", 0.5), board).position.set(0, -BOARD.h / 2 + 1.2, -0.5);
  solid(new SphereGeometry(0.07, 16, 12), matte("#8fd0aa", 0.3, { emissive: "#8fd0aa" }), board).position.set(BOARD.w / 2 - 0.5, -BOARD.h / 2 + 0.19, 0.34);
  const SHEET = [2200, 1480], spotOn = (x, y, z = 0.5) => new Vector3((x / SHEET[0] - 0.5) * (BOARD.w - 0.8), (0.5 - y / SHEET[1]) * (BOARD.h - 0.8), z);
  const paper = new Mesh(new PlaneGeometry(BOARD.w - 0.8, BOARD.h - 0.8), new MeshBasicMaterial({ map: printed(...SHEET, (g, font) => {
    g.fillStyle = "#fff";
    g.fillRect(0, 0, ...SHEET);
    g.fillStyle = "#1b1f1d";
    font(600, 236);
    g.fillText("Do plants", 1100, 210);
    g.fillText("need light?", 1100, 480);
    g.lineWidth = 9;
    g.strokeStyle = "#b9c4be";
    [[110, "Yes"], [1140, "No"]].forEach(([x, word]) => {
      g.beginPath();
      g.roundRect(x, 720, 950, 620, 80);
      g.stroke();
      font(600, 220);
      g.fillText(word, x + 660, 1042);
    });
    g.lineWidth = 46;
    g.strokeStyle = "#8b979c";
    g.beginPath();
    g.arc(370, 1030, 140, 0, 7);
    g.stroke();
    stroke(g, [[1290, 910], [1510, 1150]]);
    stroke(g, [[1510, 910], [1290, 1150]]);
  }) }));
  paper.position.z = 0.36;
  board.add(paper);
  board.traverse((o) => { o.castShadow = false; });
  scene.add(board);
  const YES = spotOn(370, 1030, 0.6), chosen = new Mesh(new PlaneGeometry(950 / SHEET[0] * (BOARD.w - 0.8), 620 / SHEET[1] * (BOARD.h - 0.8)), new MeshBasicMaterial({ color: "#8fc2a5", transparent: true, depthWrite: false }));
  chosen.position.copy(spotOn(585, 1030, 0.42));
  board.add(chosen);

  // ---- The six traces ----
  const panel = new Group();
  scene.add(panel);
  const grounds = ROWS.map((y) => thread([0, y, 0, WIDE, y, 0], "#dde2e4", 1, panel));
  const ticks = thread(range(4, (i) => [along(i), -2.6, 0, along(i), -3.3, 0]).flat(), SLATE, 1.5, panel), base = thread([0, -2.6, 0, WIDE, -2.6, 0], SLATE, 1.5, panel);
  const spot = (kind, c, i) => new Vector3(along(i / RATE), ROWS[c] + lifted(kind, c, i) - MIDDLE[c], 0);
  const drawn = (kind, color, width, z) => range(6, (c) => { const line = thread(joined(range(SAMPLES[kind].length, (i) => spot(kind, c, i))), color ?? (c < 3 ? SAGE : LAVENDER), width, panel); line.position.z = z; return line; });
  const traces = { circle: drawn("circle", null, 2.8, 0.1), reach: drawn("reach", null, 2.8, 0.2) };
  const heads = range(6, (c) => solid(new SphereGeometry(0.42, 24, 16), matte(c < 3 ? SAGE : LAVENDER, 0.35), panel));
  heads.forEach((head) => { head.castShadow = false; });
  const link = thread(range(6 * 24, () => 0), GHOST, 1.5); // from the watch to the moment being written

  // Three moments, marked through all six traces.
  const moments = MARKS.map((at) => ({ at, line: thread([along(at), -2.6, 0, along(at), 36, 0], SLATE, 1.4, panel, { dashed: true, dashSize: 0.7, gapSize: 0.5 }), dots: range(6, (c) => { const dot = solid(new SphereGeometry(0.4, 20, 14), matte("#fff", 0.4), panel); dot.position.copy(spot("circle", c, Math.round(at * RATE))).setZ(0.25); dot.castShadow = false; return dot; }) }));
  moments.forEach(({ line }) => line.computeLineDistances());

  // The window is a clear block of time that all six traces pass through.
  const frame3 = new Group(), TOP = 35.8, LOW = -2.6, DEEP_BOX = 3.4, size3 = new BoxGeometry(along(2), TOP - LOW, DEEP_BOX);
  const rim = thread([...new EdgesGeometry(size3).attributes.position.array], DEEP, 1.8, frame3);
  panel.add(frame3);
  // The filter is a narrow frame that slides over all six traces at once and leaves tiles behind them.
  const pitch = along(0.1), bar = (wide, color, width) => thread([...new EdgesGeometry(new BoxGeometry(wide, TOP - LOW - 1.6, DEEP_BOX + 0.6)).attributes.position.array], color, width, panel);
  const sieve = bar(pitch * 1.15, DEEP, 3), reader = bar(0.5, "#1b1f1d", 2.6);
  const tiles = new InstancedMesh(new RoundedBoxGeometry(pitch * 0.94, 3.9, 1, 2, 0.08).translate(0, 0, 0.5), matte("#fff", 0.6, { transparent: true }), 6 * TILES);
  tiles.frustumCulled = false;
  tiles.receiveShadow = true;
  range(6 * TILES, (n) => tiles.setColorAt(n, new Color("#fff")));
  panel.add(tiles);
  const passed = new Mesh(new PlaneGeometry(1, TOP - LOW).translate(0.5, 0, 0), new MeshBasicMaterial({ color: "#1b1f1d", transparent: true, opacity: 0, depthWrite: false }));
  panel.add(passed);
  const ways = [1, -1].map((way) => {
    const group = new Group(), ink = matte("#2b3236", 0.5);
    const shaft = solid(new CylinderGeometry(0.2, 0.2, 1, 20).translate(0, 0.5, 0).rotateZ(-Math.PI / 2), ink, group), tip = solid(new ConeGeometry(0.65, 1.6, 28).rotateZ(-Math.PI / 2), ink, group);
    panel.add(group);
    if (way < 0) group.rotation.y = Math.PI;
    return { group, shaft, tip };
  });
  const PALE = new Color("#f3f5f4"), FULL = [new Color("#7aa98e"), new Color("#a297d1")], matrix = new Matrix4(), tone = new Color();

  // The six shapes a student can draw in the paper's classroom, and a blank for no gesture.
  const shelf3 = new Group(), SHAPES = ["circle", "cross", "right", "left", "up", "down", "none"], ROUND = 1.2;
  scene.add(shelf3);
  const hoop = new TorusGeometry(ROUND, 0.27, 16, 64), rod = (long) => new CylinderGeometry(0.27, 0.27, long, 20);
  const tokens = SHAPES.map((shape) => {
    const group = new Group(), tile = matte("#eef1ef", 0.55), ink = matte("#7b868b", 0.45);
    solid(new RoundedBoxGeometry(4.2, 4.2, 0.8, 5, 0.38), tile, group);
    const sign = new Group();
    sign.position.z = 0.5;
    group.add(sign);
    if (shape === "circle") solid(hoop, ink, sign);
    else if (shape === "cross") [1, -1].forEach((way) => { solid(rod(3), ink, sign).rotation.z = way * Math.PI / 4; });
    else if (shape === "none") range(4, (n) => [-1, 0, 1].forEach((m) => { const a = n * Math.PI / 2, dash = solid(new RoundedBoxGeometry(0.55, 0.16, 0.16, 2, 0.06), ink, sign); dash.position.set(Math.cos(a) * m * 0.95 - Math.sin(a) * 1.35, Math.sin(a) * m * 0.95 + Math.cos(a) * 1.35, 0); dash.rotation.z = a; }));
    else {
      solid(rod(1.7).translate(0, -0.55, 0), ink, sign);
      solid(new ConeGeometry(0.8, 1.3, 28).translate(0, 0.9, 0), ink, sign);
      sign.rotation.z = { up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 }[shape];
    }
    shelf3.add(group);
    return { group, tile, ink };
  });
  const flyer = solid(hoop, matte(SAGE, 0.4)); // the circle on its way to the teacher
  [shelf3, flyer].forEach((part) => part.traverse((o) => { o.castShadow = false; }));

  // ---- Small print beside the traces, for a close look ----
  const fine = ["Along the arm", "Out of the screen", "Across the wrist"].flatMap((way, c) => [[c, `${way}, in m/s²`], [c + 3, `Around ${["the arm", "the screen's axis", "the wrist's width"][c]}, in rad/s`]]).map(([c, text]) => {
    const plane = new Mesh(new PlaneGeometry(14, 1.4), new MeshBasicMaterial({ transparent: true, depthWrite: false, map: printed(1200, 120, (g, font) => { g.textAlign = "right"; g.fillStyle = "#4d575c"; font(500, 78); g.fillText(text, 1190, 62); }) }));
    plane.position.set(-8.4, ROWS[c], 0.4);
    panel.add(plane);
    return plane;
  });

  // ---- The camera ----
  // A frame is a list of points that must fit the stage, seen from one side.
  let W = 1, H = 1, time = 0, place = {}, frames = {};
  const goal = { x: 0, y: 0, zoom: 1, room: 1 }, view = { ...goal }, spin = new Quaternion(), wanted = new Quaternion(), twist = new Quaternion();
  let swirl = 1;
  const from = (yaw, tilt) => new Vector3(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt));
  function fit(points, yaw, tilt, [left, right, top, bottom]) {
    const away = from(yaw, tilt), side = new Vector3().crossVectors(UP, away).normalize(), up = new Vector3().crossVectors(away, side);
    const middle = points.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(points.length), tall = Math.tan(FOV * Math.PI / 360);
    let far = 100;
    for (let round = 0; round < 40; round++) {
      const at = points.map((p) => { const d = p.clone().sub(middle), deep = (far - d.dot(away)) * tall; return [d.dot(side) / (deep * W / H), d.dot(up) / deep]; });
      const xs = at.map((p) => p[0]), ys = at.map((p) => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const roomX = [-1 + 2 * left / W, 1 - 2 * right / W], roomY = [-1 + 2 * bottom / H, 1 - 2 * top / H];
      const grow = Math.max((x1 - x0) / (roomX[1] - roomX[0]), (y1 - y0) / (roomY[1] - roomY[0]));
      far *= mix(1, grow, 0.8);
      middle.addScaledVector(side, ((x0 + x1) / 2 - (roomX[0] + roomX[1]) / 2) * far * tall * W / H * 0.8).addScaledVector(up, ((y0 + y1) / 2 - (roomY[0] + roomY[1]) / 2) * far * tall * 0.8);
    }
    return { middle, far, yaw, tilt };
  }
  const SHOTS = [[0, "ask"], [9.6, "ask"], [11.4, "inside"], [21.6, "inside"], [23.6, "write"], [33.8, "write"], [35.4, "read"], [47.2, "read"], [48.4, "pick"], [52.4, "pick"], [54.4, "reply"], [60.2, "reply"], [62.2, "write"], [70.2, "write"], [71.8, "all"]];
  function aim(t) {
    const next = SHOTS.findIndex(([at]) => at > t), b = frames[SHOTS.at(next === -1 ? -1 : next)[1]], a = frames[SHOTS.at(next === -1 ? -1 : next - 1)[1]];
    const k = next === -1 ? 1 : over(t, SHOTS[next - 1][0], SHOTS[next][0]), now = { middle: a.middle.clone().lerp(b.middle, k) };
    ["far", "yaw", "tilt"].forEach((name) => { now[name] = mix(a[name], b[name], k); });
    now.far *= view.room;
    const back = from(now.yaw, now.tilt).multiplyScalar(now.far);
    twist.setFromAxisAngle(UP, -2 * Math.PI * ease(swirl)).premultiply(spin).invert();
    // Turning the drawing one way is moving the camera the other way around it.
    const side = new Vector3().crossVectors(UP, back).normalize(), face3 = new Matrix4().makeBasis(side, new Vector3().crossVectors(back, side).normalize(), back.clone().normalize());
    const look = new Quaternion().setFromRotationMatrix(face3), turned = look.clone().multiply(twist).multiply(look.clone().invert());
    camera.position.copy(back.applyQuaternion(turned)).add(now.middle);
    camera.quaternion.copy(turned.multiply(look));
    camera.zoom = view.zoom;
    camera.setViewOffset(W, H, -view.x * view.zoom, view.y * view.zoom, W, H);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }
  const ends = new Vector3(), AHEAD = new Vector3(0.2, -0.5, -0.84);
  const seen = (p) => { ends.copy(p).project(camera); return [(ends.x + 1) / 2 * W, (1 - ends.y) / 2 * H]; };
  const onPanel = (x, y, z = 0) => panel.localToWorld(new Vector3(x, y, z));

  // ---- The drawing ----
  const HOVER = raise(1), [SLIDE, TURN] = [13.2, 15.9], sway = (t, at) => Math.sin(2 * Math.PI * clamp((t - at) / 2)) * during(t, at, at + 2, 0.3);
  function bodyAt(t) {
    if (t < FIRST) return raise((t - 4.1) / 1.5);
    if (t < STARTS[1]) return circle(t - FIRST);
    if (t < WRITE) { // the wrist slides along itself, and then it turns
      const now = [...HOVER], long = Math.hypot(now[0] - now[3], now[1] - now[4], now[2] - now[5]);
      range(3, (i) => { const step = (HOVER[i] - HOVER[i + 3]) / long * 2.4 * sway(t, SLIDE); now[i] += step; now[i + 3] += step; });
      now[6] += 24 * sway(t, TURN);
      return now;
    }
    if (t < 59.8) return circle((t - WRITE) * SLOW);
    if (t < AGAIN) return lower((t - 59.8) / 1.5);
    return reach((t - AGAIN) * SLOW);
  }
  const moment = (t) => clamp((t - (t < STARTS[5] + 0.8 ? WRITE : AGAIN)) * SLOW, 0, LENGTH);
  const faint = (line, k, width) => { line.visible = k > 0.005; line.material.opacity = k; if (width) line.material.linewidth = width * place.pen; };
  const dim = (mesh, k) => { mesh.visible = k > 0.01; mesh.material.transparent = true; mesh.material.opacity = k; };
  function draw(t) {
    const aside = 60 * over(t, 33.8, 35.2) * (1 - over(t, 52.3, 53.8)); // the arm makes room while its traces are read
    pose(bodyAt(t), aside);
    book.position.x = 20 - aside;
    const carried = (t - AGAIN) * SLOW > PEN.lift;
    if (carried) new Matrix4().multiplyMatrices(arm.matrixWorld, held).decompose(pen.position, pen.quaternion, new Vector3());
    else { pen.position.copy(lying.place).setX(lying.place.x - aside); pen.quaternion.copy(lying.turn); }

    // 1. The question, and the circle drawn in the air.
    const wall = (1 - over(t, 9.6, 10.6)) + over(t, place.beside ? 53 : 52.3, place.beside ? 53.6 : 53) * (1 - over(t, 59.8, 60.8)) + over(t, 71, 72), [x, y, z, size] = t > 65 ? place.last : place.board;
    board.visible = wall > 0.01;
    board.position.set(x, y + (1 - wall) * -3, z);
    board.scale.setScalar(size * mix(0.9, 1, wall));
    board.updateMatrixWorld(true);
    fade(board, wall);
    const hint = during(t, 3, 5.2), got = over(t, 54.7, 55.2) * (1 - over(t, 59.8, 60.4));
    dim(chosen, Math.max(hint * 0.3, got * 0.45));
    const first = t < STARTS[2], drawing = clamp(first ? (t - FIRST) / LENGTH : (t - WRITE) * SLOW / LENGTH);
    trail.geometry.instanceCount = Math.round(360 * drawing);
    faint(trail, drawing === 0 ? 0 : 1 - (first ? over(t, 9.4, 10.2) : over(t, 33.8, 34.8)), 4.5);

    // 2. The watch opens. A slide wakes one sensor, a turn wakes the other.
    const lifted3 = over(t, 10.9, 12.3) * (1 - over(t, 21.6, 22.6));
    lid.position.set(-5.6 * lifted3, 0.5 + 2.2 * Math.sin(lifted3 * 1.9), 0.2 * lifted3);
    lid.rotation.set(0.15 * lifted3, 0, -0.3 * lifted3);
    inside3.visible = lifted3 > 0.001;
    const wakes = [during(t, SLIDE - 0.3, SLIDE + 2.3), during(t, TURN - 0.3, TURN + 2.3)], all = over(t, 18.4, 19.2) * (1 - over(t, 21.4, 22));
    chips.forEach(({ group, skin }, i) => { const k = Math.max(wakes[i], all); skin.emissiveIntensity = k * 0.35; group.scale.setScalar(1 + wakes[i] * 0.12); });
    axes.forEach(({ group, shaft, tip, ring, purple }, i) => {
      const own = over(t, 18.3 + i * 0.3, 19 + i * 0.3) * (1 - over(t, 21.4, 22)), grown = Math.max(own, i === 0 ? Math.max(...wakes) : 0), long = LONG[i] * grown;
      const straight = Math.max(own, i === 0 ? wakes[0] : 0), spun = Math.max(own, i === 0 ? wakes[1] : 0);
      group.visible = grown > 0.01;
      shaft.visible = tip.visible = straight > 0.01 || spun > 0.01;
      shaft.scale.y = Math.max(long - 1, 0.01);
      tip.position.y = Math.max(long - 0.6, 0);
      tip.scale.setScalar(Math.max(grown, 0.01));
      ring.visible = spun > 0.01;
      ring.position.y = long * 0.62;
      ring.scale.setScalar(Math.max(spun, 0.01));
      ring.rotation.y = (i === 1 ? -1.1 : 0) - (1 - spun) * 3.2 + (i === 0 ? sway(t, TURN) * 0.9 : 0); // the arrowhead ends up in front
      purple.opacity = spun;
    });
    const calls = Math.min(1, over(t, 56.7, 57.1)) * (1 - over(t, 59.8, 60.3));
    buzz.forEach((line) => faint(line, calls, 3));
    calls3.forEach((line) => faint(line, over(t, 12.3, 12.8) * (1 - over(t, 18, 18.3)), 2));
    buzz3.position.copy(watch.getWorldPosition(new Vector3()));
    face(over(t, 55.3, 56.2) * (1 - over(t, 59.8, 60.6)));

    // 3. Six traces, written while the wrist moves.
    const end = place.beside ? 1 - over(t, 70, 70.8) : 1; // an upright stage has no room for them at the very end
    const laid = over(t, 22.8, 23.6) * (1 - during(t, 52.4, 62, 0.7)) * end, at = moment(t), again = t >= STARTS[5] + 0.8, step = at * RATE;
    [...grounds, ticks, base].forEach((line) => faint(line, laid));
    traces.circle.forEach((line, c) => {
      line.geometry.instanceCount = again ? 300 : Math.round(step);
      line.material.color.set(c < 3 ? SAGE : LAVENDER).lerp(tone.set(again ? GHOST : c < 3 ? DEEP : "#453c7c"), again ? 1 : over(t, 37.6, 39)); // the circle stays behind in gray
      faint(line, t >= WRITE ? laid : 0, again ? 2 : 2.8);
    });
    traces.reach.forEach((line) => { line.geometry.instanceCount = Math.round(step); faint(line, t > AGAIN ? end : 0, 2.8); });
    const kind = again ? "reach" : "circle", writing = (at > 0 && at < LENGTH) ? 1 : 0, i = Math.min(Math.round(step), LENGTH * RATE), points = [];
    heads.forEach((head, c) => { head.visible = writing === 1; head.position.copy(spot(kind, c, i)); head.position.z = 0.3; });
    if (writing) {
      const a = watch.getWorldPosition(new Vector3()), b = onPanel(along(at), -2.6), lift = new Vector3().addVectors(a, b).multiplyScalar(0.5).add(new Vector3(0, place.bow, 4));
      const bow = (k) => a.clone().multiplyScalar((1 - k) ** 2).addScaledVector(lift, 2 * k * (1 - k)).addScaledVector(b, k * k);
      range(24, (n) => points.push(...bow(n / 24).toArray(), ...bow((n + 1) / 24).toArray()));
      link.geometry.setPositions(points);
    }
    faint(link, writing * 0.9);
    moments.forEach(({ at: when, line, dots }) => { const k = marked(t, when); faint(line, k * 0.8); dots.forEach((dot) => { dot.visible = k > 0.01; dot.scale.setScalar(k || 0.001); }); });
    fine.forEach((plane) => dim(plane, laid * (explore ? over(view.zoom, 1.7, 2.3) : 0)));

    // 4. The window, a filter that leaves tiles, and two readings of them.
    const boxed = during(t, 34.8, 53, 0.9), middle3 = along((WINDOW[0] + WINDOW[1]) / 2), halfway = (TOP + LOW) / 2;
    frame3.visible = boxed > 0.01;
    frame3.position.set(middle3 - (1 - over(t, 34.8, 36.2)) * along(0.5), halfway, -DEEP_BOX / 2 + 0.9);
    faint(rim, boxed, 1.8);
    const sweep = clamp((t - 37.6) / 4), depth = -DEEP_BOX / 2 + 0.9;
    sieve.position.set(along(WINDOW[0] + 0.05 + sweep * 1.9), halfway, depth);
    faint(sieve, during(t, 37.1, 42.2, 0.5), 3);
    const left = 1 - over(t, 52.2, 53);
    tiles.visible = t > 37.5 && left > 0.01;
    tiles.material.opacity = left;
    range(6, (c) => range(TILES, (b) => {
      const born = ease(sweep * 1.05 * TILES - b), much = CHANGE[c][b] / MOST;
      tiles.setMatrixAt(c * TILES + b, matrix.makeScale(born || 0.0001, born || 0.0001, mix(0.25, 2.1, much) * born || 0.0001).setPosition(along(WINDOW[0] + 0.05 + b * 0.1), ROWS[c], -2.3));
      tiles.setColorAt(c * TILES + b, tone.copy(PALE).lerp(FULL[c < 3 ? 0 : 1], Math.sqrt(much)));
    }));
    tiles.instanceMatrix.needsUpdate = tiles.instanceColor.needsUpdate = true;
    const reads = [clamp((t - 43.2) / 1.9), clamp((t - 45.7) / 1.9)], back = t >= 45.5;
    reader.position.set(along(back ? WINDOW[1] - reads[1] * 2 : WINDOW[0] + reads[0] * 2), halfway, depth);
    faint(reader, back ? during(t, 45.5, 47.9, 0.25) : during(t, 43, 45.4, 0.25), 2.6);
    passed.position.set(along(back ? WINDOW[1] - reads[1] * 2 : WINDOW[0]), halfway, 0.95);
    passed.scale.x = Math.max(along(2) * reads[back ? 1 : 0], 0.01);
    dim(passed, (back ? during(t, 45.5, 48, 0.3) : during(t, 43, 45.4, 0.3)) * 0.09);
    ways.forEach(({ group, shaft, tip }, w) => {
      const k = reads[w], long = along(2) * k;
      group.visible = k > 0.01 && left > 0.5;
      group.position.set(along(WINDOW[w]), -6.3 - w * 2.3, 0.5);
      shaft.scale.x = Math.max(long - 1.4, 0.01);
      tip.position.x = Math.max(long - 0.75, 0.1);
      tip.scale.setScalar(Math.min(1, k * 6));
    });

    // The closest of seven choices lights up. A circle is sent, and no gesture sends nothing.
    const last = t > 65, held3 = last ? over(t, 70.9, 71.9) : over(t, 47.8, 48.8) * (1 - over(t, place.beside ? 52.4 : 52.9, place.beside ? 53 : 53.6)), lit = last ? over(t, 72.3, 72.8) : over(t, 49.5, 50);
    const grid = !last && place.grid;
    shelf3.visible = held3 > 0.01;
    shelf3.position.set(...(last ? place.choices : place.shelf));
    shelf3.scale.setScalar(grid ? panel.scale.x * 1.5 : last && place.beside ? 1 : panel.scale.x);
    tokens.forEach(({ group, tile, ink }, n) => {
      group.position.set(...(grid ? [n === 6 ? 0 : (n % 2 - 0.5) * 4.9, 7.35 - Math.floor(n / 2) * 4.9, 0] : [(n - 3) * 4.8, 0, 0]));
      const won = n === (last ? 6 : 0) ? lit : 0, k = ease(held3 * 2.2 - n * 0.2);
      group.scale.setScalar(Math.max(k * (1 + won * 0.16), 0.001));
      tile.color.set("#eef1ef").lerp(tone.set(last ? "#39434a" : "#cfe3d7"), won);
      ink.color.set("#7b868b").lerp(tone.set(last ? "#ffffff" : SAGE), won);
    });
    shelf3.updateMatrixWorld(true);
    const fly = over(t, 52.5, 54.7), from3 = tokens[0].group.localToWorld(new Vector3(0, 0, 0.6)), to3 = board.localToWorld(YES.clone());
    flyer.visible = t > 52.45 && t < 60.6;
    flyer.position.copy(from3.lerp(to3, fly));
    flyer.position.y += Math.sin(Math.PI * fly) * 3;
    flyer.position.z += Math.sin(Math.PI * fly) * 6;
    flyer.scale.setScalar(mix(shelf3.scale.x * 1.16, place.board[3] * 1.0, fly) * (1 - over(t, 59.8, 60.5)) || 0.001);
  }
  const marked = (t, when) => over(t, WRITE + when / SLOW, WRITE + when / SLOW + 0.3) * (1 - over(t, 33.8, 34.8));
  function fade(group, k) {
    group.traverse((o) => {
      if (!o.material) return;
      o.material.transparent = k < 1;
      o.material.opacity = k;
    });
  }

  // ---- Words ----
  const labels = new Map();
  function label(text, [x, y], alpha, side = 0, kind = "", id = `${kind}|${text}`) {
    let l = labels.get(id);
    if (explore && (x < 0 || x > W || y < 0 || y > H)) alpha = 0; // its object has left the view
    if (alpha < 0.01) { if (l) l.p.style.visibility = "hidden"; return; }
    if (!l) {
      const p = document.createElement("p");
      p.className = `scene-label ${kind}`;
      layer.append(p);
      labels.set(id, l = { p, text: null, w: 0, h: 0 });
    }
    if (l.text !== text) { l.p.textContent = l.text = text; l.w = 0; }
    if (!l.w) { l.w = l.p.offsetWidth; l.h = l.p.offsetHeight; }
    const left = clamp(x - l.w * (1 - side) / 2, 2, Math.max(2, W - l.w - 2)), top = clamp(y - l.h / 2, 0, H - l.h);
    l.p.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    l.p.style.opacity = alpha.toFixed(3);
    l.p.style.visibility = "visible";
    l.used = true;
  }
  const near = (point, dx, dy) => { const [x, y] = seen(point); return [x + dx, y + dy]; };
  function write(t) {
    labels.forEach((l) => { l.used = false; });
    const bold = "is-strong", facing = !explore || new Vector3(0, 0, 1).dot(camera.getWorldDirection(new Vector3())) < -0.3 ? 1 : 0;
    const near3 = explore ? 1 - over(view.zoom, 1.6, 2.3) : 1; // up close the objects speak for themselves
    // One plain sentence at a time says what is happening.
    const still3 = explore ? 1 - over(Math.max(view.zoom - 1, Math.abs(view.x) / 200, Math.abs(view.y) / 200), 0.05, 0.3) : 1;
    const say = (text, from, to, kind = bold) => label(W < 420 ? text.replace(", ", ",\n") : text, [W / 2, place.head], during(t, from, to, 0.3) * still3, 0, kind, `say-${from}`);
    say("The teacher asks a question", 0.3, 2.9);
    say("A circle means yes, a cross means no", 3, 5.3);
    say("The student answers with a circle", 5.5, 9.8);
    say("Two sensors sit inside the watch", 10.9, 12.9);
    say("Slide the wrist, and the accelerometer reacts", 13, 15.5, "is-strong is-sage");
    say("Turn the wrist, and the gyroscope reacts", 15.7, 18.1, "is-strong is-lavender");
    say("Three directions each, so six signals", 18.3, 21.8);
    say("The same circle, at half speed", 23.4, 29.7);
    say("Same number, same moment", 29.9, 33.9);
    say("Take two seconds of movement", 35, 37);
    say("Look for change, a tenth of a second at a time", 37.2, 42.9);
    say("Read it forward", 43.1, 45.4);
    say("Then read it backward", 45.6, 47.8);
    say("Which gesture is it?", 48, 49.5);
    say("The closest match is a circle", 49.7, 52.7, "is-strong is-sage");
    say("The circle arrives as a yes", 53.6, 56.5, "is-strong is-sage");
    say("The watch buzzes to confirm", 56.7, 60);
    say("Now the student reaches for a pen", 61.2, 68.2);
    say("The watch moves here too", 68.4, 70.6);
    say("None of the shapes match", 72.3, 74);
    say("No answer is sent", 74.2, 999);

    // Names on the parts.
    const axis = (i, far) => watch.localToWorld(AXES[i][1].clone().multiplyScalar(LONG[i] + far).add(new Vector3(0, 0.6, 0)));
    const ends3 = ["Along the arm", "Out of the screen", "Across the wrist"];
    AXES.forEach(([name], i) => label(`${name}\n${ends3[i]}`, seen(axis(i, 1.5)), over(t, 18.8 + i * 0.3, 19.3 + i * 0.3) * (1 - over(t, 21.4, 21.7)) * near3, 0, "is-bare", `axis-${name}`));
    const named = over(t, 12.3, 12.8) * (1 - over(t, 18, 18.3)) * near3;
    chips.forEach((_, i) => label(["Accelerometer", "Gyroscope"][i], near(watch.localToWorld(new Vector3(0.86, 0.68, i ? 6.6 : -6.2)), i ? 6 : -6, i ? 11 : -11), named, i ? 1 : -1, ["is-strong is-sage", "is-strong is-lavender"][i], `chip-${i}`));
    // The numbered moments, in the air and in the traces.
    MARKS.forEach((when, i) => {
      const k = marked(t, when) * near3;
      label(`${i + 1}`, seen(path[Math.round(when / LENGTH * 360)]), k, 0, "is-badge", `air-${i}`);
      label(`${i + 1}`, near(onPanel(along(when), 36), 0, place.low ? -7 : -11), k * facing, 0, "is-badge", `trace-${i}`);
    });
    const laid = over(t, 23, 23.6) * (1 - during(t, 52.4, 62.2, 0.5)) * facing * near3 * (place.beside ? 1 - over(t, 70, 70.5) : 1);
    const inside = (along(WINDOW[0]) + 1.7) * during(t, 34.8, 53, 0.9); // the headings step into the window
    const beside = place.low ? 1 : 0; // a low stage has more room beside the traces than in them
    [["Accelerometer", "is-sage"], ["Gyroscope", "is-lavender"]].forEach(([name, kind], i) => label(name, place.low ? near(onPanel(WIDE, ROWS[i * 3 + 1]), 10, 0) : near(onPanel(inside, place.names[i]), 0, 0), laid * (place.low ? 1 - during(t, 47.2, 53) : 1), 1, `is-strong ${kind}`, `group-${i}`));
    ROWS.forEach((y, c) => label("xyz"[c % 3], near(onPanel(0, y), -9, 0), laid, -1, "is-note", `row-${c}`));
    range(4, (i) => label(i === 3 ? "3 s" : `${i}`, near(onPanel(along(i), -3.3), 0, 11), laid * (1 - during(t, 34.4, 53)), 0, "is-note", `second-${i}`));
    label("Darker means more change", near(onPanel(along(1.5), -4.4), 0, place.low ? 2 : 6), during(t, 38.6, 42.9) * facing * near3, 0, "is-note");
    label("The circle in gray", near(onPanel(WIDE, -3.3), 0, 32), over(t, 62.4, 63) * laid * (1 - over(t, 70, 70.4)), -1, "is-note");
    label("No gesture", near(tokens[6].group.localToWorld(new Vector3(0, -2.6, 0)), 0, 11), over(t, 72.4, 72.9) * near3 * facing, 0, bold);
    labels.forEach((l) => { if (!l.used) l.p.style.visibility = "hidden"; });
  }
  function show() {
    draw(time);
    aim(time);
    buzz3.quaternion.copy(camera.quaternion);
    lamp.position.copy(camera.position);
    lamp.target.position.copy(camera.position).add(camera.getWorldDirection(new Vector3()));
    lamp.intensity = explore ? 1.1 * (1 - clamp(camera.getWorldDirection(new Vector3()).dot(AHEAD))) : 0;
    renderer.render(scene, camera);
    write(time);
    steps.show(STARTS.reduce((n, s, i) => (time >= s ? i : n), 0));
    steps.reveal(time > ANSWER);
  }

  let sharpness = 2, pace = 2, slow = 0; // how many pixels are drawn for each pixel of the page
  // ---- Time ----
  let frame = null, last = 0, playing = false, visible = false, started = false, explore = false;
  const ended = () => time >= TOTAL;
  function run(now) {
    frame = null;
    const gap = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    // A device that can't keep up draws fewer pixels while things move, and all of them once they rest.
    slow = gap > 0.045 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 6 && pace > 0) { slow = 0; pace -= 1; sharpen(); }
    if (playing) {
      const before = time;
      time = Math.min(time + gap, TOTAL);
      // When the film moves to another picture, the visitor's zoom goes back and the turn stays.
      if (explore && !fingers.size && SHOTS.some(([at, name], i) => at > before && at <= time && SHOTS[i + 1] && SHOTS[i + 1][1] !== name)) Object.assign(goal, { x: 0, y: 0, zoom: 1 });
      if (ended()) setPlaying(false);
    }
    let moving = false;
    const pull = calm ? 1 : 1 - Math.exp(-gap * 10);
    Object.keys(goal).forEach((name) => {
      const left = goal[name] - view[name];
      if (Math.abs(left) < (name === "zoom" || name === "room" ? 0.001 : 0.05)) view[name] = goal[name];
      else { view[name] += left * pull; moving = true; }
    });
    if (swirl < 1) { swirl = Math.min(1, swirl + gap / 3.2); moving = true; }
    if (spin.angleTo(wanted) > 0.0008) { spin.slerp(wanted, pull); moving = true; } else spin.copy(wanted);
    show();
    if (visible && (playing || moving)) frame = requestAnimationFrame(run);
    else if (sharpness < 2) { sharpness = 2; size(); show(); }
  }
  function sharpen() {
    const ratio = [0.8, 1.2, 2][pace];
    if (ratio === sharpness) return;
    sharpness = ratio;
    size();
  }
  function wake() {
    if (frame !== null) return;
    sharpen();
    last = performance.now();
    frame = requestAnimationFrame(run);
  }
  function setPlaying(on) {
    playing = on;
    steps.button(on ? "pause" : ended() ? "again" : "play");
    wake();
  }
  function stop(at) {
    time = at;
    setPlaying(false);
  }
  steps.ticks.forEach((tick, i) => tick.addEventListener("click", () => stop(REST[i])));
  toggle.addEventListener("click", () => {
    if (calm) { stop(ended() ? REST[0] : REST.find((r) => r > time + 0.01)); return; }
    if (playing) { setPlaying(false); return; }
    if (ended()) time = 0;
    setPlaying(true);
  });

  // ---- The cube lets the visitor turn the drawing. The film plays on ----
  const fingers = new Map();
  function close() {
    swirl = 1;
    explore = false;
    cube.setAttribute("aria-pressed", false);
    stage.classList.remove("is-open");
    stage.tabIndex = -1;
    if (document.activeElement === reset) cube.focus({ preventScroll: true });
    reset.hidden = true;
    fingers.clear();
    Object.assign(goal, { x: 0, y: 0, zoom: 1, room: 1 });
    wanted.identity();
  }
  function open() {
    explore = true;
    cube.setAttribute("aria-pressed", true);
    stage.classList.add("is-open");
    stage.tabIndex = 0;
    reset.hidden = false;
    goal.room = 1.16; // room to turn
    swirl = calm ? 1 : 0; // one full turn, so every side has been seen before the visitor takes over
    wake();
  }
  function leave() {
    if (!explore) return;
    close();
    wake();
  }
  const roll = new Quaternion(), CROSS = new Vector3(1, 0, 0), hold = () => { swirl = 1; };
  function turnBy(dx, dy) {
    wanted.premultiply(roll.setFromAxisAngle(UP, dx * 0.008)).premultiply(roll.setFromAxisAngle(CROSS, dy * 0.008)).normalize();
    wake();
  }
  function moveBy(dx, dy) {
    const k = 1 / camera.zoom;
    goal.x = clamp(goal.x + dx * k, -W, W);
    goal.y = clamp(goal.y - dy * k, -H, H);
    wake();
  }
  function zoomBy(by, x = W / 2, y = H / 2) {
    const before = goal.zoom;
    goal.zoom = clamp(before * by, 0.5, 12);
    const k = 1 / before - 1 / goal.zoom;
    goal.x = clamp(goal.x - (x - W / 2) * k, -W, W);
    goal.y = clamp(goal.y + (y - H / 2) * k, -H, H);
    wake();
  }
  cube.addEventListener("click", () => (explore ? leave() : open()));
  reset.addEventListener("click", leave);
  document.addEventListener("pointerdown", (e) => { if (!root.contains(e.target)) leave(); });
  const point = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  let sideways = false;
  stage.addEventListener("pointerdown", (e) => {
    if (!explore) return;
    fingers.set(e.pointerId, point(e));
    sideways = e.button === 2 || e.shiftKey;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    hold();
    const now = point(e), dx = now[0] - was[0], dy = now[1] - was[1];
    if (fingers.size === 2) {
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
      const size = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]);
      if (size(was) > 10) zoomBy(size(now) / size(was), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
      moveBy(dx / 2, dy / 2);
    } else (sideways ? moveBy : turnBy)(dx, dy);
    fingers.set(e.pointerId, now);
  });
  ["pointerup", "pointercancel"].forEach((type) => stage.addEventListener(type, (e) => fingers.delete(e.pointerId)));
  stage.addEventListener("contextmenu", (e) => { if (explore) e.preventDefault(); });
  stage.addEventListener("wheel", (e) => {
    if (!explore) return;
    e.preventDefault();
    hold();
    zoomBy(Math.exp(-clamp(e.deltaY, -60, 60) * (e.ctrlKey ? 0.012 : 0.004)), ...point(e));
  }, { passive: false });
  stage.addEventListener("keydown", (e) => {
    if (!explore || e.target !== stage) return;
    const act = { ArrowLeft: () => turnBy(-30, 0), ArrowRight: () => turnBy(30, 0), ArrowUp: () => turnBy(0, -30), ArrowDown: () => turnBy(0, 30), "+": () => zoomBy(1.25), "=": () => zoomBy(1.25), "-": () => zoomBy(0.8), Escape: leave }[e.key];
    if (!act) return;
    e.preventDefault();
    hold();
    act();
  });

  // ---- Fitting the page ----
  function size() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, sharpness));
    renderer.setSize(W, H);
  }
  function layout() {
    W = stage.clientWidth || 1;
    H = stage.clientHeight || 1;
    camera.aspect = W / H;
    size();
    lines.forEach((line) => line.material.resolution.set(W, H));
    const slim = W / H < 1.25, low = H < 320, P = (...p) => new Vector3(...p);
    // Beside the arm on a wide stage, above it on an upright one.
    panel.position.set(...(slim ? [-19, 35, -6] : [30, 15, -2]));
    panel.scale.setScalar(slim ? 1.25 : 1.12);
    panel.updateMatrixWorld(true);
    const board3 = slim ? [-8, 31, -13, 1.15] : [-14, 33, -12, 1.1];
    place = { beside: slim, low, board: board3, last: slim ? [-6, 41, -13, 1] : [-14, 33, -12, 1.1], head: low ? 11 : W < 420 ? 22 : 16, names: [33.3, 13.6], bow: slim ? 4 : -2, pen: low ? 0.8 : slim ? 0.85 : 1, grid: !slim, shelf: (slim ? onPanel(WIDE / 2, -13.6) : onPanel(WIDE + 11.5, 16.5)).toArray(), choices: slim ? [-3, 25, 0] : onPanel(WIDE / 2, -9.5).toArray() };
    const body = [P(-22, 1, 8), P(-22, 8, 0), ...path, P(27, 0, 12), P(18, 0, -6)], box3 = (...at) => at.map(([x, y]) => onPanel(x, y)), sheetBox = box3([0, 39], [WIDE, 39], [0, -4], [WIDE, -4]);
    const shelf = ([x, y, z, size]) => [-1, 1].flatMap((side) => [-1, 1].map((up) => P(x + side * BOARD.w / 2 * size, y + up * BOARD.h / 2 * size, z)));
    const choices = [-17, 17].flatMap((x) => [-3, 3].map((y) => P(place.choices[0] + x * (slim ? 1 : 1.12), place.choices[1] + y, place.choices[2])));
    const hub = P(0, 0, 0), side = slim ? 20 : 22, top = low ? 26 : W < 420 ? 46 : 34, edge = [side, 10, top, low ? 18 : 24];
    pose(HOVER);
    watch.localToWorld(hub);
    const pick = fit(slim ? box3([along(0.1), TOP], [along(2.9), TOP], [0, -16.6], [WIDE, -16.6]) : box3([0, TOP], [WIDE + 19, TOP], [0, -9.4], [WIDE + 19, -9.4]), slim ? 0.16 : 0.1, 0.14, [side + 2, 12, top, low ? 8 : 12]);
    frames = {
      ask: fit([...body, ...shelf(board3)], -0.2, 0.17, [8, 8, top, 8]),
      inside: fit([[-5, 3.4, -3.4], [-5, 0, 2], [8.4, 0.6, 0], [0, 7.6, 0], [0.86, 0.6, 7.2], [0.86, 0.6, -6.6]].map((p) => watch.localToWorld(P(...p))), -0.42, 0.72, [4, 4, low ? 46 : top, 6]),
      write: fit([...body, ...sheetBox], -0.06, 0.17, [edge[0], edge[1], top + 8, edge[3]]),
      read: slim ? pick : fit(box3([0, TOP], [WIDE, TOP], [0, -9.4], [WIDE, -9.4]), 0.1, 0.14, [side + 2, 12, top, low ? 8 : 12]),
      pick,
      reply: fit([...body, ...shelf(board3)], -0.2, 0.17, [8, 8, top, 8]),
      all: fit([...body.slice(0, 2), P(14, 16, 0), P(27, 0, 12), P(18, 0, -6), ...(slim ? [] : sheetBox), ...choices, ...shelf(place.last)], -0.06, 0.17, [edge[0], edge[1], top, edge[3]]),
    };
    labels.forEach((l) => { l.w = l.h = 0; });
    show();
  }
  const print = () => prints.forEach((map) => map.repaint());
  print();
  if (calm) time = TOTAL;
  layout();
  setPlaying(false);
  new ResizeObserver(layout).observe(stage);
  document.fonts.ready.then(() => { print(); layout(); });
  new IntersectionObserver((entries) => {
    const now = entries[entries.length - 1];
    visible = now.intersectionRatio >= 0.2;
    if (!started && !calm && (now.intersectionRatio >= 0.5 || now.intersectionRect.height >= window.innerHeight * 0.5)) {
      started = true;
      setPlaying(true);
    } else if (visible) wake();
    else leave();
  }, { threshold: range(11, (i) => i / 10) }).observe(stage);
}
