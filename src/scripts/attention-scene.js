// The film on the image caption page. One photograph becomes 64 blocks, each
// with its own feature vector, and attention lifts the blocks that count for
// the word being written. Everything drawn is a function of the film's time.
import {
  BoxGeometry, Color, ConeGeometry, EdgesGeometry, Group, InstancedBufferAttribute, InstancedMesh, LineBasicMaterial,
  LineSegments, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, NearestFilter, PerspectiveCamera, Quaternion, Scene,
  ShaderMaterial, TextureLoader, Vector3, WebGLRenderer,
} from "three";
import film from "./attention-film.json";

export const STARTS = [0, 4.2, 15.6, 29.2, 54.6];
const TOTAL = 60;
const REST = [4, 15.4, 28.9, 54, TOTAL]; // where a step button stops
const FIRST = 31.6, EACH = 2.5; // the first word, and the time each word takes
const PICKED = 1.75; // how far into its time a word is written
const DEMO = 1; // the word whose weights the third step explains
const NEAR = [25, 26, 27, 28]; // the four vectors shown close up

const V = (x, y, z) => new Vector3(x, y, z);
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const over = (t, a, b) => ease((t - a) / (b - a));
const during = (t, a, b, fade = 0.35) => Math.min(over(t, a, a + fade), 1 - over(t, b - fade, b));

// Weights sum to one. Colour and height use one scale for every word, up to TOP.
const WEIGHTS = film.attention.map((row) => { const sum = row.reduce((a, b) => a + b); return row.map((v) => v / sum); });
const TOP = 0.2;
const SHARES = WEIGHTS.map((row) => row.map((v) => clamp(v / TOP)));

// ---- Where things stand, for normal, upright and low screens ----
// look and give start in the third step as asked and fed, and end in the fourth.
const slot = (i) => i * 0.112 + Math.floor(i / 8) * 0.12 + 0.05;
const PLACES = {
  wide: {
    turned: V(0, 1, 0), sheet: (i) => V(5.4, 4 - slot(i), 0), hidden: (i) => V(-3.5, 4 - slot(i), -0.3), long: 7,
    near: (n) => V(5.4, -5.3 - n * 0.7, 0), nearLong: 7, nearThick: 0.56, zoom: [V(12.5, 0.62, 0), V(13, 0.62, 0), V(13, -6.35, 0), V(12.6, -6.35, 0)],
    bar: (i) => V(12.7, 4 - slot(i), 0), barLong: 1.7,
    sum: { at: V(5.4, -7, 0), long: 5.6 }, sumLater: { at: V(6.3, 0.2, 0), long: 2.8 },
    state: V(13.4, -7, 0), stateLater: V(11.2, 0.2, 0), size: 2.3,
    look: [V(13.4, -5.6, 0), V(13.4, -5, 0), V(13.4, -4.4, 0)], lookLater: [V(11, 1.5, 0), V(11, 2.7, 0), V(5.2, 2.7, 0)],
    give: [V(11.2, -7, 0), V(11.7, -7, 0), V(12.1, -7, 0)], giveLater: [V(9.2, 0.2, 0), V(9.6, 0.2, 0), V(10, 0.2, 0)],
    take: [V(5.2, 0.2, 0), V(6.2, 0.2, 0)], write: [V(11.2, -1.1, 0), V(11.2, -2.1, 0)],
    back: [V(13.6, -3, 0), V(14.3, -3, 0), V(14.3, 0, 0), V(12.5, 0, 0)], begin: [V(14.3, 0, 0), V(12.5, 0, 0)],
    loop: [V(11.5, 1.5, 0), V(11.5, 2.3, 0), V(12.1, 2.3, 0), V(12.1, 1.5, 0)],
    text: {
      near: [V(5.1, -5.8, 0), -1, 0], state: [V(13.4, -8.45, 0), 0, 1], stateLater: [V(11, -1.6, 0), -1, 0], score: [V(13, -5, 0), -1, 0], sum: [V(8.2, -7.4, 0), 0, 1],
      sumName: [V(8.2, -6.6, 0), 0, -1], sumLater: [V(7.7, 0.6, 0), 0, -1], hint: [V(0, -4.05, 0), 0, 1], look: [V(8.1, 2.75, 0), 0, -1], past: [V(14.5, 0.1, 0), -1, -1], begin: [V(14.5, 0.1, 0), -1, -1], choice: [V(10.4, -2.1, 0), 0, 1],
    },
  },
  low: {
    turned: V(0, 1, 0), sheet: (i) => V(6, 4 - slot(i), 0), hidden: (i) => V(-3.9, 4 - slot(i), -0.3), long: 7.8,
    near: (n) => V(17, 1.9 - n * 1.05, 0), nearLong: 9, nearThick: 0.86, zoom: [V(14, 0.35, 0), V(16.7, 0.35, 0)],
    bar: (i) => V(14.1, 4 - slot(i), 0), barLong: 2,
    sum: { at: V(6, -6.7, 0), long: 7.8 }, sumLater: { at: V(6.7, 0.4, 0), long: 5 },
    state: V(19.6, 0, 0), stateLater: V(14.4, 0.4, 0), size: 2.6,
    look: [V(18.1, 0, 0), V(17.5, 0, 0), V(16.7, 0, 0)], lookLater: [V(14.4, 1.9, 0), V(14.4, 3, 0), V(5.3, 3, 0)],
    give: [V(14.2, -6.7, 0), V(19.6, -6.7, 0), V(19.6, -1.5, 0)], giveLater: [V(11.9, 0.4, 0), V(12.3, 0.4, 0), V(12.9, 0.4, 0)],
    take: [V(5.3, 0.4, 0), V(6.5, 0.4, 0)], write: [V(15.9, 0.4, 0), V(17, 0.4, 0)],
    back: [V(21, -2.7, 0), V(21, -3.4, 0), V(14.8, -3.4, 0), V(14.8, -1.1, 0)], begin: [V(14.8, -3.4, 0), V(14.8, -1.1, 0)],
    loop: [V(13.6, -1, 0), V(13.6, -1.9, 0), V(14.3, -1.9, 0), V(14.3, -1.1, 0)],
    text: {
      near: [V(21.5, -1.8, 0), 0, 1], state: [V(21.1, 0, 0), 1, 0], stateLater: [V(13.4, -2.4, 0), -1, 0], score: [V(19.4, -1.4, 0), 0, 1], sum: [V(13.8, -7.1, 0), 0, 1],
      sumName: [V(7.6, -7.1, 0), 0, 1], sumLater: [V(9.2, 0, 0), 0, 1], hint: [V(0, -4.05, 0), 0, 1], look: [V(9.6, 3.05, 0), 0, -1], past: [V(17.9, -3.45, 0), 0, 1], begin: [V(14.8, -3.4, 0), 0, 1], choice: [V(17.1, 0.4, 0), 1, 0],
    },
  },
  narrow: {
    turned: V(1, 0, 0), sheet: (i) => V(-4 + slot(i), -5.8, 0), hidden: (i) => V(-4 + slot(i), 3.8, -0.3), long: 3.9,
    near: (n) => V(-4, -10.9 - n * 0.68, 0), nearLong: 8, nearThick: 0.54, zoom: [V(-0.62, -9.75, 0), V(-0.62, -10.55, 0)],
    bar: (i) => V(-4 + slot(i), -9.8, 0), barLong: 1.3,
    sum: { at: V(-5.8, -5.8, 0), long: 3.9 }, sumLater: { at: V(-4.1, -7.4, 0), long: 2.5 },
    state: V(0, -13.8, 0), stateLater: V(-0.05, -7.4, 0), size: 1.7,
    look: [V(0, -12.8, 0), V(0, -12.2, 0), V(0, -11.4, 0)], lookLater: [V(0.2, -6.45, 0), V(0.2, -5.9, 0), V(0.2, -5.1, 0)],
    give: [V(-5.8, -9.9, 0), V(-5.8, -13.8, 0), V(-1.05, -13.8, 0)], giveLater: [V(-1.5, -7.4, 0), V(-1.3, -7.4, 0), V(-1, -7.4, 0)],
    take: [V(-2.85, -5.1, 0), V(-2.85, -6.95, 0)], write: [V(0.95, -7.4, 0), V(1.6, -7.4, 0)],
    back: [V(4, -10, 0), V(4, -10.5, 0), V(0.45, -10.5, 0), V(0.45, -8.4, 0)], begin: [V(0.45, -10.5, 0), V(0.45, -8.4, 0)],
    loop: [V(-0.65, -8.3, 0), V(-0.65, -9, 0), V(-0.15, -9, 0), V(-0.15, -8.4, 0)],
    text: {
      near: [V(0, -13.3, 0), 0, 1], state: [V(0.5, -14.8, 0), 0, 1], stateLater: [V(1.3, -5.95, 0), 1, 0], score: [V(0.4, -12.1, 0), 1, 0], sum: [V(-5.5, -12.3, 0), 1, 0],
      sumName: [V(-5.5, -11.3, 0), 1, 0], sumLater: [V(-3.4, -7.85, 0), 0, 1], hint: [V(0, -4.05, 0), 0, 1], look: [V(0.3, -5.8, 0), 1, 0], past: [V(2.2, -10.55, 0), 0, 1], begin: [V(0.45, -10.5, 0), 0, 1], choice: [V(1.65, -8.35, 0), 1, 0],
    },
  },
};
const LATER_LONG = 3.2; // how deep the vectors stand behind the photograph in the fourth step

