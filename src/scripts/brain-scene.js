// The film on the brain tumor segmentation page. One real scan is drawn voxel
// by voxel, and its slices, matches, patches, outlines and tumor surface all
// come from tools/brain_example.py. Everything drawn is a function of the
// film's time. The brain's own unit is one voxel, which is one millimeter.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, Data3DTexture, FrontSide, GLSL3, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, PerspectiveCamera, PlaneGeometry,
  Quaternion, RGFormat, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer,
} from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import data from "./brain-example.json";

const STARTS = [0, 6, 17, 25, 32];
const REST = [5.5, 16.6, 24.6, 31.7, 38]; // where a step button stops
const TOTAL = REST[4], ANSWER = 36.4;
const FOV = 20, TONE = "#8f1d78", PALE = "#e07fbd"; // inside the tumor, and outside it
const [SX, SY, SZ] = data.size, SIDE = data.half * 2 + 1;

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const over = (t, a, b) => ease((t - a) / (b - a));
const during = (t, a, b, fade = 0.35) => Math.min(over(t, a, a + fade), 1 - over(t, b - fade, b));
const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
// Scan axes run left, posterior and superior. On the stage, up is superior.
const place = (x, y, z) => new Vector3(x + 0.5 - SX / 2, z + 0.5 - SZ / 2, SY / 2 - y - 0.5);
const SEED = place(...data.seed), TWIN = place(...data.twin);
const LEVEL = SEED.y; // the slice that holds both patches
const TOP = SZ / 2, MIDDLE = new Vector3(0, 0, 0);

// ---- Shaders ----
const VOLUME = `
  precision highp sampler3D;
  uniform sampler3D scan;
  uniform vec3 size, tone, pale;
  uniform float reach, grid, crisp;
  uniform vec3 seed;
  vec3 where(vec3 p) { return vec3(p.x, -p.z, p.y) / size + 0.5; }
  // One slice of the scan with its matched voxels, exactly as computed.
  vec3 slice(vec3 p) {
    vec3 q = where(p) * size;
    ivec3 cell = ivec3(clamp(floor(q), vec3(0.0), size - 1.0));
    vec2 exact = texelFetch(scan, cell, 0).rg;
    vec2 soft = texture(scan, vec3(q.xy, float(cell.z) + 0.5) / size).rg;
    float shade = mix(soft.r / clamp(soft.g * 1.07, 0.4, 1.0), exact.r, crisp); // the edge of the brain stays as bright as its tissue
    vec3 color = vec3(pow(shade, GAMMA));
    vec3 home = floor(where(seed) * size) + 0.5;
    float far = distance(vec3(cell) + 0.5, home);
    if (exact.g > 0.5 && exact.g < 0.99 && far <= reach) color = mix(color, exact.g > 0.953 ? tone : pale, 0.94);
    vec2 edge = abs(fract(q.xy - 0.5) - 0.5) / fwidth(q.xy);
    color = mix(color, vec3(0.0), grid * 0.35 * (1.0 - min(min(edge.x, edge.y), 1.0)));
    return color;
  }`;
