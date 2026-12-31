// The film on the resume screening page. Every score, angle and weight comes
// from tools/resume_experiment.py. The job is the top of the dome, and each
// resume stands at its computed angle from it. The direction around that axis
// is free, so it is chosen only to keep the vectors apart. One unit of the
// drawing is one pixel on the plane through the origin.
import {
  BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Euler, FrontSide, Group,
  InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFSoftShadowMap, PerspectiveCamera, Plane, PlaneGeometry,
  PMREMGenerator, Quaternion, Scene, ShaderMaterial, ShadowMaterial, SphereGeometry, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import data from "../data/resumeExperiment.json";

const STARTS = [0, 8.6, 21.4, 26.8, 37.6];
const REST = [8.2, 21, 26.4, 33.4, 45]; // where a step button stops
const TOTAL = REST[4], ANSWER = 42.4;
const FOV = 20;
const MARKS = { name: "#cfe3d8", skills: "#a9ecd8", designation: "#ffe2a8" };
const KEYS = ["job", "A", "B", "C"], RESUMES = KEYS.slice(1);
const TONES = { job: "#00341a", A: "#00a87e", B: "#6fa08f", C: "#a3a9a6" };
const AROUND = { job: 0, A: -16, B: 196, C: 52 }; // degrees around the job's axis, for clarity only
const LEARNED = { A: 26.9, B: 28.7, C: 30.5 }, SWEEP = 1.4; // when each angle opens, and how long it takes
const FOLD = 21.7; // when the rows of bars turn into arrows
const SHOWN = ["visual", "sql", "experi"].map((term) => data.vocabulary.find((v) => v.term === term));
// Six of the job's words, from one that every resume uses to one that none uses.
const WORDS = ["experi", "sql", "visual", "dashboard", "forecast", "trend"].map((term) => data.vocabulary.find((v) => v.term === term));
const WANTED = data.vocabulary.filter((v) => v.weights.job).length;
const written = (v) => ({ sql: "SQL", python: "Python" }[v.word] ?? v.word);
const shared = (key) => Object.keys(data.resumes[key].shares).length;

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const over = (t, a, b) => ease((t - a) / (b - a));
const during = (t, a, b, fade = 0.35) => Math.min(over(t, a, a + fade), 1 - over(t, b - fade, b));
const radians = (degrees) => degrees * Math.PI / 180;
const tilted = (angle, around) => new Vector3(Math.sin(radians(angle)) * Math.cos(radians(around)), Math.cos(radians(angle)), Math.sin(radians(angle)) * Math.sin(radians(around)));
const ANGLE = { job: 0, ...Object.fromEntries(RESUMES.map((key) => [key, data.resumes[key].angle])) };
const TIP = Object.fromEntries(KEYS.map((key) => [key, tilted(ANGLE[key], AROUND[key])]));
const ARC = { A: 0.5, B: 0.5, C: 0.36 };

export async function start(root, steps) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const stage = find("stage"), layer = find("labels"), ranking = find("ranking"), readers = [...root.querySelectorAll("[data-reader]")], toggle = find("toggle"), cube = find("cube"), reset = find("reset");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const renderer = new WebGLRenderer({ antialias: true, alpha: false });
  renderer.setClearColor("#fff", 1);
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.prepend(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(FOV, 1, 10, 9000), space = new Group();
  // Soft light from a plain white room, and one sun for the shadows.
  const room = new PMREMGenerator(renderer);
  scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  room.dispose();
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const sun = new DirectionalLight("#fff", 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0006;
  scene.add(space, sun, sun.target);

  // ---- The space of directions ----
  const shaft = new CylinderGeometry(1, 1, 1, 24).translate(0, 0.5, 0), cone = new ConeGeometry(1, 1, 32).translate(0, -0.5, 0);
  const UP = new Vector3(0, 1, 0), CROSS = new Vector3(1, 0, 0);
  const arrows = Object.fromEntries(KEYS.map((key) => {
    const group = new Group(), paint = new MeshStandardMaterial({ color: TONES[key], roughness: 0.32, transparent: true });
    const parts = [new Mesh(shaft, paint), new Mesh(cone, paint)];
    parts.forEach((part) => { part.castShadow = true; });
    group.add(...parts);
    group.quaternion.setFromUnitVectors(UP, TIP[key]);
    space.add(group);
    return [key, { group, parts, paint }];
  }));
  const thread = (points, color, linewidth) => {
    const mesh = new LineSegments2(new LineSegmentsGeometry().setPositions(points), new LineMaterial({ color, linewidth, transparent: true }));
    mesh.frustumCulled = false;
    space.add(mesh);
    return mesh;
  };
  const joined = (points) => range(points.length - 1, (i) => [...points[i].toArray(), ...points[i + 1].toArray()]).flat();
  const circle = (angle) => joined(range(121, (i) => tilted(angle, i * 3)));
  // The dome is a protractor. Its top is the job, and its rim is a right angle, where no words are shared.
  const rim = thread(circle(90), "#8fa39b", 1.6);
  const rounds = thread([15, 30, 45, 60, 75].flatMap(circle), "#c9d5d0", 1), meridians = thread(range(12, (i) => joined(range(31, (k) => tilted(k * 3, i * 30)))).flat(), "#dde5e2", 1);
  const glass = [BackSide, FrontSide].map((side) => {
    const mesh = new Mesh(new SphereGeometry(1, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2), new ShaderMaterial({
      transparent: true, side, depthWrite: false, uniforms: { alpha: { value: 0 }, tone: { value: new Color("#5fbfa3").convertLinearToSRGB() } },
      vertexShader: "varying vec3 n; varying vec3 v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }",
      fragmentShader: "uniform float alpha; uniform vec3 tone; varying vec3 n; varying vec3 v; void main() { float edge = 1.0 - abs(dot(normalize(n), normalize(v))); vec3 shine = normalize(n + vec3(0.0)); float spark = pow(max(dot(shine, normalize(vec3(-0.45, 0.62, 0.64))), 0.0), 60.0); gl_FragColor = vec4(mix(tone, vec3(1.0), spark), alpha * (0.035 + 0.42 * pow(edge, 3.0) + 0.5 * spark)); }",
    }));
    mesh.renderOrder = side === BackSide ? -1 : 5;
    space.add(mesh);
    return mesh;
  });
  const shade = new Mesh(new PlaneGeometry(6, 6).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.16, depthWrite: false }));
  shade.receiveShadow = true;
  shade.renderOrder = -2;
  space.add(shade);
  const PIECES = 48;
  const arcs = Object.fromEntries(RESUMES.map((key) => {
    const path = range(PIECES + 1, (i) => tilted(ANGLE[key] * i / PIECES, AROUND[key]).multiplyScalar(ARC[key]));
    const fan = new BufferGeometry();
    fan.setAttribute("position", new BufferAttribute(Float32Array.from([new Vector3(), ...path].flatMap((p) => p.toArray())), 3));
    fan.setIndex(range(PIECES, (i) => [0, i + 1, i + 2]).flat());
    const fill = new Mesh(fan, new MeshBasicMaterial({ color: TONES[key], transparent: true, side: DoubleSide, depthWrite: false }));
    space.add(fill);
    return [key, { fill, line: thread(joined(path), TONES[key], 2.5) }];
  }));

  // ---- The documents ----
  // Each one is drawn at its own size on the page, so its words stay sharp.
  const face = getComputedStyle(stage).fontFamily, flat = new PlaneGeometry(1, 1);
  const scans = Object.fromEntries(RESUMES.map((key) => [key, new Plane(new Vector3(0, 1, 0), 0)])); // marks show above the scan line
  const sheets = Object.fromEntries(KEYS.map((key, k) => {
    const group = new Group(), marks = data.entities[key] ? ["name", "skills", "designation"] : [];
    const layers = ["paper", "ink", "slots", ...marks, "card"].map((name, i) => {
      const canvas = document.createElement("canvas"), texture = new CanvasTexture(canvas), lifts = name in MARKS || name === "slots";
      Object.assign(texture, { colorSpace: SRGBColorSpace, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: 8 });
      const mesh = new Mesh(flat, new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false, clippingPlanes: lifts && scans[key] ? [scans[key]] : [] }));
      mesh.renderOrder = 10 + k * 10 + i;
      group.add(mesh);
      return { name, canvas, texture, mesh };
    });
    const beam = new Mesh(flat, new MeshBasicMaterial({ color: TONES.A, transparent: true, depthWrite: false, depthTest: false }));
    beam.renderOrder = 19 + k * 10;
    group.add(beam);
    scene.add(group);
    return [key, { group, layers, beam }];
  }));
  // The same document a second time, for the copy test.
  const again = new Mesh(flat, new MeshBasicMaterial({ transparent: true, depthWrite: false, depthTest: false }));
  scene.add(again);
  function type(key, w, h, font) {
    const ratio = Math.min(3, Math.max(2, window.devicePixelRatio || 1)), pad = font * 0.95, step = font * 1.42;
    const { title, text } = data.documents[key];
    const boxes = { name: [], skills: [], designation: [] }, words = [];
    const ink = sheets[key].layers[0].canvas.getContext("2d");
    const set = (pen, strong) => { pen.font = `${strong ? 700 : 450} ${font}px ${face}`; };
    set(ink, false);
    let y = pad + font * 0.8 + step * 1.25;
    // Each line of text is broken into words by hand, so that every marked phrase keeps its place.
    text.split("\n").forEach((row) => {
      const marked = Object.entries(data.entities[key] ?? {}).flatMap(([kind, list]) => list.flatMap((phrase) => {
        const found = [];
        for (let at = row.indexOf(phrase); at >= 0; at = row.indexOf(phrase, at + 1)) found.push([at, at + phrase.length, kind]);
        return found;
      }));
      let x = pad, at = 0, last = null;
      row.split(" ").forEach((word) => {
        const wide = ink.measureText(word).width, gap = ink.measureText(" ").width;
        if (x > pad && x + wide > w - pad) { x = pad; y += step; last = null; }
        words.push([word, x, y]);
        const mark = marked.find(([a, b]) => at < b && at + word.length > a);
        if (mark) {
          const bare = ink.measureText(word.replace(/[.,]+$/, "")).width;
          if (last && last.mark === mark) last.box[2] = x + bare - last.box[0];
          else { last = { mark, box: [x, y, bare] }; boxes[mark[2]].push(last.box); }
        } else last = null;
        x += wide + gap;
        at += word.length + 1;
      });
      y += step * 1.18;
    });
    sheets[key].layers.forEach(({ name, canvas, texture }) => {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      const pen = canvas.getContext("2d");
      pen.scale(ratio, ratio);
      if (name === "paper") {
        pen.fillStyle = "#fff";
        pen.fillRect(0, 0, w, h);
        pen.strokeStyle = "#c9cfcc";
        pen.strokeRect(0.5, 0.5, w - 1, h - 1);
      } else if (name === "card") { // the same document as a small picture, one stroke for each run of words
        const thick = Math.min(w * 0.05, h * 0.055), rows = [...new Set(words.map((word) => word[2]))];
        pen.fillStyle = "#fff";
        pen.fillRect(0, 0, w, h);
        pen.fillStyle = TONES[key];
        pen.fillRect(0, 0, w, h * 0.16);
        rows.slice(0, 7).forEach((row, i) => {
          const run = words.filter((word) => word[2] === row), far = Math.max(...run.map((word) => word[1])), at = h * (0.27 + i * 0.1);
          pen.fillStyle = "#c4cac7";
          pen.fillRect(w * 0.09, at, clamp(far / w, 0.25, 0.82) * w, thick);
        });
        pen.lineWidth = w * 0.03;
        pen.strokeStyle = TONES[key];
        pen.strokeRect(w * 0.015, w * 0.015, w * 0.97, h - w * 0.03);
      } else if (name === "ink") {
        pen.fillStyle = "#0a0a0a";
        set(pen, true);
        pen.fillText(title, pad, pad + font * 0.8);
        set(pen, false);
        words.forEach(([word, x, at]) => pen.fillText(word, x, at));
      } else if (name === "slots") { // the empty place a phrase leaves behind
        pen.fillStyle = "#eef2f0";
        Object.values(boxes).flat().forEach(([x, at, wide]) => pen.fillRect(x - 1, at - font * 0.95, wide + 2, font * 1.26));
      } else {
        // A marked phrase is a small slip of its own, with its words and a soft shadow, so it can lift off the page.
        boxes[name].forEach(([x, at, wide]) => {
          pen.shadowColor = "rgb(0 40 25 / 0.35)";
          pen.shadowBlur = 4 * ratio;
          pen.shadowOffsetY = 1.5 * ratio;
          pen.fillStyle = MARKS[name];
          pen.beginPath();
          pen.roundRect(x - 2, at - font * 0.98, wide + 4, font * 1.32, 2.5);
          pen.fill();
        });
        pen.shadowColor = "transparent";
        pen.fillStyle = "#0a0a0a";
        set(pen, false);
        words.forEach(([word, x, at]) => {
          const box = boxes[name].find((b) => b[1] === at && x >= b[0] - 0.5 && x < b[0] + b[2]);
          if (box) pen.fillText(x + pen.measureText(word).width > box[0] + box[2] + 0.5 ? word.replace(/[.,]+$/, "") : word, x, at);
        });
      }
      texture.dispose();
      texture.needsUpdate = true;
    });
    return y - step * 1.18 + pad; // how tall the text really is
  }

  // ---- Three terms and their weights ----
  const block = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), bars = SHOWN.map(() => {
    const group = new Group(), parts = [0, 1].map((i) => new Mesh(block, new MeshStandardMaterial({ color: i ? "#4fcbab" : TONES.A, roughness: 0.38 })));
    group.add(...parts);
    parts.forEach((part) => { part.castShadow = true; });
    scene.add(group);
    return { group, parts };
  });
  const times = SHOWN.map((v) => Math.round(v.weights.A / v.idf)); // how often resume A uses each term

  // ---- The field ----
  // One column for each of the job's words and one row for each document. A
  // bar is that word's weight, and a pale tile is a word the resume never uses.
  const field = { pose: new Quaternion(), at: new Vector3(), pitch: 1, rise: 1, row: 1.5, tall: 0.6, font: 0.4, long: 3 };
  const CELLS = KEYS.length * WORDS.length, cells = new InstancedMesh(block, new MeshStandardMaterial({ roughness: 0.4 }), CELLS);
  const tiles = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: "#e9eeec", transparent: true }), CELLS);
  const matrix = new Matrix4(), HIDDEN = new Matrix4().makeScale(0, 0, 0);
  cells.castShadow = cells.receiveShadow = true;
  [cells, tiles].forEach((mesh) => { mesh.frustumCulled = false; scene.add(mesh); });
  KEYS.forEach((key, row) => WORDS.forEach((_, i) => cells.setColorAt(row * WORDS.length + i, new Color(TONES[key]))));
  const print = document.createElement("canvas"), printed = Object.assign(new CanvasTexture(print), { colorSpace: SRGBColorSpace, minFilter: LinearMipmapLinearFilter, anisotropy: 16 });
  const floorWords = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: printed, transparent: true, depthWrite: false }));
  const ground = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.13, depthWrite: false }));
  ground.receiveShadow = true;
  scene.add(floorWords, ground);
  const cell = (row, i, up = 0) => new Vector3((i - (WORDS.length - 1) / 2) * field.pitch, up, (row - 1.5) * field.row * field.pitch).applyQuaternion(field.pose).add(field.at);
  function lay(turn, tilt, room) {
    const count = WORDS.length, pen = print.getContext("2d");
    pen.font = `600 100px ${face}`;
    field.long = Math.max(...WORDS.map((v) => pen.measureText(written(v)).width)) / 100 * field.font + 0.2; // the room the printed words take
    field.pose.setFromEuler(new Euler(radians(tilt), radians(turn), 0, "XYZ"));
    // How large the field can be on this stage, words, bars and all.
    const wide = count / 2 + 0.3, back = -1.5 * field.row - 0.4, front = 1.5 * field.row + 0.4 + field.long, tall = 2.4 * field.tall;
    const box = [[-wide, 0, back], [wide, 0, back], [-wide, 0, front], [wide, 0, front], [-wide, tall, back], [wide, tall, back]].map((p) => new Vector3(...p).applyQuaternion(field.pose));
    // Measured as the camera sees it, since the words in front come out larger.
    const far = H / 2 / Math.tan(FOV * Math.PI / 360);
    field.pitch = (room.right - room.left) / count;
    field.at.set(0, 0, 0);
    for (let round = 0; round < 12; round++) {
      const drawn = box.map((p) => { const q = p.clone().multiplyScalar(field.pitch).add(field.at), near = far / (far - q.z); return [W / 2 + q.x * near, H / 2 - q.y * near]; });
      const [xs, ys] = [0, 1].map((n) => drawn.map((p) => p[n])), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      field.at.x += (room.left + room.right - x0 - x1) / 2;
      field.at.y -= (room.top + room.bottom - y0 - y1) / 2;
      field.pitch *= Math.min((room.right - room.left) / (x1 - x0), (room.bottom - room.top) / (y1 - y0));
    }
    field.rise = field.pitch * field.tall;
    const scale = 5, one = field.pitch * scale;
    print.width = Math.round(count * one);
    print.height = Math.round(field.long * one);
    pen.fillStyle = "#0a0a0a";
    pen.textBaseline = "middle";
    pen.font = `600 ${one * field.font}px ${face}`;
    WORDS.forEach((v, i) => {
      pen.setTransform(0, 1, -1, 0, (i + 0.5) * one, one * 0.1);
      pen.fillText(written(v), 0, 0);
    });
    printed.dispose();
    printed.needsUpdate = true;
    floorWords.scale.set(count * field.pitch, 1, field.long * field.pitch);
    floorWords.quaternion.copy(field.pose);
    floorWords.position.set(0, 0, (1.5 * field.row + 0.4 + field.long / 2) * field.pitch).applyQuaternion(field.pose).add(field.at);
    ground.scale.setScalar(field.pitch * 60);
    ground.quaternion.copy(field.pose);
    ground.position.copy(field.at).add(new Vector3(0, -0.5, 0).applyQuaternion(field.pose));
  }

  // ---- The camera ----
  let sharpness = 2, pace = 2, slow = 0; // how many pixels are drawn for each pixel of the page
  let W = 1, H = 1, time = 0, spot = {}, views = {};
  const goal = { x: 0, y: 0, zoom: 1 }, view = { x: 0, y: 0, zoom: 1 }, spin = new Quaternion(), wanted = new Quaternion();
  const twist = new Quaternion(), lean = new Quaternion();
  let swirl = 1; // how much of the opening turn is done
  let opened = 0; // 1 once the cube has opened the drawing to the whole stage
  function blend(t) {
    if (opened) return views.open;
    const legs = [[FOLD, 26.6, "rise", "vectors"], [33.6, 34.4, "vectors", "copy"], [36.8, 37.5, "copy", "vectors"], [37.7, 38.9, "vectors", "final"]];
    const leg = legs.findLast(([a]) => t >= a) ?? legs[0], k = over(t, leg[0], leg[1]), [a, b] = [views[leg[2]], views[leg[3]]];
    return Object.fromEntries(Object.keys(a).map((name) => [name, mix(a[name], b[name], k)]));
  }
  function aim(t) {
    const now = blend(t);
    twist.setFromAxisAngle(UP, radians(now.turn - (1 - ease(swirl)) * 360));
    lean.setFromAxisAngle(CROSS, radians(now.tilt));
    space.quaternion.copy(spin).multiply(lean).multiply(twist);
    camera.zoom = view.zoom;
    camera.updateProjectionMatrix();
    space.scale.setScalar(now.size);
    // A turn goes around the middle of the vectors, half way up the job's own.
    const middle = new Vector3(0, 0.42 * now.size, 0), rest = new Quaternion().copy(lean).multiply(twist);
    space.position.copy(middle.clone().applyQuaternion(rest)).sub(middle.applyQuaternion(space.quaternion));
    space.position.x += now.x * W + view.x;
    space.position.y += now.y * H + view.y;
    camera.position.set(0, 0, H / 2 / Math.tan(FOV * Math.PI / 360));
    space.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    sun.target.position.copy(space.position);
    sun.position.copy(space.position).add(new Vector3(-0.42, 1, 0.55).multiplyScalar(H * 1.6));
    return now;
  }
  const ends = new Vector3();
  const seen = (p) => {
    ends.copy(p).project(camera);
    return [(ends.x + 1) * W / 2, (1 - ends.y) * H / 2];
  };
  const tip = (key, long = 1) => space.localToWorld(TIP[key].clone().multiplyScalar(long));

  // Where a document sits, a little past the tip of its vector as seen from here.
  function beyond(key, far) {
    const end = tip(key, far), way = end.clone().sub(space.position).setZ(0);
    return end.add(way.multiplyScalar(spot.off / Math.max(way.length(), 40)));
  }

  // ---- The drawing ----
  const low = () => H < 320, half2 = new Quaternion();
  const ROWS = [15.6, 16.6, 17.7, 18.8]; // when each document's row grows
  const long = (key, t) => (key === "A" ? 1 + over(t, 34, 35) - over(t, 36.6, 37.4) : 1);
  function draw(t, now) {
    KEYS.forEach((key, i) => {
      const grown = over(t, FOLD + 1 + i * 0.4, FOLD + 1.9 + i * 0.4) * long(key, t), { group, parts, paint } = arrows[key];
      const thick = (key === "job" ? 4.2 : 3.5) / now.size * spot.pen, head = Math.min(0.1, grown * 0.5);
      group.visible = grown > 0.01;
      parts[0].scale.set(thick, Math.max(0.001, grown - head), thick);
      parts[1].scale.set(thick * 2.7, head, thick * 2.7);
      parts[1].position.y = grown;
      const dim = key === "B" || key === "C" || key === "job" ? during(t, 33.8, 37.2, 0.5) : 0;
      paint.opacity = 1 - dim * 0.65;
    });
    const dome = over(t, FOLD + 0.6, FOLD + 2.4);
    [rim, rounds, meridians].forEach((l) => { l.visible = dome > 0.01; l.material.opacity = dome; });
    [rounds, meridians].forEach((l) => { l.material.opacity *= 0.85; });
    glass.forEach((mesh) => { mesh.visible = dome > 0.01; mesh.material.uniforms.alpha.value = dome; });
    shade.visible = dome > 0.01;
    RESUMES.forEach((key) => {
      const k = over(t, LEARNED[key], LEARNED[key] + SWEEP), { line, fill } = arcs[key], n = Math.round(k * PIECES);
      const dim = key === "A" ? 1 : 1 - during(t, 33.8, 37.2, 0.5) * 0.65;
      line.visible = fill.visible = n > 0;
      line.geometry.instanceCount = n;
      line.material.opacity = dim;
      fill.geometry.setDrawRange(0, n * 3);
      fill.material.opacity = 0.24 * dim;
    });

    // The documents, from the page to a row of cards, to the ends of their rows, and to the tips of their vectors.
    KEYS.forEach((key, i) => {
      const { group, layers, beam } = sheets[key], { x, y, w, h } = spot.sheets[key], arrive = spot.stacked ? i * 1.75 : i * 0.18;
      const lift = spot.stacked && i ? over(t, arrive, arrive + 0.7) : 1, land = spot.stacked ? 1 : over(t, arrive, arrive + 1.1);
      const small = over(t, 8.6 + i * 0.08, 9.6 + i * 0.08), file = over(t, 14.6 + i * 0.1, 15.8 + i * 0.1), fly = over(t, FOLD + 0.8 + i * 0.4, FOLD + 2.1 + i * 0.4);
      const card = spot.cards[i], from = cell(i, -0.5), stand = [from.x - spot.stand, from.y], away = beyond(key, long(key, t));
      const size = mix(mix(mix(1, card.w / w, small), spot.tag / w, file), spot.tag / w, fly);
      group.position.set(
        mix(mix(mix(x, card.x, small) - W / 2, stand[0], file), away.x, fly),
        mix(mix(H / 2 - mix(y + (1 - lift) * H, card.y, small), stand[1], file), away.y, fly),
        mix(mix(0, 0, file), away.z, fly) - (1 - land) * 420,
      );
      group.rotation.set((1 - land) * -0.5, (1 - land) * (i % 2 ? -0.9 : 0.9), 0);
      group.scale.set(w * size, h * size, 1);
      const alone = during(t, 12.4, 14.8, 0.4) * (key === "A" ? 0 : 0.7), dim = key === "A" ? 0 : during(t, 33.8, 37.2, 0.5) * 0.65;
      const shown = (spot.stacked && i ? over(t, arrive, arrive + 0.2) : over(t, arrive, arrive + 0.5)) * (1 - alone - dim), words = shown * (1 - over(t, 9.5 + i * 0.08, 9.8 + i * 0.08));
      // A line reads down the page, and every phrase it passes comes loose.
      const read = spot.stacked ? arrive + 0.55 : 1.5, scan = clamp((t - read) / (spot.stacked ? 0.9 : 2.8)), line = h / 2 - scan * h;
      if (scans[key]) scans[key].constant = -(group.position.y + line * size);
      beam.visible = key !== "job" && scan > 0 && scan < 1;
      beam.material.opacity = 0.75 * Math.min(1, scan * 12, (1 - scan) * 12);
      beam.position.set(0, line / h, 0);
      beam.scale.set(1, 2 / h, 1);
      const loose = over(t, spot.stacked ? read + 0.7 : 4.3, spot.stacked ? read + 1.2 : 5.3) * (1 - small);
      // Zoomed in close while turning the finished picture, the small card gives way to the full page, so its words stay readable from every side.
      const zoomedIn = explore ? clamp((view.zoom - 1.3) / 1.2) : 0;
      layers.forEach(({ name, mesh }) => {
        mesh.position.z = name in MARKS ? loose * (low() ? 3 : 6) : 0;
        mesh.material.opacity = name === "card" ? shown * small * (1 - zoomedIn) : name in MARKS || name === "slots" ? shown * (1 - small) : Math.max(words, shown * small * zoomedIn);
      });
    });
    const twice = during(t, 34, 37.2, 0.5), own = sheets.A.group;
    again.visible = twice > 0.01;
    again.material.opacity = twice;
    again.scale.copy(own.scale);
    again.position.copy(own.position).add(new Vector3(spot.tag * 0.22 * twice, -spot.tag * 0.22 * twice, 0));
    again.renderOrder = 9;

    // Three weights up close, which then take their places in the row of resume A.
    const settle = over(t, 14.7, 16), close = new Quaternion().setFromEuler(new Euler(radians(16), radians(-26), 0));
    bars.forEach(({ group, parts }, i) => {
      const v = SHOWN[i], one = over(t, 10 + i * 0.3, 10.9 + i * 0.3), two = times[i] > 1 ? over(t, 12.7, 13.6) * one : 0;
      const tall = v.idf * spot.rise, wide = spot.bar, home = cell(1, WORDS.indexOf(v));
      group.visible = one > 0.01 && settle < 1;
      group.position.set(spot.columns[i] - W / 2, H / 2 - spot.ground, 0).lerp(home, settle);
      group.quaternion.copy(close).slerp(field.pose, settle);
      group.scale.set(mix(1, field.pitch * 0.5 / wide, settle), mix(1, field.rise / spot.rise, settle), mix(1, field.pitch * 0.5 / wide, settle));
      parts[0].scale.set(wide, Math.max(0.01, tall * one), wide);
      parts[1].visible = two > 0.01;
      parts[1].position.y = tall * one + 3 * (1 - settle);
      parts[1].scale.set(wide, Math.max(0.01, tall * two), wide);
    });

    // The field grows row by row. Then every bar joins its document's arrow.
    const laid = during(t, 14.9, FOLD + 1.1, 0.8);
    cells.visible = t > 15 && t < FOLD + 3.2;
    tiles.visible = floorWords.visible = laid > 0.01;
    ground.visible = t > 10 && t < FOLD + 1;
    ground.material.opacity = 0.13 * (1 - over(t, FOLD, FOLD + 0.9));
    tiles.material.opacity = floorWords.material.opacity = laid;
    const half = new Vector3(), place = new Vector3(), pose = new Quaternion(), girth = new Vector3();
    KEYS.forEach((key, row) => WORDS.forEach((v, i) => {
      const index = row * WORDS.length + i, weight = v.weights[key] ?? 0;
      const base = cell(row, i);
      tiles.setMatrixAt(index, matrix.compose(half.copy(base), field.pose, girth.set(field.pitch * 0.54, 1, field.pitch * 0.54)));
      const mine = key === "A" && SHOWN.includes(v), grown = mine ? (settle < 1 ? 0 : 1) : over(t, ROWS[row] + i * 0.1, ROWS[row] + 0.5 + i * 0.1);
      if (!weight || grown < 0.004) { cells.setMatrixAt(index, HIDDEN); return; }
      const fold = over(t, FOLD + row * 0.4 + i * 0.03, FOLD + 1.2 + row * 0.4 + i * 0.02), gone = over(t, FOLD + 1.6 + row * 0.4, FOLD + 2 + row * 0.4), part = 1 / WORDS.length;
      const target = space.localToWorld(TIP[key].clone().multiplyScalar(i * part * 0.9)), arc = Math.sin(fold * Math.PI) * field.pitch * 4;
      place.copy(base).lerp(target, fold).y += arc;
      pose.copy(field.pose).slerp(arrows[key].group.getWorldQuaternion(half2), fold);
      const width = mix(field.pitch * 0.5, 7 * spot.pen, fold) * (1 - gone);
      cells.setMatrixAt(index, matrix.compose(place, pose, girth.set(width, mix(weight * field.rise * grown, part * space.scale.x, fold), width)));
    }));
    cells.instanceMatrix.needsUpdate = tiles.instanceMatrix.needsUpdate = true;
  }

  // ---- Words ----
  const labels = new Map();
  function label(text, x, y, alpha, side = 0, kind = "", id = `${kind}|${text}`) {
    let l = labels.get(id);
    if (!l) {
      const p = document.createElement("p");
      p.className = `scene-label ${kind}`;
      text.split("\n").forEach((row) => {
        const span = document.createElement("span");
        span.textContent = row;
        p.append(span);
      });
      layer.append(p);
      l = { p, text, w: 0, h: 0 };
      labels.set(id, l);
    }
    l.used = true;
    if (l.text !== text) {
      l.text = text;
      text.split("\n").forEach((row, i) => { l.p.children[i].textContent = row; });
    }
    if (alpha <= 0.01) { l.p.style.visibility = "hidden"; return null; }
    l.w ||= l.p.offsetWidth;
    l.h ||= l.p.offsetHeight;
    const left = clamp(x - l.w * (side === 0 ? 0.5 : side < 0 ? 1 : 0), 2, Math.max(2, W - l.w - 2)), top = y - l.h / 2;
    l.p.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    l.p.style.opacity = alpha.toFixed(3);
    l.p.style.visibility = "visible";
    return { left, top, w: l.w, h: l.h };
  }
  // Pressing a resume shows its text, with the words it shares with the job marked.
  const growths = [...ranking.querySelectorAll("[data-growth]")], openers = [...ranking.querySelectorAll("button")];
  let reading = null;
  function read(key) {
    if (key === reading) return;
    reading = key;
    readers.forEach((page) => { page.hidden = page.dataset.reader !== key; });
    openers.forEach((button) => button.setAttribute("aria-expanded", button.dataset.key === key));
    stage.classList.toggle("is-reading", key !== null);
  }
  openers.forEach((button) => button.addEventListener("click", () => read(reading === button.dataset.key ? null : button.dataset.key)));
  readers.forEach((page) => page.querySelector("button").addEventListener("click", () => {
    const from = openers.find((button) => button.dataset.key === reading);
    read(null);
    (explore ? stage : from).focus({ preventScroll: true });
  }));
  // The names at the tips keep clear of each other from every side.
  function names(t) {
    const list = KEYS.flatMap((key, i) => {
      const [x, y] = seen(sheets[key].group.position), half = sheets[key].group.scale.y / 2 * view.zoom, base = seen(space.position);
      const born = explore ? 1 : over(t, FOLD + 2.1 + i * 0.4, FOLD + 2.6 + i * 0.4), ranked = explore || key === "job" ? 0 : over(t, 38.6, 39.1);
      // A score shows only once its angle has fully opened.
      const full = key === "job" ? 0 : explore ? 1 : Math.min(over(t, LEARNED[key] + SWEEP, LEARNED[key] + SWEEP + 0.3), 1 - over(t, 37.6, 38));
      const dim = key === "A" ? 1 : 1 - during(t, 33.8, 37.2, 0.4), title = data.documents[key].title, down = y > base[1] - 8;
      const rows = [
        [title, born * (1 - Math.max(full, ranked)), `name-${key}`],
        ...(key === "job" ? [] : [[`${title}\n${spot.brief} ${data.resumes[key].similarity.toFixed(3)}\nAngle ${ANGLE[key].toFixed(1)}°`, full, `full-${key}`], [`${title}\nAngle ${ANGLE[key].toFixed(1)}°`, ranked, `rank-${key}`]]),
      ];
      return rows.map(([text, alpha, id]) => ({ text, id, x, y, half, down, alpha: alpha * dim, key }));
    }).filter((n) => n.alpha > 0.01 && n.x > -20 && n.x < W + 20 && n.y > -20 && n.y < H + 20);
    list.forEach((n) => {
      const known = labels.get(n.id) ?? (label(n.text, 0, 0, 0.02, 0, "is-name", n.id), labels.get(n.id));
      n.w = known.w ||= known.p.offsetWidth;
      n.h = known.h ||= known.p.offsetHeight;
      if (spot.low && n.key === "C" && !explore) { // a low stage has room beside this one, not under it
        n.x += n.w / 2 + spot.tag / 2 + 6;
        n.y -= n.half + n.h / 2 - 8;
      }
      n.x = clamp(n.x, n.w / 2 + 2, W - n.w / 2 - 2);
      n.y += (n.down ? 1 : -1) * (n.half + n.h / 2 + (n.key === "job" && spot.slim ? 18 : 12));
    });
    if (explore) for (let round = 0; round < 12; round++) {
      list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
        const deep = (a.h + b.h) / 2 + 2 - Math.abs(a.y - b.y);
        if (deep <= 0 || Math.abs(a.x - b.x) > (a.w + b.w) / 2 + 6) return;
        const way = a.y <= b.y ? 1 : -1;
        a.y -= way * deep / 2;
        b.y += way * deep / 2;
      }));
    }
    list.forEach((n) => {
      const out = n.y < -20 || n.y > H + 20 ? 0 : 1;
      label(n.text, n.x, n.y, n.alpha * out, 0, "is-name", n.id);
    });
  }
  function write(t) {
    labels.forEach((l) => { l.used = false; });
    const { slim, low } = spot, bold = "is-strong", edge = low ? 11 : 14;

    // 1. The marks are made by hand.
    const marked = during(t, 1.6, 8.7);
    [["Name", "key-name"], ["Skill", "key-skill"], ["Job title", "key-title"]].forEach(([text, kind], i) => label(text, spot.keys[i], spot.note, marked, 1, `is-key ${kind}`));
    label(W < 340 ? "By hand" : "Marked by hand", W - 4, spot.note, marked, -1, "is-note");

    // 2. How rare a word is, and how often one resume uses it.
    label(W < 340 ? "The fewer texts use a word,\nthe more it weighs" : "The fewer texts use a word, the more it weighs", W / 2, spot.above, during(t, 9.7, 12.5), 0, bold);
    label("Each use adds its weight again", W / 2, spot.above, during(t, 12.6, 14.8), 0, bold);
    SHOWN.forEach((v, i) => {
      const x = spot.columns[i], born = Math.min(over(t, 10 + i * 0.3, 10.5 + i * 0.3), 1 - over(t, 14.6, 14.9)), tall = v.idf * spot.rise, two = over(t, 12.7, 13.6), under = spot.ground + (low ? 31 : 43);
      label(written(v), x, spot.ground + (low ? 14 : 22), born, 0, bold);
      label(`in ${v.df} of${W < 310 ? "\n" : " "}${data.texts} texts`, x, W < 310 ? spot.ground + 53 : under, born * (1 - over(t, 12.3, 12.6)), 0, `term-${i}`);
      const often = times[i] === 1 ? "once" : times[i] === 2 ? "twice" : `${times[i]} times`;
      label(slim ? `${often} in\nResume A` : `${often} in Resume A`, x, slim ? spot.ground + 53 : under, born * over(t, 12.6, 12.9), 0, `term-${i}`);
      const value = v.idf * (two === 1 ? times[i] : 1), settled = times[i] > 1 ? 1 - during(t, 12.6, 13.9, 0.2) : 1; // no number shows while its bar grows
      label(value.toFixed(2), x, spot.ground - tall * (times[i] > 1 ? 1 + two : 1) - spot.bar * 0.46 - (low ? 7 : 10), born * settled, 0, "is-value", `value-${i}`);
    });

    // The rows of the field, and how many of the job's words each resume uses.
    const laid = during(t, 15.8, FOLD + 0.5);
    label(`Six of the job's ${WANTED} words`, W / 2, spot.above2, laid, 0, bold);
    KEYS.forEach((key, i) => {
      const start = cell(i, -0.5), end = cell(i, WORDS.length - 0.3), shown = laid * over(t, ROWS[i], ROWS[i] + 0.4);
      const [x, y] = seen(start), [x2, y2] = seen(end);
      label(slim ? (key === "job" ? "Job" : key) : data.documents[key].title, x - spot.stand - spot.tag / 2 - 9, y, shown, -1, bold, `row-${key}`);
      if (key !== "job") label(`${shared(key)} of ${WANTED}`, x2 + 4, y2, laid * over(t, ROWS[i] + 1, ROWS[i] + 1.4), 1, "is-value", `count-${key}`);
    });

    // 3 and 4. The dome, the angles, and a resume repeated in full.
    if (t > FOLD) names(t);
    const domed = explore ? 1 : over(t, FOLD + 2.6, FOLD + 3.2) * (1 - (slim ? over(t, 37.6, 38) : 0));
    const above = clamp((0.85 - Math.abs(UP.clone().applyQuaternion(space.quaternion).z)) * 5); // seen from above, the scale has no front
    [30, 60, 90].forEach((angle) => {
      // The scale is printed on the side that faces the viewer.
      const facing = range(24, (i) => space.localToWorld(tilted(angle, i * 15))).reduce((a, b) => (b.z - b.x * 0.2 > a.z - a.x * 0.2 ? b : a));
      const [x, y] = seen(facing);
      label(`${angle}°`, x, y, domed * above, 0, "is-scale");
    });
    label(W > 340 && W < 400 ? "Closer to the top means more shared words" : "Closer to the top,\nmore shared words", W > 400 ? 4 : W / 2, edge + (W > 340 && W < 400 ? 0 : 10), explore ? 0 : during(t, 26.2, 33.6), W > 400 ? 1 : 0, "is-note");
    const repeat = during(t, 34, 37.4);
    if (slim) label("Repeat Resume A in full, and only\nits length doubles.", W > 400 ? 4 : W / 2, 24, repeat, W > 400 ? 1 : 0, bold);
    else label("Repeat all of Resume A, and only its length doubles.", 4, edge, repeat, 1, bold);
    const listed = explore ? 0 : over(t, 38.8, 39.6);
    ranking.style.visibility = listed > 0.01 ? "visible" : "hidden";
    ranking.style.opacity = listed.toFixed(3);
    growths.forEach((bar, i) => { bar.style.transform = `scaleX(${over(t, 39.4 + i * 0.5, 40.6 + i * 0.5).toFixed(4)})`; });
    if (listed < 1 && !explore) read(null);
    labels.forEach((l) => { if (!l.used) l.p.style.visibility = "hidden"; });
  }
  function show() {
    opened = explore ? 1 : 0;
    draw(time, aim(time));
    renderer.render(scene, camera);
    write(time);
    steps.show(STARTS.reduce((n, s, i) => (time >= s ? i : n), 0));
    steps.reveal(time > ANSWER);
  }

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
      time = Math.min(time + gap, TOTAL);
      if (ended()) setPlaying(false);
    }
    let moving = false;
    const pull = calm ? 1 : 1 - Math.exp(-gap * 10);
    Object.keys(goal).forEach((name) => {
      const left = goal[name] - view[name];
      if (Math.abs(left) < (name === "zoom" ? 0.001 : 0.05)) view[name] = goal[name];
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
    close();
    time = at;
    setPlaying(false);
  }
  steps.ticks.forEach((tick, i) => tick.addEventListener("click", () => stop(REST[i])));
  toggle.addEventListener("click", () => {
    if (calm) { stop(ended() ? REST[0] : REST.find((r) => r > time + 0.01)); return; }
    if (playing) { setPlaying(false); return; }
    stop(ended() ? 0 : time);
    setPlaying(true);
  });

  // ---- The cube opens the finished picture, which then turns freely ----
  const fingers = new Map();
  function close() {
    swirl = 1;
    read(null);
    explore = false;
    cube.setAttribute("aria-pressed", false);
    stage.classList.remove("is-open");
    stage.tabIndex = -1;
    if (document.activeElement === reset) cube.focus({ preventScroll: true });
    reset.hidden = true;
    fingers.clear();
    Object.assign(goal, { x: 0, y: 0, zoom: 1 });
    wanted.identity();
  }
  function open() {
    explore = true;
    cube.setAttribute("aria-pressed", true);
    stage.classList.add("is-open");
    stage.tabIndex = 0;
    reset.hidden = false;
    if (!ended()) {
      time = TOTAL;
      if (!calm) renderer.domElement.animate([{ opacity: 0 }, { opacity: 1 }], 350);
    }
    swirl = calm ? 1 : 0; // one full turn, so every side has been seen before the visitor takes over
    setPlaying(false);
  }
  function leave() {
    if (!explore) return;
    close();
    wake();
  }
  const roll = new Quaternion(), hold = () => { swirl = 1; };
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
    goal.zoom = clamp(before * by, 0.5, 6);
    const k = 1 / before - 1 / goal.zoom;
    goal.x = clamp(goal.x - (x - W / 2) * k, -W, W);
    goal.y = clamp(goal.y + (y - H / 2) * k, -H, H);
    wake();
  }
  cube.addEventListener("click", () => (explore ? leave() : open()));
  reset.addEventListener("click", leave);
  document.addEventListener("pointerdown", (e) => { if (!root.contains(e.target)) leave(); });
  const point = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  let sideways = false, pressed = null;
  stage.addEventListener("pointerdown", (e) => {
    if (!explore) return;
    if (e.target.closest("[data-reader]")) return;
    fingers.set(e.pointerId, point(e));
    pressed = point(e);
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
  // A press without a drag opens the resume under it.
  stage.addEventListener("pointerup", (e) => {
    if (!explore || !pressed || fingers.size !== 1) return;
    const [x, y] = point(e);
    if (Math.hypot(x - pressed[0], y - pressed[1]) > 6) return;
    const near = RESUMES.map((key) => { const [cx, cy] = seen(sheets[key].group.position); return [key, Math.hypot(cx - x, cy - y)]; }).sort((a, b) => a[1] - b[1])[0];
    read(near[1] < 46 && near[0] !== reading ? near[0] : null);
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
    Object.assign(sun.shadow.camera, { left: -W * 0.75, right: W * 0.75, top: H, bottom: -H, near: 1, far: H * 5 });
    sun.shadow.camera.updateProjectionMatrix();
    size();
    [rim, rounds, meridians, ...RESUMES.map((key) => arcs[key].line)].forEach((l) => { l.material.resolution = new Vector2(W, H); });
    const slim = W < 560, low = H < 320, stacked = slim || low;
    ranking.classList.toggle("is-below", slim);

    // The documents fill the stage, or pass one after another where it is small.
    const note = low ? 11 : 16, top = low ? 24 : 34, placed = {};
    if (stacked) {
      const dx = low ? Math.min(118, W * 0.15) : 0, dy = low ? 0 : 32, w = low ? Math.min(430, W - dx * 3 - 8) : W - 4, font = low ? 13 : W < 300 ? 13 : 14.5;
      const left = (W - w - dx * 3) / 2;
      KEYS.forEach((key, i) => { placed[key] = { w, h: H - top - dy * 3 - 6, font, x: left + w / 2 + dx * i, y: top + (H - top - dy * 3 - 6) / 2 + dy * i }; });
    } else {
      const gap = 14, w = (W - gap - 4) / 2, h = (H - top - gap - 4) / 2, font = clamp(w / 24.5, 11.5, 14);
      KEYS.forEach((key, i) => { placed[key] = { w, h, font, x: 2 + w / 2 + (i % 2) * (w + gap), y: top + h / 2 + (i > 1 ? h + gap : 0) }; });
    }
    let font = placed.A.font;
    KEYS.forEach((key) => {
      const p = placed[key];
      for (let round = 0; round < 6 && type(key, p.w, p.h, font) > p.h; round++) font *= 0.96; // every text fits, at one size
    });
    KEYS.forEach((key) => type(key, placed[key].w, placed[key].h, font));
    again.material.map = sheets.A.layers.at(-1).texture;

    const card = low ? 54 : slim ? Math.min(62, W / 4 - 14) : 84, row = low ? 26 : slim ? 38 : 48;
    const pose = (size, x, y, turn = 0, tilt = 17) => ({ size, x, y, turn, tilt });
    const reach = Math.min(W * (slim ? 0.38 : 0.35), H * (low ? 0.42 : slim ? (W > 400 ? 0.37 : 0.41) : 0.48)), ground = low ? 0.13 : slim ? 0.03 : 0.13;
    const last = slim ? Math.min(W * 0.28, (H - (W < 340 ? 206 : 186)) * 0.4) : Math.min(reach, W * 0.25);
    views = {
      rise: pose(reach, 0, -ground, -360), vectors: pose(reach, 0, -ground), copy: pose(reach * (slim ? 0.62 : low ? 0.64 : 0.72), slim ? -0.12 : -0.04, -ground - (slim ? 0 : 0.05)),
      final: slim ? pose(last, 0, 0.5 - Math.max(last + 58, (H - (W < 340 ? 206 : 186)) / 2 + last * 0.3) / H) : pose(last, -0.195, -ground), open: pose(reach * 0.9, 0, -ground),
    };
    const wide = Math.min(W / 3, low ? 170 : 210), tag = low ? 24 : slim ? 28 : 38, stand = tag * 0.7;
    // No row stands tall enough to hide the one behind it.
    field.row = low ? 1.5 : slim ? 2.5 : 1.7;
    field.tall = field.row * (slim ? 0.32 : 0.27);
    field.font = low ? 0.5 : slim ? 0.68 : 0.42;
    lay(slim ? 5 : 14, slim ? 50 : 48, { left: slim ? 60 : 168, right: W - (slim ? 58 : 62), top: low ? 26 : 44, bottom: H - (low ? 4 : 8) });
    spot = {
      slim, low, stacked, note, sheets: placed, tag, stand, keys: slim ? [4, 66, 122] : [4, 78, 146], above2: low ? 11 : 16, off: low ? 15 : slim ? 17 : 23, pen: slim || low ? 0.8 : 1,
      cards: range(4, (i) => ({ x: W / 2 + (i - 1.5) * (card + (slim ? 12 : 22)), y: row, w: card })),
      above: low ? 62 : slim ? 92 : 116, ground: H - (low ? 44 : slim ? 116 : 104), columns: range(3, (i) => W / 2 + (i - 1) * wide),
      bar: low ? 22 : slim ? 34 : 46, brief: slim ? "Similarity" : "Cosine similarity",
    };
    spot.rise = (spot.ground - spot.above - (low ? 48 : 60)) / (SHOWN[0].idf * 2 + 0.05);
    labels.forEach((l) => { l.w = l.h = 0; });
    show();
  }
  if (calm) time = TOTAL;
  layout();
  setPlaying(false);
  new ResizeObserver(layout).observe(stage);
  document.fonts.ready.then(layout);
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