// The part of the world in view, and the pixels kept free above and below it.
const SHOTS = {
  wide: [
    { from: 0, to: 0, x: 0, y: 0, z: 0, w: 9, h: 8.6, turn: 0, tilt: 0, top: 44, low: 10 },
    { from: 4.2, to: 6.4, x: 0, y: -0.2, z: -4.6, w: 15.5, h: 14, turn: 40, tilt: 20, top: 56, low: 44 },
    { from: 8.8, to: 10.1, x: 0, y: 0, z: 0, w: 18, h: 12.6, turn: 0, tilt: 0, top: 56, low: 44 },
    { from: 10.1, to: 11.2, x: 4.5, y: -1.9, z: 0, w: 18, h: 12.6, turn: 0, tilt: 0, top: 56, low: 14 },
    { from: 15.7, to: 16.9, x: 5.4, y: -2.7, z: 0, w: 20, h: 13.8, turn: 0, tilt: 0, top: 40, low: 38 },
    { from: 29.5, to: 31.2, x: 5.1, y: -0.5, z: 0, w: 19.6, h: 10.6, turn: 13, tilt: 7, top: 8, low: 56 },
    { from: 54.6, to: 56.4, x: 4.5, y: 0, z: 0, w: 17.4, h: 8.4, turn: 0, tilt: 0, top: 12, low: 12 },
  ],
  low: [
    { from: 0, to: 0, x: 0, y: 0, z: 0, w: 9, h: 8.6, turn: 0, tilt: 0, top: 24, low: 10 },
    { from: 4.2, to: 6.4, x: 0, y: 0, z: -4.6, w: 15.5, h: 14, turn: 40, tilt: 20, top: 40, low: 24 },
    { from: 8.8, to: 10.1, x: 0, y: 0, z: 0, w: 31, h: 9, turn: 0, tilt: 0, top: 40, low: 24 },
    { from: 10.1, to: 11.2, x: 11, y: 0, z: 0, w: 31, h: 9, turn: 0, tilt: 0, top: 40, low: 24 },
    { from: 15.7, to: 16.9, x: 8.6, y: -2.2, z: 0, w: 27, h: 14, turn: 0, tilt: 0, top: 24, low: 6 },
    { from: 29.5, to: 31.2, x: 11, y: -0.8, z: 0, w: 31, h: 10.8, turn: 13, tilt: 6, top: 4, low: 46 },
    { from: 54.6, to: 56.4, x: 6, y: 0, z: 0, w: 20.6, h: 8.4, turn: 0, tilt: 0, top: 12, low: 12 },
  ],
  narrow: [
    { from: 0, to: 0, x: 0, y: 0, z: 0, w: 8.8, h: 8.4, turn: 0, tilt: 0, top: 36, low: 48 },
    { from: 4.2, to: 6.4, x: 0, y: 0, z: -4.4, w: 15, h: 14, turn: 38, tilt: 20, top: 56, low: 62 },
    { from: 8.8, to: 10.1, x: 0, y: 0, z: 0, w: 9.4, h: 17.6, turn: 0, tilt: 0, top: 56, low: 62 },
    { from: 10.1, to: 11.2, x: 0, y: -4.7, z: 0, w: 9.4, h: 17.6, turn: 0, tilt: 0, top: 48, low: 24 },
    { from: 15.7, to: 16.9, x: -0.8, y: -5.5, z: 0, w: 11.6, h: 19.2, turn: 0, tilt: 0, top: 26, low: 26 },
    { from: 29.5, to: 31.2, x: 0.9, y: -3.3, z: 0, w: 11.6, h: 14.8, turn: 10, tilt: 5, top: 4, low: 80 },
    { from: 54.6, to: 56.4, x: 0, y: 0, z: 0, w: 8.8, h: 8.2, turn: 0, tilt: 0, top: 4, low: 190 },
  ],
};
const HOME = { turn: 0, tilt: 0, zoom: 1, x: 0, y: 0 };