const BRAIN = `
  ${VOLUME}
  uniform vec3 eye, light;
  uniform float cut, alpha, ghost;
  in vec3 at;
  out vec4 color;
  float inside(vec3 p) { return textureLod(scan, where(p), 1.3).g; }
  vec3 slope(vec3 p) {
    const vec2 e = vec2(2.0, 0.0);
    return vec3(inside(p - e.xyy) - inside(p + e.xyy), inside(p - e.yxy) - inside(p + e.yxy), inside(p - e.yyx) - inside(p + e.yyx));
  }
  // The scan just under the surface. Folds hold dark fluid, and vessels are bright.
  float under(vec3 p, vec3 n) {
    float least = 1.0, sum = 0.0;
    for (int i = 0; i < 7; i++) {
      float v = textureLod(scan, where(p - n * (2.5 + float(i) * 1.1)), 0.3).r;
      least = min(least, v);
      sum += v / 7.0;
    }
    return mix(sum, least, 0.55);
  }
  void main() {
    vec3 ray = normalize(at - eye), half_ = vec3(size.x, size.z, size.y) * 0.5;
    vec3 a = (-half_ - eye) / ray, b = (vec3(half_.x, min(half_.y, cut), half_.z) - eye) / ray;
    vec3 lo = min(a, b), hi = max(a, b);
    float near = max(max(lo.x, max(lo.y, lo.z)), 0.0), end = min(hi.x, min(hi.y, hi.z));
    if (near >= end) discard;
    vec3 start = eye + ray * near;
    if (ghost < 0.5 && ray.y < 0.0 && lo.y >= near - 1e-3 && cut < half_.y - 0.01 && texture(scan, where(start)).g > 0.5) {
      color = vec4(slice(vec3(start.x, cut - 0.01, start.z)), alpha);
      return;
    }
    float t = near, last = near;
    bool hit = false;
    for (int i = 0; i < 200; i++) {
      if (t > end) break;
      if (inside(eye + ray * t) > 0.5) { hit = true; break; }
      last = t;
      t += 1.4;
    }
    if (!hit) discard;
    for (int i = 0; i < 5; i++) {
      float m = (last + t) * 0.5;
      if (inside(eye + ray * m) > 0.5) t = m; else last = m;
    }
    vec3 p = eye + ray * t, n = normalize(slope(p) + 1e-5);
    float depth = under(p, n);
    float shade = 0.5 + 0.5 * clamp(dot(n, light) * 0.7 + 0.3, 0.0, 1.0);
    if (ghost > 0.5) {
      float rim = pow(1.0 - abs(dot(n, ray)), 2.0);
      color = vec4(vec3(0.2), alpha * (0.05 + 0.5 * rim + 0.5 * (1.0 - smoothstep(0.14, 0.44, depth))));
      return;
    }
    color = vec4(vec3((0.3 + 0.62 * smoothstep(0.12, 0.5, depth)) * shade * 1.12), alpha);
  }`;
const SHEET = `
  ${VOLUME}
  uniform float alpha;
  in vec3 at;
  out vec4 color;
  void main() {
    if (texture(scan, where(at)).g < 0.5) discard;
    color = vec4(slice(at), alpha);
  }`;
const INSIDE = "out vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const LEVELED = "uniform float level; out vec3 at; void main() { at = vec3(position.x, level, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0); }";
const VOXELS = `
  in vec4 spot; in float within; uniform vec3 tone, pale; uniform float reach; out vec3 paint; uniform vec3 light; out float lit;
  void main() {
    paint = within > 0.5 ? tone : pale;
    lit = 0.9 + 0.14 * max(dot(normal, light), 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(spot.xyz + position * step(spot.w, reach), 1.0);
  }`;
const SOLID = "uniform vec3 light; out float lit; void main() { lit = 0.8 + 0.34 * max(dot(normal, light), 0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const DOTS = "uniform float alpha; in float lit; in vec3 paint; out vec4 color; void main() { color = vec4(paint * lit, alpha); }";
const PLAIN = "uniform vec3 tone; uniform float alpha; in float lit; out vec4 color; void main() { color = vec4(tone * lit, alpha); }";
const GAMMA = 0.72; // the same for the slices and the patches

async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("scan missing");
  const packed = response.body.pipeThrough(new DecompressionStream("gzip"));
  const shades = new Uint8Array(await new Response(packed).arrayBuffer());
  const pairs = new Uint8Array(shades.length * 2);
  shades.forEach((v, i) => { pairs[i * 2] = v; pairs[i * 2 + 1] = v ? 255 : 0; });
  const spots = bytes(data.matches), within = bytes(data.within);
  for (let i = 0; i < spots.length; i += 3) pairs[(spots[i] + SX * (spots[i + 1] + SY * spots[i + 2])) * 2 + 1] = within[i / 3] ? 246 : 240; // brain, and a match
  return { shades, pairs, spots, within };
}

