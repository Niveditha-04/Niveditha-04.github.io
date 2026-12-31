// The piece of ground the sensor stands in. Uneven earth with stones and roots
// in it, and grass on top. The same numbers come out every time.
import {
  BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh,
  MeshLambertMaterial, MeshStandardMaterial, Quaternion, RepeatWrapping, SRGBColorSpace, TubeGeometry, Vector3,
} from "three";

const V = (x, y, z) => new Vector3(x, y, z);
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const TAU = Math.PI * 2, DEPTH = 0.9;

function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Smooth uneven values between about -1 and 1.
const rough = (x, y, z) => (Math.sin(x * 1.7 + y * 2.3 + 1.1) * Math.cos(z * 1.9 - y * 1.3) + 0.5 * Math.sin(x * 4.1 - z * 3.7 + 0.6) * Math.cos(y * 5.3 + x) + 0.25 * Math.sin(x * 9.7 + y * 8.9) * Math.cos(z * 10.3 - x * 3.1)) / 1.75;

export const PROBE = V(1.02, 0, 1.03);

// How far the ground reaches in one direction, and how high it lies.
function reach(a) {
  const x = Math.cos(a), z = Math.sin(a), n = 2.7;
  const r = (Math.abs(x / 1.72) ** n + Math.abs(z / 1.13) ** n) ** (-1 / n);
  const calm = 1 - smooth(0.5, 0.1, Math.hypot(x * r - PROBE.x, z * r - PROBE.z));
  return r * (1 + 0.075 * rough(x * 2.4, 0, z * 2.4) * calm);
}
const high = (x, z) => 0.055 * rough(x * 1.3, 0.4, z * 1.5) * smooth(0.1, 0.55, Math.hypot(x - PROBE.x, z - PROBE.z)) * smooth(0.12, 0.5, Math.hypot(x + 0.15, z));

// A point on the side. d is 0 under the grass and 1 at the floor.
function side(a, d) {
  const r = reach(a), front = Math.max(0, Math.sin(a)) ** 0.6;
  const near = smooth(0.55, 0.12, Math.hypot(Math.cos(a) * r - PROBE.x, Math.sin(a) * r - PROBE.z));
  const taper = 1 + 0.02 * Math.sin(d * 5) - mix(0.17, 0.07, front) * d ** 1.6 - 0.1 * smooth(0.86, 1, d);
  const k = r * taper, x = Math.cos(a) * k, z = Math.sin(a) * k;
  const bump = (0.06 * rough(x * 3, d * 3.4, z * 3) + 0.022 * rough(x * 11, d * 11, z * 11)) * (1 - 0.8 * near) * smooth(0, 0.08, d);
  return V(x + Math.cos(a) * bump, high(Math.cos(a) * r, Math.sin(a) * r) * (1 - d) - d * DEPTH, z + Math.sin(a) * bump);
}

// The grain of the soil, once as colour and once as height.
function grain(random) {
  const W = 1536, H = 384;
  const make = () => { const el = document.createElement("canvas"); el.width = W; el.height = H; return [el, el.getContext("2d")]; };
  const [color, c] = make(), [bump, b] = make();
  const layers = c.createLinearGradient(0, 0, 0, H);
  [[0, "#4b3a2b"], [0.17, "#5a4634"], [0.34, "#7b624a"], [0.62, "#937859"], [0.84, "#a48a6a"], [1, "#937a5e"]].forEach(([at, tone]) => layers.addColorStop(at, tone));
  c.fillStyle = layers;
  c.fillRect(0, 0, W, H);
  b.fillStyle = "#808080";
  b.fillRect(0, 0, W, H);
  // Large soft patches, then crumbs that get finer.
  [[260, 16, 46, 0.07], [2600, 3, 9, 0.16], [9000, 1, 3.4, 0.26], [9000, 0.6, 1.5, 0.4]].forEach(([count, small, large, strength]) => {
    for (let i = 0; i < count; i++) {
      const x = random() * W, y = random() * H, r = mix(small, large, random() ** 2), light = random() < 0.5, turn = random() * 3;
      [[c, light ? "228,204,170" : "48,34,22", strength], [b, light ? "255,255,255" : "0,0,0", strength * 1.1]].forEach(([pen, tone, alpha]) => {
        pen.fillStyle = `rgba(${tone},${alpha})`;
        [-W, 0, W].forEach((shift) => {
          if (x + shift < -r || x + shift > W + r) return;
          pen.beginPath();
          pen.ellipse(x + shift, y, r, r * 0.68, turn, 0, TAU);
          pen.fill();
        });
      });
    }
  });
  const colors = new CanvasTexture(color), heights = new CanvasTexture(bump);
  [colors, heights].forEach((t) => { t.wrapS = RepeatWrapping; t.anisotropy = 8; });
  colors.colorSpace = SRGBColorSpace;
  return { map: colors, bumpMap: heights };
}