// ---- Materials ----
// Activations are grey and attention is orchid, so the two never read as one.
const SCALE = `
  vec3 orchid(float k) {
    vec3 a = vec3(.980, .937, .969), b = vec3(.886, .443, .757), c = vec3(.525, .180, .518);
    return k < .5 ? mix(a, b, k * 2.) : mix(b, c, k * 2. - 1.);
  }
  float light(vec3 n) { return .86 + .14 * max(n.z, max(n.y, 0.) * .9); }`;
const VERTEX = `
  attribute float cell;
  attribute float share;
  varying vec3 p, n, world;
  varying float id, k;
  void main() {
    p = position; n = normal; id = cell; k = share;
    vec4 at = instanceMatrix * vec4(position, 1.);
    world = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0], instanceMatrix[0]), dot(instanceMatrix[1], instanceMatrix[1]), dot(instanceMatrix[2], instanceMatrix[2]))));
    gl_Position = projectionMatrix * viewMatrix * at;
  }`;
const PATCH = `
  vec2 patchAt(vec2 inside) { float row = floor(id / 8. + .01), column = id - row * 8.; return vec2((column + inside.x) / 8., 1. - (row + 1. - inside.y) / 8.); }`;
const BLOCKS = `
  uniform sampler2D photo;
  uniform float focus, ink;
  varying vec3 p, n, world;
  varying float id, k;
  ${SCALE}${PATCH}
  void main() {
    vec3 c;
    if (n.z > .5) {
      c = texture2D(photo, patchAt(p.xy + .5)).rgb;
      c = mix(c, mix(c, vec3(1.), .34), focus * (1. - k));
      c = mix(c, vec3(.84, .33, .70), focus * .68 * k);
    } else c = mix(vec3(.93), orchid(.1 + .9 * k), focus) * light(world);
    gl_FragColor = vec4(mix(vec3(1.), c, ink), 1.);
  }`;
const VECTORS = `
  uniform sampler2D photo, bands, values;
  uniform float focus, ink, cap, narrow, haze, edge;
  varying vec3 p, n, world;
  varying float id, k;
  ${SCALE}${PATCH}
  void main() {
    // From afar each stripe averages 16 channels. Close up all 2,048 show.
    float fine = 1. - smoothstep(.4, 1.1, fwidth(p.z) * 2048.);
    float row = (72.5 - id) / 73.;
    float v = mix(texture2D(bands, vec2(p.z, row)).r, texture2D(values, vec2(p.z, row)).r, fine);
    vec3 grey = mix(vec3(.955, .95, .955), vec3(.3, .28, .31), min(1., v * 1.25));
    vec3 lit = mix(orchid(.12 + .3 * k), orchid(.35 + .65 * k), v);
    vec3 c = mix(grey, mix(mix(grey, vec3(1.), .55), lit, smoothstep(.05, .5, k)), focus) * light(world);
    if (cap > 0. && abs(n.z) < .5 && p.z < edge * cap) {
      vec2 inside = narrow > .5 ? vec2(p.x + .5, 1. - p.z / edge) : vec2(p.z / edge, p.y + .5);
      c = texture2D(photo, patchAt(inside)).rgb;
    }
    gl_FragColor = vec4(mix(vec3(1.), c, ink), haze < 0. ? 1. : haze * k);
  }`;
const SUM = `
  uniform sampler2D bands, values;
  uniform float a, b, blend, ink;
  varying vec3 p, n, world;
  varying float id, k;
  ${SCALE}
  float at(float word) {
    float fine = 1. - smoothstep(.4, 1.1, fwidth(p.z) * 2048.);
    float row = (8.5 - word) / 73.;
    return mix(texture2D(bands, vec2(p.z, row)).r, texture2D(values, vec2(p.z, row)).r, fine);
  }
  void main() {
    vec3 c = orchid(.08 + .92 * mix(at(a), at(b), blend)) * light(world);
    gl_FragColor = vec4(mix(vec3(1.), c, ink), 1.);
  }`;
const BARS = `
  uniform float ink;
  varying vec3 p, n, world;
  varying float id, k;
  ${SCALE}
  void main() { gl_FragColor = vec4(mix(vec3(1.), orchid(.3 + .7 * k) * light(world), ink), 1.); }`;

const uniforms = (o) => Object.fromEntries(Object.entries(o).map(([name, value]) => [name, { value }]));