export async function start(root, steps) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const stage = find("stage"), layer = find("labels"), lines = find("lines"), toggle = find("toggle"), cube = find("cube"), reset = find("reset");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const { shades, pairs, spots, within } = await load(stage.dataset.scan);

  const renderer = new WebGLRenderer({ antialias: true, alpha: false });
  renderer.setClearColor("#fff", 1);
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.prepend(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(FOV, 1, 10, 9000), brain = new Group();
  scene.add(brain);

  const scan = Object.assign(new Data3DTexture(pairs, SX, SY, SZ), {
    format: RGFormat, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, unpackAlignment: 1, needsUpdate: true,
  });
  const shared = {
    scan: { value: scan }, size: { value: new Vector3(SX, SY, SZ) }, tone: { value: new Color(TONE).convertLinearToSRGB() }, pale: { value: new Color(PALE).convertLinearToSRGB() },
    seed: { value: SEED }, reach: { value: 0 }, grid: { value: 0 }, crisp: { value: 0 }, eye: { value: new Vector3() }, light: { value: new Vector3() },
  };
  const paint = (vertexShader, fragmentShader, own = {}, more = {}) => new ShaderMaterial({
    glslVersion: GLSL3, vertexShader, fragmentShader, defines: { GAMMA }, transparent: true, side: FrontSide,
    uniforms: { ...shared, alpha: { value: 1 }, ...own }, ...more,
  });
  const add = (geometry, material, order) => {
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    brain.add(mesh);
    return mesh;
  };
  const box = new BoxGeometry(SX, SZ, SY);
  const body = add(box, paint(INSIDE, BRAIN, { cut: { value: TOP }, ghost: { value: 0 } }, { depthTest: false, depthWrite: false }), 4);
  const shell = add(box, paint(INSIDE, BRAIN, { cut: { value: TOP }, ghost: { value: 1 } }, { depthTest: false, depthWrite: false }), 5);
  const sheet = add(new PlaneGeometry(SX, SY), paint(LEVELED, SHEET, { level: { value: 0 } }, { side: 2 }), 1);

  // Every matched voxel as a small cube, with its distance from the first one.
  const cells = new InstancedBufferGeometry().copy(new BoxGeometry(1, 1, 1));
  cells.setAttribute("spot", new InstancedBufferAttribute(Float32Array.from(range(spots.length / 3, (i) => {
    const p = place(spots[i * 3], spots[i * 3 + 1], spots[i * 3 + 2]);
    return [p.x, p.y, p.z, p.distanceTo(SEED)];
  }).flat()), 4));
  cells.setAttribute("within", new InstancedBufferAttribute(Float32Array.from(within), 1));
  cells.instanceCount = spots.length / 3;
  const matches = add(cells, paint(VOXELS, DOTS), 2);

  const surface = new BufferGeometry();
  const corners = new Uint16Array(bytes(data.points).buffer);
  surface.setAttribute("position", new BufferAttribute(Float32Array.from(range(corners.length / 3, (i) => place(...range(3, (k) => corners[i * 3 + k] / 64)).toArray()).flat()), 3));
  surface.setIndex(new BufferAttribute(new Uint16Array(bytes(data.faces).buffer), 1));
  surface.computeVertexNormals();
  const tumor = add(surface, paint(SOLID, PLAIN), 2);

  // The outline of the mask in every slice, from the top down.
  const path = new Uint16Array(bytes(data.outlines).buffer), segments = [], levels = [];
  let first = 0;
  data.slices.forEach(([z, count]) => {
    for (let i = first; i < first + count - 1; i++) {
      segments.push(...place(path[i * 2] / 8, path[i * 2 + 1] / 8, z).toArray(), ...place(path[i * 2 + 2] / 8, path[i * 2 + 3] / 8, z).toArray());
      levels.push(z);
    }
    first += count;
  });
  const [HIGH, LOW] = [levels[0], levels[levels.length - 1]];
  const thread = (points, linewidth) => {
    const mesh = new LineSegments2(new LineSegmentsGeometry().setPositions(points), new LineMaterial({ color: TONE, linewidth, transparent: true, depthTest: false }));
    mesh.renderOrder = 6;
    mesh.frustumCulled = false;
    brain.add(mesh);
    return mesh;
  };
  const ring = (z) => range(levels.length, (i) => i).filter((i) => levels[i] === z).flatMap((i) => segments.slice(i * 6, i * 6 + 6));
  const corner = (points) => range(points.length / 3, (i) => new Vector3(...points.slice(i * 3, i * 3 + 3)));
  const middle = ring(data.seed[2]); // the outline on the slice that holds both patches
  const rim = corner(ring(HIGH - 14)), brim = corner(middle);
  const outline = thread(segments, 1.5), traced = thread(middle, 3);
  const CORE = brim.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(brim.length);

  // The two patches, each voxel one square, in the same shades as the slice.
  const patches = [data.seed, data.twin].map(([x, y, z]) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIDE;
    canvas.className = "patch";
    const ink = canvas.getContext("2d"), image = ink.createImageData(SIDE, SIDE);
    range(SIDE * SIDE, (i) => {
      const shade = shades[x - data.half + (i % SIDE) + SX * (y - data.half + Math.floor(i / SIDE) + SY * z)];
      const grey = Math.round(Math.pow(shade / 255, GAMMA) * 255);
      image.data.set([grey, grey, grey, 255], i * 4);
    });
    ink.putImageData(image, 0, 0);
    layer.before(canvas);
    return canvas;
  });

  // ---- The camera ----
  // Each view turns the brain, tilts it towards the reader, and says which
  // point sits where on the stage and how many pixels one voxel takes.
  let sharpness = 2, pace = 2, slow = 0; // how many pixels are drawn for each pixel of the page
  let W = 1, H = 1, time = 0, spot = {}, views = {};
  const goal = { x: 0, y: 0, zoom: 1 }, view = { x: 0, y: 0, zoom: 1 }, spin = new Quaternion(), wanted = new Quaternion();
  const CROSS = new Vector3(1, 0, 0), UP = new Vector3(0, 1, 0), LIGHT = new Vector3(-0.42, 0.62, 0.66).normalize();
  const twist = new Quaternion(), lean = new Quaternion(), shift = new Vector3();
  function blend(t) {
    const legs = [
      [0, 3.6, "side", "cutaway"], [6, 7.3, "cutaway", "slice"], [8.4, 10, "slice", "voxel"], [11.9, 13.1, "voxel", "near"], [15.3, 16, "near", "matches"],
      [17, 17.6, "matches", "aside"], [25, 26, "aside", "slice"], [27.8, 28.7, "slice", "stack"], [32, 34.6, "stack", "final"],
    ];
    const leg = legs.findLast(([a]) => t >= a), k = over(t, leg[0], leg[1]), [a, b] = [views[leg[2]], views[leg[3]]];
    const size = Math.exp(mix(Math.log(a.size), Math.log(b.size), k));
    // While zooming, the point in view follows the scale, so the picture never swings away.
    const p = Math.abs(a.size - b.size) > 1 ? (1 / size - 1 / a.size) / (1 / b.size - 1 / a.size) : k;
    return { turn: mix(a.turn, b.turn, k), tilt: mix(a.tilt, b.tilt, k), size, x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), focus: a.focus.clone().lerp(b.focus, p) };
  }
  function aim(t) {
    const now = blend(t);
    twist.setFromAxisAngle(UP, now.turn * Math.PI / 180);
    lean.setFromAxisAngle(CROSS, now.tilt * Math.PI / 180);
    brain.quaternion.copy(spin).multiply(lean).multiply(twist);
    const base = spot.base;
    camera.zoom = (now.size / base) * view.zoom;
    camera.updateProjectionMatrix();
    brain.scale.setScalar(base);
    shift.copy(now.focus).multiplyScalar(-base).applyQuaternion(brain.quaternion);
    brain.position.set(shift.x + (now.x * W) / camera.zoom + view.x, shift.y + (now.y * H) / camera.zoom + view.y, shift.z);
    camera.position.set(0, 0, H / 2 / Math.tan(FOV * Math.PI / 360));
    brain.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    shared.eye.value.copy(brain.worldToLocal(camera.position.clone()));
    shared.light.value.copy(LIGHT).applyQuaternion(brain.quaternion.clone().invert());
  }
  const seen = (p) => {
    const v = brain.localToWorld(p.clone()).project(camera);
    return [(v.x + 1) * W / 2, (1 - v.y) * H / 2];
  };

  // ---- The drawing ----
  function draw(t) {
    const set = (mesh, alpha) => { mesh.visible = alpha > 0.004; mesh.material.uniforms.alpha.value = alpha; };
    shared.reach.value = t < 10 || t > 17.6 ? -1 : t < 12.8 ? 0.4 : over(t, 12.8, 13.8) * 170 + 0.4;
    shared.crisp.value = during(t, 9.2, 16.6, 0.6);
    shared.grid.value = during(t, 9.3, 12.5, 0.4);
    body.material.uniforms.cut.value = mix(TOP, LEVEL, over(t, 1.8, 3.8));
    set(body, t < 17 ? 1 - over(t, 15.3, 15.9) : over(t, 20.4, 21.2) * (1 - over(t, 27.8, 28.5)));
    set(shell, Math.max(during(t, 15.3, 17.5, 0.6), over(t, 28, 28.8)));
    set(matches, during(t, 15.4, 17.5, 0.4));
    const z = mix(HIGH + 2, LOW - 1, clamp((t - 28.7) / 2.6));
    sheet.material.uniforms.level.value = z + 0.5 - SZ / 2;
    set(sheet, during(t, 28.2, 32.4, 0.4));
    let shown = levels.findIndex((l) => l < z);
    if (shown < 0) shown = levels.length;
    outline.geometry.instanceCount = shown;
    outline.material.opacity = 1 - over(t, 32.4, 33.4);
    outline.visible = t > 28.6 && t < 33.4 && shown > 0;
    traced.geometry.instanceCount = Math.ceil(clamp((t - 26.1) / 1.1) * middle.length / 6);
    traced.material.opacity = 1 - over(t, 27.8, 28.3);
    traced.visible = t > 26.1 && t < 28.3;
    set(tumor, over(t, 32.1, 33.2));
  }

  // ---- Words, patches and thin lines ----
  const labels = new Map();
  function label(text, x, y, alpha, side = 0, kind = "") {
    let l = labels.get(text);
    if (!l) {
      const p = document.createElement("p");
      p.className = `scene-label ${kind}`;
      p.textContent = text;
      layer.append(p);
      l = { p, w: 0, h: 0 };
      labels.set(text, l);
    }
    l.used = true;
    if (alpha <= 0.01) { l.p.style.visibility = "hidden"; return null; }
    l.w ||= l.p.offsetWidth;
    l.h ||= l.p.offsetHeight;
    const left = clamp(x - l.w * (side === 0 ? 0.5 : side < 0 ? 1 : 0), 2, Math.max(2, W - l.w - 2));
    l.p.style.transform = `translate(${left.toFixed(1)}px, ${(y - l.h / 2).toFixed(1)}px)`;
    l.p.style.opacity = alpha.toFixed(3);
    l.p.style.visibility = "visible";
    return [left, l.w, l.h];
  }
  let marks = "";
  const line = (a, b, alpha, grown = 1) => {
    if (alpha > 0.01) marks += `<path d="M${a.map((v) => v.toFixed(1))}L${mix(a[0], b[0], grown).toFixed(1)},${mix(a[1], b[1], grown).toFixed(1)}" opacity="${alpha.toFixed(3)}"/>`;
  };
  function write(t) {
    marks = "";
    labels.forEach((l) => { l.used = false; });
    const say = (words, at, to, alpha, side, kind) => { // a name, and a line to the thing it names
      const put = label(words, at[0], at[1], alpha, side, kind);
      if (put) line([side > 0 ? put[0] - 4 : side < 0 ? put[0] + put[1] + 4 : at[0], side ? at[1] : at[1] + (to[1] > at[1] ? 1 : -1) * (put[2] / 2 + 2)], to, alpha);
    };
    const { slim, low } = spot, bold = "is-strong";
    const one = seen(SEED), two = seen(TWIN), size = blend(t).size, voxel = size / 2, top = low ? 12 : 16;
    const edge = (points, least) => points.map(seen).reduce((a, b) => (least(b) < least(a) ? b : a));

    // 1. What is on the screen.
    label("One real MRI scan", W / 2, top, during(t, 0.3, 3.2), 0, bold);
    label("Cut open at one level", W / 2, top, during(t, 3.4, 5.9), 0, bold);
    if (t < 7) say("The tumor core", spot.first, edge(brim, (p) => (slim ? p[1] : p[0])), during(t, 4, 5.95, 0.3), slim ? 0 : -1);

    // 2. Where the view closes in, one voxel, and every voxel as bright.
    const framed = during(t, 7.3, 9.9, 0.3), wide = W * size / views.voxel.size, tall = H * size / views.voxel.size;
    if (framed > 0.01) marks += `<rect x="${(one[0] - wide / 2).toFixed(1)}" y="${(one[1] - tall / 2).toFixed(1)}" width="${wide.toFixed(1)}" height="${tall.toFixed(1)}" opacity="${framed.toFixed(3)}" class="edge"/>`;
    if (t < 10) say("Look closely here", [spot.near[0], spot.near[1]], [one[0] - wide / 2, one[1] - tall / 2], during(t, 7.3, 8.7, 0.3), slim ? 0 : -1);
    if (t > 9 && t < 13) say("One voxel inside the tumor core", [one[0] + spot.reach, one[1] - spot.lift], [one[0] + voxel, one[1] - voxel], during(t, 10.1, 12.1, 0.25), slim ? 0 : 1, "is-plain");
    const both = during(t, 13.6, 15.4, 0.25);
    if (both > 0.01) {
      say("Equally bright,\noutside the tumor", [two[0] - 34, Math.max(two[1] + 8, 28)], [two[0] - size, two[1]], both, -1, "is-plain");
      const left = edge(brim, (p) => p[0]);
      if (low) say("Equally bright,\ninside the tumor core", [left[0] - 34, left[1]], left, both, -1, "is-plain");
      else label("Equally bright,\ninside the tumor core", ...seen(CORE), both, 0, "is-plain");
    }
    const counted = during(t, 15.8, 17.1, 0.25);
    label("The same brightness, everywhere it occurs", W / 2, top, slim ? 0 : counted, 0, bold);
    label("2,152 voxels inside the tumor core", low && !slim ? W * 0.18 : W / 2, slim ? top : H - (low ? 32 : 40), counted, 0, "key-in");
    label("4,100 voxels outside it", low && !slim ? W * 0.18 : W / 2, slim ? top + 24 : H - (low ? 12 : 15), counted, 0, "key-out");

    // 3. Two patches first, then the places they come from.
    const shownPatches = during(t, 17.4, 25.4, 0.45), sited = Math.min(over(t, 21, 21.7), 1 - over(t, 25, 25.3));
    label("Which patch is tumor?", spot.ask[0], spot.ask[1], during(t, 18, 20.6, 0.35), 0, bold);
    patches.forEach((canvas, i) => {
      const p = spot.patches[i], from = seen(i ? TWIN : SEED), half = (data.half + 0.5) * views.aside.size, tone = i ? "edge pale" : "edge";
      canvas.style.visibility = shownPatches > 0.01 ? "visible" : "hidden";
      canvas.style.opacity = shownPatches.toFixed(3);
      canvas.style.width = canvas.style.height = `${p.size}px`;
      canvas.style.transform = `translate(${p.x}px, ${p.y}px)`;
      const x = p.x + p.size / 2, y = p.y + p.size + (low ? 13 : 18);
      label(i ? "B" : "A", x, y, during(t, 17.6, 20.9, 0.3), 0, bold);
      label(i ? "Outside the\ntumor core" : "Inside the\ntumor core", x, y, sited, 0, bold);
      if (sited > 0.01) {
        marks += `<rect x="${p.x}" y="${p.y}" width="${p.size}" height="${p.size}" opacity="${sited.toFixed(3)}" class="${tone}"/>`;
        marks += `<rect x="${(from[0] - half).toFixed(1)}" y="${(from[1] - half).toFixed(1)}" width="${half * 2}" height="${half * 2}" opacity="${sited.toFixed(3)}" class="${tone}"/>`;
      }
      const [a, b] = p.joins(from, half);
      line(a, b, sited, over(t, 21.2, 22.2));
    });

    // 4. One outline, then one on every slice.
    label("The core's edge on one slice", W / 2, top, slim ? during(t, 26.1, 28, 0.3) : 0, 0, bold);
    if (t > 25 && t < 29) say("The core's edge\non one slice", spot.side, edge(brim, (p) => p[0]), slim ? 0 : during(t, 26.1, 28, 0.3), -1);
    const stacked = during(t, 28.9, 32.2, 0.35);
    label("One outline on every slice", W / 2, top, stacked, 0, bold);
    if (stacked > 0.01) say("Reference mask", spot.mask, edge(rim, (p) => p[0]), stacked, slim ? 0 : -1);

    // 5. The finished picture.
    const done = explore ? 0 : over(t, 34.6, 35.2);
    if (done > 0.01) {
      const face = corner(surface.getAttribute("position").array).filter((_, i) => i % 40 === 0);
      say("The tumor core", spot.whole, edge(face, (p) => (slim ? p[1] : p[0])), done, slim ? 0 : -1);
      label(slim ? "Brain, shown see through" : "Brain, shown\nsee through", ...spot.foot, done);
    }
    labels.forEach((l) => { if (!l.used) l.p.style.visibility = "hidden"; });
    lines.innerHTML = marks;
  }
  function show() {
    aim(time);
    draw(time);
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
    setPlaying(false);
  }
  function leave() {
    if (!explore) return;
    close();
    wake();
  }
  const roll = new Quaternion();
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
    const before = goal.zoom, own = views.final.size / spot.base;
    goal.zoom = clamp(before * by, 0.5, 12);
    const k = (1 / before - 1 / goal.zoom) / own;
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
    zoomBy(Math.exp(-clamp(e.deltaY, -60, 60) * (e.ctrlKey ? 0.012 : 0.004)), ...point(e));
  }, { passive: false });
  stage.addEventListener("keydown", (e) => {
    if (!explore || e.target !== stage) return;
    const act = { ArrowLeft: () => turnBy(-30, 0), ArrowRight: () => turnBy(30, 0), ArrowUp: () => turnBy(0, -30), ArrowDown: () => turnBy(0, 30), "+": () => zoomBy(1.25), "=": () => zoomBy(1.25), "-": () => zoomBy(0.8), Escape: leave }[e.key];
    if (!act) return;
    e.preventDefault();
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
    [outline, traced].forEach((l) => { l.material.resolution = new Vector2(W, H); });
    outline.material.linewidth = W < 560 ? 1 : 1.5;
    const slim = W < 560, low = H < 320, tall = W / H < 1.25;
    const whole = Math.min(W - 16, (H - 8) * 1.02) / 166; // the brain from any side
    const flat = Math.min((W - 16) / 150, (H - 12) / 162); // a slice from above
    const center = new Vector3(0, LEVEL, 0);
    const pose = (turn, tilt, size, focus = MIDDLE, x = 0, y = 0) => ({ turn, tilt, size, focus, x, y });
    const side = tall ? Math.min(W * 0.38, H * 0.36) : Math.min(W * 0.21, H * 0.46), gap = tall ? W * 0.12 : W * 0.035;
    const aside = tall ? Math.min((W - 16) / 150, (H - side - 82) / 158) : Math.min(W * 0.46 / 150, flat);
    views = {
      side: pose(-52, 12, whole), cutaway: pose(-112, 38, whole), voxel: pose(-180, 90, Math.min(W, H) / 17, SEED), slice: pose(-180, 90, flat, center),
      near: pose(-180, 90, Math.min(H / 88, W / 58), SEED.clone().lerp(TWIN, 0.25).add(new Vector3(8, 0, 0))),
      matches: pose(-138, 24, slim ? whole : whole * 0.77), aside: pose(-180, 90, aside, center, tall ? 0 : -0.25, tall ? 0.5 - (aside * 79 + 4) / H : 0),
      stack: pose(-128, 26, whole), final: pose(-112, 14, whole),
    };
    const y = tall ? H - side - 60 : (H - side) / 2 - (low ? 8 : 10), x0 = tall ? (W - side * 2 - gap) / 2 : W * 0.755 - side - gap / 2;
    spot = {
      slim, low, base: whole, reach: slim ? 0 : W * 0.1, lift: slim ? H * 0.3 : H * 0.24,
      side: [W / 2 - flat * 74 - 10, H * 0.5],
      near: slim ? [W * 0.24, 14] : [W / 2 - flat * 74 - 10, H * 0.3],
      first: slim ? [W * 0.24, low ? 40 : 52] : [W * 0.2, H * 0.3], mask: slim ? [W * 0.2, 52] : [W * 0.2, H * 0.24],
      whole: slim ? [W * 0.3, 30] : [W * 0.2, H * 0.14], foot: slim ? [W / 2, H - (low ? 12 : 20)] : [W * 0.14, H * 0.84],
      ask: tall ? [W / 2, y / 2] : [W * 0.25, H / 2],
      patches: [0, 1].map((i) => ({
        size: Math.round(side), x: Math.round(x0 + i * (side + gap)), y: Math.round(y),
        joins: tall
          ? (from, half) => [[from[0], from[1] + half], [x0 + i * (side + gap) + side / 2, y]]
          : (from, half) => (i ? [[from[0], from[1] - half], [x0 + side + gap + side / 2, y]] : [[from[0] + half, from[1]], [x0, y + side / 2]]),
      })),
    };
    lines.setAttribute("viewBox", `0 0 ${W} ${H}`);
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