// A sheet of points, rows by columns, as one surface.
function sheet(rows, columns, at) {
  const place = [], uv = [], index = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) {
    const p = at(i / rows, j / columns);
    place.push(p.x, p.y, p.z);
    uv.push(j / columns, 1 - i / rows);
    if (i < rows && j < columns) { const k = i * (columns + 1) + j; index.push(k, k + 1, k + columns + 1, k + 1, k + columns + 2, k + columns + 1); }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(place), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// One blade, bent forward. Both faces share a normal that points up, so a
// lawn of them takes the light evenly.
function blade() {
  const rows = 4, place = [], normal = [], tone = [], index = [];
  for (let i = 0; i <= rows; i++) {
    const k = i / rows, half = 0.5 * (1 - k ** 1.7), shade = mix(0.42, 1.12, k ** 0.8);
    [-half, half].forEach((x) => { place.push(x, k, 0.42 * k * k); normal.push(x * 0.5, 0.92, 0.35); tone.push(shade, shade, shade); });
    if (i < rows) { const q = i * 2; index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2, q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  const g = new BufferGeometry();
  [["position", place], ["normal", normal], ["color", tone]].forEach(([name, list]) => g.setAttribute(name, new BufferAttribute(new Float32Array(list), 3)));
  g.setIndex(index);
  return g;
}

export function ground(scene) {
  const random = dice(41), between = (a, b) => mix(a, b, random());
  const add = (geometry, material, cast = true) => {
    const m = new Mesh(geometry, material);
    m.castShadow = cast;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // The earth, and the darker floor of the lawn.
  add(sheet(40, 320, (d, u) => side(u * TAU, d)), new MeshStandardMaterial({ ...grain(random), bumpScale: 2.2, roughness: 1 }));
  add(sheet(24, 160, (k, u) => { const a = -u * TAU, r = reach(a) * (1 - k), x = Math.cos(a) * r, z = Math.sin(a) * r; return V(x, high(x, z), z); }), new MeshStandardMaterial({ color: "#66774f", roughness: 1 }));

  // Grass. Most of it stands on the top, and some hangs over the edge.
  const TOP = 9500, EDGE = 3600;
  const lawn = new InstancedMesh(blade(), new MeshLambertMaterial({ vertexColors: true }), TOP + EDGE);
  const greens = ["#8fae78", "#9dbb82", "#7fa377", "#afc48c", "#78a07c", "#c0c896"].map((tone) => new Color(tone));
  const put = new Matrix4(), turn = new Quaternion(), lean = new Quaternion(), up = V(0, 1, 0), tint = new Color();
  const plant = (i, x, y, z, yaw, tilt, tall, wide) => {
    turn.setFromAxisAngle(up, yaw).multiply(lean.setFromAxisAngle(V(1, 0, 0), tilt));
    lawn.setMatrixAt(i, put.compose(V(x, y, z), turn, V(wide, tall, tall)));
    const patch = 0.5 + 0.5 * rough(x * 2.2, 3, z * 2.6);
    tint.copy(greens[Math.floor(random() * greens.length)]).lerp(greens[patch > 0.5 ? 3 : 4], 0.45).multiplyScalar(between(0.86, 1.1));
    lawn.setColorAt(i, tint);
  };
  for (let i = 0; i < TOP;) {
    const a = random() * TAU, r = reach(a) * Math.sqrt(random()) * 0.995, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const post = Math.hypot(x + 0.15, z), probe = Math.hypot(x - PROBE.x, z - PROBE.z);
    if (post < 0.2 || probe < 0.12) continue;
    const tuft = 0.5 + 0.5 * rough(x * 5, 7, z * 5);
    const short = Math.min(smooth(0.1, 0.5, probe) * 0.35 + 0.65, smooth(0.15, 0.4, post) * 0.5 + 0.5);
    plant(i++, x, high(x, z) - 0.008, z, random() * TAU, between(-0.15, 0.35), between(0.075, 0.13 + 0.1 * tuft) * short, between(0.012, 0.022));
  }
  for (let i = TOP; i < TOP + EDGE;) {
    const t = random() * TAU, a = Math.atan2(1.13 * Math.sin(t), 1.72 * Math.cos(t)), r = reach(a) * between(0.955, 1.005), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - PROBE.x, z - PROBE.z) < 0.1) continue;
    plant(i++, x, high(x, z) - between(0, 0.03), z, Math.PI / 2 - a + between(-0.7, 0.7), between(0.5, 1.75), between(0.07, 0.17), between(0.012, 0.021));
  }
  lawn.receiveShadow = true;
  scene.add(lawn);

  // Stones, some held in the earth and some fallen beside it.
  const earthy = (color) => new MeshStandardMaterial({ color, roughness: 0.88 });
  const stones = ["#9a9084", "#b5aa9a", "#857a6e", "#c3b8a6", "#8d8b86"].map(earthy), crumb = earthy("#8a7055");
  const stone = (at, size, material) => {
    const g = new IcosahedronGeometry(1, 4), p = g.attributes.position, shift = random() * 40;
    for (let i = 0; i < p.count; i++) {
      const v = V(p.getX(i), p.getY(i), p.getZ(i));
      v.multiplyScalar(1 + 0.2 * rough(v.x * 1.5 + shift, v.y * 1.5, v.z * 1.5));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    const m = add(g, material);
    m.scale.set(size * between(1, 1.45), size * between(0.65, 0.85), size);
    m.rotation.set(between(-0.3, 0.3), random() * 3, between(-0.35, 0.35));
    m.position.copy(at);
  };
  for (let i = 0; i < 64;) {
    const a = between(-0.75, 2.75), d = between(0.24, 0.93), at = side(a, d);
    if (Math.hypot(at.x - PROBE.x, at.z - PROBE.z) < 0.24) continue;
    stone(at, i < 9 ? between(0.05, 0.085) : between(0.012, 0.038), stones[i++ % stones.length]);
  }
  for (let i = 0; i < 46; i++) {
    const a = between(-0.9, 3.1), r = reach(a) * between(0.87, 1.0) + random() ** 3 * 0.24, size = between(0.008, 0.032);
    stone(V(Math.cos(a) * r, size * 0.4 - DEPTH - 0.02, Math.sin(a) * r), size, i % 3 ? crumb : stones[i % stones.length]);
  }

  // Fine roots under the grass.
  const root = new MeshStandardMaterial({ color: "#c9b795", roughness: 0.9 });
  for (let i = 0; i < 58;) {
    const a = between(-0.6, 2.7), long = between(0.1, 0.42), drift = between(-0.09, 0.09), wave = between(2, 5), top = side(a, 0.03);
    if (Math.hypot(top.x - PROBE.x, top.z - PROBE.z) < 0.16) continue;
    i++;
    const line = new CatmullRomCurve3(Array.from({ length: 7 }, (_, n) => {
      const k = n / 6, p = side(a + drift * k + 0.012 * Math.sin(k * wave * 2), 0.03 + long * k);
      return p.multiply(V(1.006, 1, 1.006));
    }));
    add(new TubeGeometry(line, 20, between(0.0025, 0.0055), 5), root, false);
  }
}