export async function start(root, steps) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const [stage, layer, cube, reset, toggle, speech, wave, listen, sound] = ["stage", "labels", "cube", "reset", "toggle", "speech", "wave", "listen", "sound"].map(find);
  const words = [...speech.querySelectorAll("[data-word]")];
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const load = new TextureLoader();
  const [photo, bands, values] = await Promise.all(["photo", "bands", "features"].map((name) => load.loadAsync(stage.dataset[name])));
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setClearColor("#ffffff");
  renderer.domElement.setAttribute("aria-hidden", "true");
  photo.anisotropy = renderer.capabilities.getMaxAnisotropy();
  [bands, values].forEach((t) => { t.generateMipmaps = false; t.minFilter = LinearFilter; t.magFilter = NearestFilter; });
  bands.minFilter = NearestFilter;
  values.minFilter = NearestFilter;
  stage.prepend(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 1, 400);
  const HALF = Math.tan((12 * Math.PI) / 180);
  let W = 1, H = 1, form = "wide", time = 0, known = 0;

  // ---- The things in the scene ----
  const cells = range(64, (i) => i);
  function many(fragment, values, base, ids = cells, clear = false) {
    const count = ids.length;
    const geometry = base.clone();
    const shares = new InstancedBufferAttribute(new Float32Array(count), 1);
    geometry.setAttribute("cell", new InstancedBufferAttribute(Float32Array.from(ids), 1));
    geometry.setAttribute("share", shares);
    const mesh = new InstancedMesh(geometry, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: fragment, uniforms: uniforms(values), transparent: clear, depthWrite: !clear }), count);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, shares, u: mesh.material.uniforms };
  }
  const forward = new BoxGeometry().translate(0, 0, 0.5); // grows along its own z
  const blocks = many(BLOCKS, { photo, focus: 0, ink: 1 }, forward);
  const look = { photo, bands, values, focus: 0, ink: 1, cap: 0, narrow: 0, haze: -1, edge: 0.08 };
  const vectors = many(VECTORS, look, forward);
  const parts = many(VECTORS, { ...look, focus: 1 }, forward, cells, true);
  const near = many(VECTORS, { ...look, cap: 1 }, forward, NEAR);
  const bars = many(BARS, { ink: 1 }, forward);
  const sum = many(SUM, { bands, values, a: DEMO, b: DEMO, blend: 0, ink: 1 }, forward, [0]);

  // Keeps the vectors that wait behind the photograph out of sight.
  const screen = new Mesh(new BoxGeometry(8, 8, 0.01), new MeshBasicMaterial());
  screen.position.z = -0.03;
  scene.add(screen);

  const decoder = new Group();
  const box = new BoxGeometry();
  const face = new Mesh(box, new MeshBasicMaterial({ color: "#f3f2f4", polygonOffset: true, polygonOffsetFactor: 1 }));
  const rim = new LineSegments(new EdgesGeometry(box), new LineBasicMaterial());
  decoder.add(face, rim);
  scene.add(decoder);

  // An arrow of straight runs that draws itself from its start to its head.
  const PALE = new Color("#ffffff"), CALM = new Color("#a9a5ab"), DARK = new Color("#262329");
  function arrow() {
    const group = new Group(), material = new MeshBasicMaterial();
    const runs = range(3, () => new Mesh(box, material)), head = new Mesh(new ConeGeometry(0.17, 0.4, 20), material);
    group.add(...runs, head);
    scene.add(group);
    return (at, drawn, ink = 1, strong = 1) => {
      group.visible = drawn > 0.01 && ink > 0.01;
      if (!group.visible) return;
      material.color.copy(PALE).lerp(CALM.clone().lerp(DARK, strong), ink);
      const lengths = at.slice(1).map((p, i) => p.distanceTo(at[i]));
      let left = lengths.reduce((a, b) => a + b) * drawn;
      runs.forEach((run, i) => {
        const long = Math.min(left, lengths[i] ?? 0);
        run.visible = long > 0.001;
        if (!run.visible) return;
        left -= long;
        const way = at[i + 1].clone().sub(at[i]).normalize(), tip = at[i].clone().addScaledVector(way, long);
        const cut = left > 0.001 ? 0 : 0.2;
        run.position.copy(at[i]).add(tip).multiplyScalar(0.5).addScaledVector(way, -cut / 2);
        run.scale.set(0.06, Math.max(long - cut, 0.01) + 0.06, 0.06);
        run.quaternion.setFromUnitVectors(V(0, 1, 0), way);
        head.position.copy(tip).addScaledVector(way, -0.2);
        head.quaternion.setFromUnitVectors(V(0, 1, 0), way);
      });
    };
  }
  const arrows = Object.fromEntries(["zoom", "look", "take", "give", "write", "begin", "back", "loop"].map((name) => [name, arrow()]));

  // ---- The state of the film ----
  const matrix = new Matrix4(), turn = new Quaternion(), half = new Quaternion();
  const word = (t) => clamp(Math.floor((t - FIRST) / EACH), -1, 8);
  // The weights on show, easing from one word to the next.
  function attention(t) {
    const now = word(t), k = now < 0 ? 0 : over(t - FIRST - now * EACH, 0.35, 0.95);
    const was = now < 1 ? DEMO : now - 1, next = now < 0 ? DEMO : now;
    return { was, next, k, share: cells.map((i) => mix(SHARES[was][i], SHARES[next][i], k)) };
  }

  function draw(t) {
    const place = PLACES[form];
    const { was, next, k, share } = attention(t);
    const grid = over(t, 2.8, 3.8) * (1 - over(t, 55, 56.4));
    const lit = over(t, 20.8, 22), focus = lit * (1 - over(t, 54.6, 55.8));
    const gone = over(t, 54.4, 55.4);

    // The tensor grows behind the photograph. Once the camera faces it, the
    // rows slide out from there to their own places, one grid row at a time.
    const laid = t >= 10.2 && t < 30.1;
    const deep = laid ? 0 : t < 10.2 ? 8.6 * over(t, 4.9, 7) : LATER_LONG * over(t, 30.2, 31.2) * (1 - gone);
    blocks.u.ink.value = over(t, 0, 0.9);
    blocks.u.focus.value = focus;
    cells.forEach((i) => {
      const row = Math.floor(i / 8), column = i % 8;
      const wide = 1 - 0.05 * grid;
      matrix.makeScale(wide, wide, 0.06 + share[i] * 1.5 * focus);
      matrix.setPosition(column - 3.5, 3.5 - row, 0);
      blocks.mesh.setMatrixAt(i, matrix);
      blocks.shares.array[i] = share[i];

      const rest = turn.setFromAxisAngle(place.turned, Math.PI / 2);
      if (laid) {
        const out = over(t, 10.7 + row * 0.16, 11.8 + row * 0.16);
        matrix.compose(place.hidden(i).lerp(place.sheet(i), out), rest, V(0.082, 0.082, place.long));
      } else matrix.compose(V(column - 3.5, 3.5 - row, -0.02), half.setFromAxisAngle(place.turned, Math.PI), V(0.86, 0.86, Math.max(deep, 0.001)));
      vectors.mesh.setMatrixAt(i, matrix);
      vectors.shares.array[i] = share[i];

      // Each weighted vector moves into the sum.
      const late = i / 63, join = over(t, 24.2 + late * 0.4, 25.8 + late * 0.4);
      matrix.compose(place.sheet(i).add(V(0, 0, 0.1)).lerp(place.sum.at.clone().add(V(0, 0, 0.3)), join), rest, V(mix(0.1, 0.5, join), mix(0.1, 0.5, join), mix(place.long, place.sum.long, join)));
      parts.mesh.setMatrixAt(i, matrix);
      parts.shares.array[i] = SHARES[DEMO][i];

      const tall = SHARES[DEMO][i] * place.barLong * lit;
      matrix.compose(place.bar(i), rest, V(0.1, 0.1, Math.max(tall, 0.001)));
      bars.mesh.setMatrixAt(i, matrix);
      bars.shares.array[i] = SHARES[DEMO][i];
    });
    const folded = 1 - over(t, 29.3, 30);
    screen.visible = laid && t < 12.8;
    vectors.mesh.visible = t > 4.9 && gone < 0.99 && (!laid || folded > 0.01);
    vectors.u.focus.value = focus;
    vectors.u.ink.value = laid ? folded : 1;
    vectors.u.cap.value = laid ? 1 : 0;
    vectors.u.narrow.value = parts.u.narrow.value = form === "narrow" ? 1 : 0;
    parts.mesh.visible = t > 24.2 && t < 26.9;
    parts.u.haze.value = 0.85 * during(t, 24.2, 26.9, 0.5);
    bars.mesh.visible = t > 20.8 && folded > 0.01;
    bars.u.ink.value = folded;

    // Four of the rows close up, each starting with its piece of the photograph.
    const close = during(t, 12.9, 16, 0.6);
    NEAR.forEach((_, n) => {
      const open = over(t, 12.9 + n * 0.12, 13.6 + n * 0.12);
      matrix.compose(place.near(n), half.setFromAxisAngle(V(0, 1, 0), Math.PI / 2), V(place.nearThick, place.nearThick, Math.max(place.nearLong * open, 0.001)));
      near.mesh.setMatrixAt(n, matrix);
    });
    near.mesh.visible = close > 0.01;
    near.u.ink.value = close;
    near.u.edge.value = place.nearThick / place.nearLong;
    [blocks, vectors, parts, bars, near].forEach((o) => { o.mesh.instanceMatrix.needsUpdate = o.shares.needsUpdate = true; });

    // Into the fourth step the context vector and the decoder move together,
    // still joined by their arrows. Where they swap sides, the vector leads.
    const follow = over(t, 29.9, 31.2), lead = form === "wide" ? follow : over(t, 29.5, 30.6);
    const { at, long } = place.sum, later = place.sumLater;
    turn.setFromAxisAngle(place.turned, Math.PI / 2).slerp(half.setFromAxisAngle(V(0, 1, 0), Math.PI / 2), lead);
    matrix.compose(at.clone().lerp(later.at, lead), turn, V(0.62, 0.62, mix(long, later.long, lead)));
    sum.mesh.setMatrixAt(0, matrix);
    sum.mesh.instanceMatrix.needsUpdate = true;
    sum.u.ink.value = over(t, 25.2, 26.2) * (1 - gone);
    sum.mesh.visible = sum.u.ink.value > 0.01;
    sum.u.a.value = was;
    sum.u.b.value = next;
    sum.u.blend.value = k;

    const shown = over(t, 16.2, 17) * (1 - gone);
    decoder.visible = shown > 0.01;
    decoder.position.copy(place.state).lerp(place.stateLater, follow);
    decoder.scale.setScalar(place.size);
    face.material.color.set("#f3f2f4").lerp(PALE, 1 - shown);
    rim.material.color.copy(PALE).lerp(DARK, shown);

    // One word goes around the loop. State and features give the weights, the
    // weights give the context, and the decoder picks a word that feeds back.
    const within = since(t), ready = over(t, 31.2, 31.5), stay = 1 - gone;
    const beat = (a, b) => (t < FIRST ? 0 : during(within, a, b, 0.2));
    // Paths straighten while their ends travel, and stay outside the decoder.
    const path = (from, to, first, last) => {
      const [a, b, c] = from.map((p, i) => p.clone().lerp(to[i], [first, (first + last) / 2, last][i]));
      return [a, b.lerp(a.clone().add(c).multiplyScalar(0.5), clamp(2 * Math.sin((Math.PI * (first + last)) / 2))), c];
    };
    const clear = (p) => {
      const off = p.clone().sub(decoder.position), far = Math.max(Math.abs(off.x), Math.abs(off.y)), least = place.size * 0.54;
      return far < least ? p.copy(decoder.position).addScaledVector(off, least / far) : p;
    };
    const early = 1 - follow, aimed = over(t, 29.8, 30.9);
    const look = path(place.look, place.lookLater, follow, aimed), give = path(place.give, place.giveLater, lead, follow);
    clear(look[0]);
    clear(give[2]);
    const drawn = ready > 0 ? 1 : 0;
    arrows.zoom(place.zoom, over(t, 12.7, 13.2), close, 0.3);
    arrows.look(look, over(t, 17, 17.6), stay, Math.max(early, beat(0.1, 0.8)));
    arrows.take(place.take, drawn, ready * stay, beat(0.6, 1.2));
    arrows.give(give, over(t, 26.3, 27), stay, Math.max(early, beat(0.9, 1.5)));
    arrows.write(place.write, drawn, ready * stay, beat(1.2, 1.9));
    arrows.begin(place.begin, drawn, t < FIRST + EACH ? ready : 0, beat(0, 0.7));
    const again = t < FIRST + EACH ? 0 : 1;
    arrows.back(place.back, again, stay, beat(0, 0.7));
    arrows.loop(place.loop, drawn, ready * stay, beat(0.9, 1.5));
    return { place, lead, follow };
  }

  // ---- Labels ----
  const sentence = [...words.map((w) => w.textContent), "<end>"];
  const label = (at, alpha, kind = "") => {
    const el = document.createElement("span");
    el.className = `scene-label ${kind}`;
    layer.append(el);
    return { el, at, alpha, text: null };
  };
  const say = (l, text) => { l.write = text; return l; };
  const fixed = (text) => () => text;
  const since = (t) => (t - FIRST) - Math.max(word(t), 0) * EACH; // seconds into the word being written
  const state = (t) => (t < FIRST ? 0 : word(t) + (since(t) > 1.4 ? 1 : 0));
  const later = (t) => 1 - over(t, 54.4, 54.8);
  // The most likely words of each step. The first is the one that is written.
  const REACH = "Each vector also draws on a wide, overlapping area around its square.";
  const CHOICES = film.choices.map((step) => {
    const rest = 100 - step.reduce((sum, [, share]) => sum + share, 0);
    const line = ([name, share], kind) => `<span class="choice-row ${kind}"><i>${name.replace("<", "&lt;")}</i><svg viewBox="0 0 100 6" preserveAspectRatio="none"><rect height="6" data-share="${share}"/></svg><i>${share}%</i></span>`;
    return `<strong>Illustrative probabilities</strong>${step.map((c, i) => line(c, i ? "" : "is-first")).join("")}${line(["other words", rest], "is-rest")}`;
  });
  function choose(el, t) {
    const grown = over(since(t), 1.3, 1.7);
    el.querySelectorAll("rect").forEach((bar) => bar.setAttribute("width", bar.dataset.share * grown));
    el.classList.toggle("is-picked", since(t) > PICKED - 0.1);
  }
  const labels = [
    say(label("top", (t) => during(t, 0.6, 4.3), "is-strong"), fixed("Input image")),
    say(label("top", (t) => during(t, 5, 15.6), "is-strong"), (t) => `InceptionV3<small>8 × 8 × 2048${t > 11 ? " → 64 × 2048" : ""}</small>`),
    say(label(() => [V(0, -4, 0), 0, 1], (t) => during(t, 5.8, 9), "is-small"), fixed("8")),
    say(label(() => [V(-4, 0, 0), -1, 0], (t) => during(t, 5.8, 9), "is-small"), fixed("8")),
    say(label(() => [V(4, -4, -4.3), 0.6, 0.7], (t) => during(t, 6.3, 9), "is-small"), fixed("2048")),
    say(label(() => (form === "low" ? [V(4, 0, -9.5), 1, 0] : "bottom"), (t) => during(t, 6.6, 10.3), "is-small is-note"), fixed(REACH)),
    say(label((p) => (form === "wide" ? [V(0, -8, 0), 0, -1] : null), (t) => (form === "wide" ? during(t, 12.6, 15.6) : 0), "is-small is-note"), fixed(REACH)),
    say(label((p) => p.text.near, (t) => during(t, 13.2, 15.8), "is-small"), fixed("4 of the 64 vectors")),
    say(label("top", (t) => during(t, 17, 29.3), "is-strong"), fixed("Spatial attention")),
    say(label((p, m) => m(p.state, p.stateLater, "follow"), (t) => Math.min(over(t, 16.6, 17), later(t)), "is-symbol"), (t) => (t < 31.2 ? "h<sub>t−1</sub>" : `h<sub>${state(t)}</sub>`)),
    say(label((p, m) => {
      if (form === "wide") return m(p.text.state, p.text.stateLater, "follow");
      return [p.text.state[0].clone().sub(p.state).add(decoder.position), ...p.text.state.slice(1)];
    }, (t) => Math.min(over(t, 16.6, 17), form === "wide" ? later(t) : 1 - over(t, 31.1, 31.35))), fixed("Caption decoder")),
    say(label((p) => p.text.stateLater, (t) => (form === "wide" ? 0 : Math.min(over(t, 31.05, 31.3), later(t)))), fixed("Caption decoder")),
    say(label((p) => p.text.score, (t) => during(t, 17.2, 20.6), "is-math"), fixed("e<sub>i</sub> = score(v<sub>i</sub>, h<sub>t−1</sub>)")),
    say(label((p) => p.text.score, (t) => during(t, 20.6, 24), "is-math"), fixed("α = softmax(e)")),
    say(label((p) => p.text.sum, (t) => during(t, 24.6, 29.4), "is-math"), fixed("c = Σ α<sub>i</sub>v<sub>i</sub>")),
    say(label((p, m) => m(p.text.sumName, p.text.sumLater, "lead"), (t) => Math.min(over(t, 25.6, 26), later(t), form === "narrow" ? 1 - during(t, 29.5, 30.7) : 1), "is-small"), (t) => (W < 300 && t > 30 ? "Context<br>vector" : "Context vector")),
    say(label((p) => p.text.hint, (t) => Math.min(over(t, 21, 21.6), 1 - over(t, 54.2, 54.6)), "is-small is-legend"), fixed(`Illustrative attention <span><i>0%</i><b></b><i>${TOP * 100}%</i></span>`)),
    say(label((p) => p.text.look, (t) => Math.min(over(t, 31.1, 31.4), later(t)), "is-math is-small"), (t) => `h<sub>${Math.max(word(t), 0)}</sub>`),
    say(label((p) => p.text.begin, (t) => during(t, 31.1, FIRST + EACH + 0.1, 0.25), "is-small"), fixed("&lt;start&gt;")),
    say(label((p) => p.text.past, (t) => (word(t) < 1 ? 0 : Math.min(over(since(t), 0.05, 0.3), later(t))), "is-small"), (t) => sentence[Math.max(word(t) - 1, 0)]),
    { ...say(label((p) => p.text.choice, (t) => (t < FIRST ? 0 : Math.min(over(since(t), 1.2, 1.45), 1 - (word(t) < 8 ? over(since(t), 2.35, 2.5) : 0), later(t))), "is-small is-choice"), (t) => CHOICES[Math.max(word(t), 0)]), after: choose },
  ];

  function write(t, { place, lead, follow }) {
    // A label that travels with its part, from its place in one step to the next.
    const moved = (a, b, by) => {
      const [from, to] = [a, b].map((v) => (Array.isArray(v) ? v : [v, 0, 0])), k = by === "lead" ? lead : follow;
      return [from[0].clone().lerp(to[0], k), mix(from[1], to[1], k), mix(from[2], to[2], k)];
    };
    const taken = [], home = !view.turn && !view.tilt && view.zoom === 1;
    labels.forEach((l) => {
      const alpha = l.alpha(t), spot = typeof l.at === "string" ? l.at : l.at(place, moved), at = typeof spot === "string" ? null : spot;
      const [point, across, down] = Array.isArray(at) ? at : [at, 0, 0];
      l.el.style.visibility = alpha > 0.02 ? "visible" : "hidden";
      if (alpha <= 0.02) return;
      const text = l.write(t);
      if (text !== l.text) { l.el.innerHTML = l.text = text; l.w = 0; }
      if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
      l.after?.(l.el, t);
      let x = W / 2, y = spot === "bottom" ? H - l.h / 2 - 4 : l.h / 2 + 2;
      if (at) {
        const on = point.clone().project(camera);
        x = ((on.x + 1) / 2) * W + across * (l.w / 2 + 6);
        y = ((1 - on.y) / 2) * H + down * (l.h / 2 + 4);
      }
      // From other angles two labels can meet. The one listed first stays.
      const box = [x - l.w / 2, y - l.h / 2, x + l.w / 2, y + l.h / 2];
      const met = !home && ((!at && view.zoom > 1.3) || taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]));
      if (met) l.el.style.visibility = "hidden";
      else taken.push(box);
      if (view.zoom < 1.05) { x = clamp(x, l.w / 2, W - l.w / 2); y = clamp(y, l.h / 2, H - l.h / 2); }
      l.el.style.opacity = alpha;
      l.el.style.transform = `translate(${(x - l.w / 2).toFixed(1)}px, ${(y - l.h / 2).toFixed(1)}px)`;
    });

    // The caption is also the way back to any of its words.
    const now = word(t), closing = t >= 55;
    const written = clamp((t - FIRST - PICKED) / EACH + 1, 0, 8);
    speech.classList.toggle("is-closing", closing);
    speech.classList.toggle("is-shown", t >= FIRST);
    speech.style.opacity = closing ? over(t, 55.3, 56.3) : 1 - over(t, 54.5, 54.95);
    known = Math.max(known, Math.floor(written + 0.001));
    words.forEach((w, i) => {
      const on = i < Math.floor(written + 0.001);
      w.classList.toggle("is-known", i < known);
      w.classList.toggle("is-on", on);
      w.classList.toggle("is-now", !closing && i === now && on);
      if (!closing && i === now && on) w.setAttribute("aria-current", "true");
      else w.removeAttribute("aria-current");
    });
    wave.classList.toggle("is-shown", t > 56.6);
    if (closing && form !== "narrow") {
      const edge = V(4, 0, 0).project(camera);
      speech.style.left = view.zoom === 1 && !view.turn ? `${((edge.x + 1) / 2) * W + clamp(W * 0.06, 20, 56)}px` : speech.style.left;
    } else speech.style.left = "";
  }

  // ---- The camera ----
  const view = { ...HOME }, goal = { ...HOME };
  function shot(t) {
    return SHOTS[form].reduce((s, next) => {
      const k = next.to === 0 ? 1 : over(t, next.from, next.to);
      return Object.fromEntries(Object.keys(next).map((name) => [name, mix(s[name], next[name], k)]));
    });
  }
  function aim(t) {
    const s = shot(t);
    // On the smallest phones the caption takes a third line.
    if (form === "narrow" && W < 300) {
      const writing = over(t, 29.5, 31.2) * (1 - over(t, 54.6, 56.4));
      s.low += 24 * writing;
      s.x += 0.5 * writing;
    }
    const room = H - s.top - s.low;
    const unit = Math.max(s.h / room, s.w / W); // world units in one pixel
    const angle = ((s.turn + view.turn) * Math.PI) / 180, lift = (clamp(s.tilt + view.tilt, -8, 60) * Math.PI) / 180;
    const out = V(Math.sin(angle) * Math.cos(lift), Math.sin(lift), Math.cos(angle) * Math.cos(lift));
    const right = V(Math.cos(angle), 0, -Math.sin(angle)), up = out.clone().cross(right);
    const at = V(s.x, s.y, s.z).addScaledVector(up, ((s.top - s.low) / 2) * unit)
      .addScaledVector(right, -view.x * unit).addScaledVector(up, view.y * unit);
    camera.position.copy(at).addScaledVector(out, (H * unit) / 2 / HALF / view.zoom);
    camera.up.copy(up);
    camera.lookAt(at);
    camera.updateMatrixWorld();
  }

  function paint() {
    const state = draw(time);
    aim(time);
    renderer.render(scene, camera);
    write(time, state);
    const now = STARTS.reduce((n, s, i) => (time >= s ? i : n), 0);
    steps.show(now);
    steps.reveal(time > 57.4);
  }

  // ---- Time ----
  let frame = null, last = 0, playing = false, visible = false, started = false, explore = false;
  const ended = () => time >= TOTAL;
  function run(now) {
    frame = null;
    const gap = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (playing) {
      time = Math.min(time + gap, TOTAL);
      if (ended()) setPlaying(false);
    }
    let moving = false;
    const pull = calm ? 1 : 1 - Math.exp(-gap * 9);
    Object.keys(HOME).forEach((name) => {
      const left = goal[name] - view[name];
      if (Math.abs(left) < (name === "zoom" ? 0.001 : 0.05)) view[name] = goal[name];
      else { view[name] += left * pull; moving = true; }
    });
    paint();
    if (visible && (playing || moving)) frame = requestAnimationFrame(run);
  }
  function wake() {
    if (frame !== null) return;
    last = performance.now();
    frame = requestAnimationFrame(run);
  }
  function setPlaying(on) {
    playing = on;
    steps.button(on ? "pause" : ended() ? "again" : "play");
    if (on) quiet();
    wake();
  }
  function stop(at) { time = at; setPlaying(false); }

  steps.ticks.forEach((tick, i) => tick.addEventListener("click", () => { settle(); stop(REST[i]); }));
  words.forEach((w, i) => w.addEventListener("click", () => stop(FIRST + i * EACH + EACH - 0.04)));
  toggle.addEventListener("click", () => {
    if (calm) { stop(ended() ? REST[0] : REST.find((r) => r > time + 0.01)); return; }
    if (!playing) {
      if (ended()) time = known = 0;
      settle();
    }
    setPlaying(!playing);
  });

  // ---- The spoken caption, only when asked for ----
  const strokes = [...wave.querySelectorAll("rect")];
  let hearing = null;
  function follow() {
    const k = sound.paused ? 0 : sound.currentTime / (sound.duration || film.seconds);
    strokes.forEach((s, i) => s.classList.toggle("is-heard", !sound.paused && i / strokes.length <= k));
    hearing = sound.paused ? null : requestAnimationFrame(follow);
  }
  function quiet() { sound.pause(); sound.currentTime = 0; }
  listen.addEventListener("click", () => { if (sound.paused) sound.play(); else quiet(); });
  ["play", "pause", "ended"].forEach((type) => sound.addEventListener(type, () => {
    const on = type === "play";
    listen.setAttribute("aria-pressed", on);
    listen.setAttribute("aria-label", on ? "Stop the spoken caption" : "Hear the caption");
    if (hearing === null) follow();
  }));

  // ---- Turning and zooming, only once the cube is on ----
  function settle() {
    goal.turn -= Math.round(view.turn / 360) * 360;
    view.turn -= Math.round(view.turn / 360) * 360;
    Object.assign(goal, HOME);
  }
  function setExplore(on) {
    if (explore === on) return;
    explore = on;
    cube.setAttribute("aria-pressed", on);
    stage.classList.toggle("is-open", on);
    stage.tabIndex = on ? 0 : -1;
    if (!on && document.activeElement === reset) cube.focus({ preventScroll: true });
    reset.hidden = !on;
    fingers.clear();
    if (!on) settle();
    wake();
  }
  function turnBy(dx, dy) {
    const base = shot(time).tilt;
    goal.turn -= dx * 0.4;
    goal.tilt = clamp(goal.tilt + dy * 0.3, -base - 8, 60 - base);
    wake();
  }
  function moveBy(dx, dy) {
    goal.x = clamp(goal.x + dx / goal.zoom, -W, W);
    goal.y = clamp(goal.y + dy / goal.zoom, -H, H);
    wake();
  }
  function zoomBy(by, x = W / 2, y = H / 2) {
    const before = goal.zoom;
    goal.zoom = clamp(before * by, 0.7, 14);
    const k = 1 / before - 1 / goal.zoom;
    goal.x = clamp(goal.x - (x - W / 2) * k, -W, W);
    goal.y = clamp(goal.y - (y - H / 2) * k, -H, H);
    wake();
  }
  cube.addEventListener("click", () => setExplore(!explore));
  reset.addEventListener("click", () => setExplore(false));
  document.addEventListener("pointerdown", (e) => { if (!root.contains(e.target)) setExplore(false); });

  const fingers = new Map();
  const spot = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  let sideways = false;
  stage.addEventListener("pointerdown", (e) => {
    if (!explore || e.target.closest("button")) return;
    fingers.set(e.pointerId, spot(e));
    sideways = e.button === 2 || e.shiftKey;
    stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const now = spot(e), dx = now[0] - was[0], dy = now[1] - was[1];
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
    zoomBy(Math.exp(-clamp(e.deltaY, -60, 60) * (e.ctrlKey ? 0.012 : 0.004)), ...spot(e));
  }, { passive: false });
  stage.addEventListener("keydown", (e) => {
    if (!explore || e.target !== stage) return;
    const act = { ArrowLeft: () => turnBy(-30, 0), ArrowRight: () => turnBy(30, 0), ArrowUp: () => turnBy(0, -24), ArrowDown: () => turnBy(0, 24), "+": () => zoomBy(1.25), "=": () => zoomBy(1.25), "-": () => zoomBy(0.8), Escape: () => setExplore(false) }[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  });

  // ---- Fitting the page ----
  function layout() {
    W = stage.clientWidth || 1;
    H = stage.clientHeight || 1;
    form = W / H < 1.12 ? "narrow" : W / H > 2 ? "low" : "wide";
    stage.classList.toggle("is-narrow", form === "narrow");
    stage.classList.toggle("is-snug", form === "wide" && W < 600);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    labels.forEach((l) => { l.w = 0; });
    paint();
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
    else { setExplore(false); quiet(); }
  }, { threshold: range(11, (i) => i / 10) }).observe(stage);
}
