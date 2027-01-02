// What the grid computing film is made of. A sensor, a leader's kit, the base
// station, the packets and the field. Nothing here moves by itself.
import {
  BoxGeometry, BufferAttribute, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, SRGBColorSpace, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export const COLORS = { shell: "#efe8e0", dark: "#3b2d28", metal: "#b9b0a8", charge: "#f3a67e", lead: "#e2541a", leader: "#8c1024", packet: "#d9401f" };
const V = (x, y, z) => new Vector3(x, y, z);
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));

// Parts painted in their own color and joined, so 100 devices stay one draw.
function painter() {
  const parts = [];
  const add = (geometry, color, x = 0, y = 0, z = 0, turn) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone(), c = new Color(color), n = g.attributes.position.count;
    if (turn) g.applyQuaternion(turn);
    g.translate(x, y, z);
    g.setAttribute("color", new BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
    g.deleteAttribute("uv");
    parts.push(g);
  };
  const bar = (a, b, r, color, sides = 10) => {
    const d = b.clone().sub(a), m = a.clone().add(b).multiplyScalar(0.5);
    add(new CylinderGeometry(r, r, d.length(), sides), color, m.x, m.y, m.z, new Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  };
  return { add, bar, done: () => mergeGeometries(parts) };
}
const rod = (r, h, n = 28) => new CylinderGeometry(r, r, h, n);
const block = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, r);
const paint = (roughness = 0.48, metalness = 0.06) => new MeshStandardMaterial({ vertexColors: true, roughness, metalness });

// The battery stands on the device, from LOW to LOW + TALL.
export const LOW = 0.29, TALL = 0.78;
export function sensorGeometry() {
  const { add, bar, done } = painter(), { shell, dark, metal } = COLORS;
  add(new CylinderGeometry(0.15, 0.175, 0.05, 32), dark, 0, 0.025);
  add(block(0.27, 0.19, 0.27, 0.05), shell, 0, 0.145);
  add(block(0.278, 0.022, 0.278, 0.01), dark, 0, 0.1);
  add(block(0.13, 0.07, 0.012, 0.005), dark, 0, 0.165, 0.136);
  range(3, (i) => add(new BoxGeometry(0.008, 0.045, 0.006), metal, -0.03 + i * 0.03, 0.165, 0.143));
  range(2, (i) => range(2, (j) => add(rod(0.014, 0.012, 12), metal, -0.095 + i * 0.19, 0.243, -0.095 + j * 0.19)));
  add(rod(0.108, 0.035), metal, 0, 0.258);
  add(rod(0.108, 0.03), dark, 0, LOW + TALL + 0.012);
  add(new SphereGeometry(0.1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.42, 1), shell, 0, LOW + TALL + 0.027);
  add(rod(0.018, 0.05, 14), dark, 0, LOW + TALL + 0.09);
  // Two rails hold the tube.
  [-1, 1].forEach((s) => bar(V(s * 0.102, LOW - 0.02, 0), V(s * 0.102, LOW + TALL, 0), 0.0085, metal));
  return done();
}
export const tubeGeometry = () => rod(0.092, 1, 32).translate(0, 0.5, 0);

// A tall antenna and a ring around the foot, so a leader differs in shape.
export function leaderKit() {
  const { add, bar, done } = painter(), { leader, metal, dark } = COLORS, g = new Group(), top = LOW + TALL;
  add(new TorusGeometry(0.36, 0.03, 14, 56).rotateX(Math.PI / 2), leader, 0, 0.035);
  range(4, (i) => { const a = i * Math.PI / 2 + Math.PI / 4; bar(V(Math.cos(a) * 0.2, 0.03, Math.sin(a) * 0.2), V(Math.cos(a) * 0.35, 0.03, Math.sin(a) * 0.35), 0.016, leader); });
  add(block(0.29, 0.07, 0.29, 0.03), leader, 0, 0.215);
  add(rod(0.06, 0.07), leader, 0, top + 0.08);
  bar(V(0, top + 0.1, 0), V(0, top + 0.44, 0), 0.02, metal);
  bar(V(0, top + 0.4, 0), V(0, top + 0.72, 0), 0.012, metal);
  range(3, (i) => add(new TorusGeometry(0.055 - i * 0.008, 0.009, 8, 28).rotateX(Math.PI / 2), dark, 0, top + 0.2 + i * 0.075));
  add(new SphereGeometry(0.05, 24, 16), leader, 0, top + 0.74);
  const m = new Mesh(done(), paint(0.4));
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return g;
}

// A radio mast on a concrete pad. Its dish looks along -x, toward the field.
export function baseStation() {
  const { add, bar, done } = painter(), { shell, dark, metal, leader } = COLORS, tall = 3.5;
  add(block(2.1, 0.12, 2.1, 0.04), "#d8d0c8", 0, 0.06);
  add(block(1.9, 0.03, 1.9, 0.01), "#e6dfd8", 0, 0.13);
  const wide = (y) => 0.46 * (1 - y / tall) + 0.11, corner = (i, y) => V([-1, 1, 1, -1][i % 4] * wide(y), 0.14 + y, [-1, -1, 1, 1][i % 4] * wide(y));
  const levels = [0, 0.72, 1.36, 1.92, 2.4, 2.8, 3.14, tall];
  range(4, (i) => {
    add(block(0.22, 0.07, 0.22, 0.02), dark, corner(i, 0).x, 0.17, corner(i, 0).z);
    levels.slice(1).forEach((y, k) => {
      const color = k % 2 ? shell : leader, low = levels[k];
      bar(corner(i, low), corner(i, y), 0.036, color);
      bar(corner(i, low), corner(i + 1, y), 0.017, color);
      bar(corner(i + 1, low), corner(i, y), 0.017, color);
      bar(corner(i, y), corner(i + 1, y), 0.022, color);
    });
  });
  add(block(0.34, 0.05, 0.34, 0.015), dark, 0, tall + 0.16);
  // Three sector antennas and the beacon on top.
  range(3, (i) => { const a = i * 2.094 + 0.5; add(block(0.09, 0.56, 0.06, 0.02), shell, Math.cos(a) * 0.2, tall + 0.42, Math.sin(a) * 0.2, new Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2 - a)); });
  bar(V(0, tall + 0.1, 0), V(0, tall + 0.95, 0), 0.025, metal);
  add(new SphereGeometry(0.07, 24, 16), leader, 0, tall + 0.98);
  // The cabinet, its vents, its lamp and the cable to the mast.
  add(block(0.5, 0.72, 0.42, 0.04), shell, 0.66, 0.5, 0.62);
  add(block(0.54, 0.05, 0.46, 0.02), dark, 0.66, 0.88, 0.62);
  range(5, (i) => add(block(0.26, 0.022, 0.012, 0.005), dark, 0.62, 0.62 + i * 0.045, 0.835));
  add(block(0.05, 0.12, 0.02, 0.008), metal, 0.83, 0.44, 0.835);
  bar(V(0.45, 0.2, 0.55), V(0.2, 0.2, 0.3), 0.028, dark);
  bar(V(0.2, 0.2, 0.3), V(0.1, 2.3, 0.14), 0.022, dark);
  // The dish, with its rim, its horn and three struts.
  const tip = new Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2 + 0.16), at = V(-0.36, 2.15, 0);
  const bowl = new LatheGeometry(range(15, (i) => new Vector2((i / 14) * 0.68, (i / 14) ** 2 * 0.22)), 56);
  const place = (g, color) => add(g.applyQuaternion(tip), color, at.x, at.y, at.z);
  place(bowl, "#f7f2ec");
  place(new TorusGeometry(0.68, 0.022, 12, 64).rotateX(Math.PI / 2).translate(0, 0.22, 0), leader);
  place(rod(0.055, 0.12).translate(0, 0.52, 0), dark);
  range(3, (i) => { const a = i * 2.094, s = V(Math.cos(a) * 0.6, 0.18, Math.sin(a) * 0.6).applyQuaternion(tip).add(at); bar(s, V(0, 0.5, 0).applyQuaternion(tip).add(at), 0.011, metal); });
  bar(V(-0.3, 2.15, 0), V(0, 2.15, 0), 0.07, dark);
  const m = new Mesh(done(), paint(0.46));
  m.material.side = DoubleSide;
  m.castShadow = m.receiveShadow = true;
  return m;
}

// The mark over a sensor whose battery is empty, so its color is not the only sign.
export function crossGeometry() {
  const { add, done } = painter();
  [-1, 1].forEach((s) => add(block(0.42, 0.085, 0.085, 0.02), "#600012", 0, 0, 0, new Quaternion().setFromAxisAngle(V(0, 0, 1), s * Math.PI / 4)));
  return done();
}

// One reading, and the larger packet that holds a whole group's readings.
export const packetGeometry = () => block(0.19, 0.13, 0.19, 0.035);
export function bundle() {
  const { add, done } = painter();
  range(3, (i) => add(block(0.36, 0.085, 0.36, 0.03), i === 1 ? "#ea6a2c" : COLORS.leader, 0, -0.1 + i * 0.1));
  add(block(0.38, 0.3, 0.07, 0.02), COLORS.shell);
  add(block(0.07, 0.3, 0.38, 0.02), COLORS.shell);
  return new Mesh(done(), paint(0.36));
}

// Dry ground that fades out at its edge, with tufts of grass and small stones.
export function field(random, size, clear) {
  const g = new Group(), n = 1024, c = document.createElement("canvas"), pen = c.getContext("2d");
  c.width = c.height = n;
  const room = n * 0.085;
  pen.filter = "blur(16px)";
  pen.fillStyle = "#f2e7d9";
  pen.beginPath();
  range(120, (i) => {
    const side = Math.floor(i / 30), k = (i % 30) / 30, j = room * (0.72 + random() * 0.5), a = j + k * (n - 2 * j);
    const [x, y] = [[a, j], [n - j, a], [n - a, n - j], [j, n - a]][side];
    pen.lineTo(x, y);
  });
  pen.fill();
  pen.filter = "none";
  pen.globalCompositeOperation = "source-atop";
  range(2600, () => { pen.fillStyle = random() < 0.5 ? "rgba(150,110,75,.10)" : "rgba(255,252,246,.5)"; pen.beginPath(); pen.ellipse(random() * n, random() * n, 1 + random() * 7, 1 + random() * 2.5, 0, 0, 7); pen.fill(); });
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  const soil = new Mesh(new PlaneGeometry(size * 1.2, size * 1.2), new MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = -0.012;
  soil.renderOrder = -2;
  g.add(soil);
  const blades = mergeGeometries(range(5, (i) => new ConeGeometry(0.012, 0.11 + i * 0.014, 4).translate(0, 0.055, 0).rotateZ((i - 2) * 0.24).rotateY(i * 1.3)));
  const spots = [];
  while (spots.length < 420) { const p = [(random() - 0.5) * size * 1.03, (random() - 0.5) * size * 1.03]; if (clear(p)) spots.push(p); }
  const o = new Object3D(), scatter = (geometry, material, list, scale) => {
    const m = new InstancedMesh(geometry, material, list.length);
    list.forEach(([x, z], i) => { o.position.set(x, 0, z); o.rotation.y = random() * 6; o.scale.setScalar(scale * (0.6 + random() * 0.7)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.receiveShadow = true;
    g.add(m);
  };
  scatter(blades, new MeshStandardMaterial({ color: "#c3b48c", roughness: 0.9 }), spots.slice(0, 340), 1);
  scatter(new SphereGeometry(0.05, 9, 6).scale(1.3, 0.55, 1), new MeshStandardMaterial({ color: "#d2c6b8", roughness: 0.9, flatShading: true }), spots.slice(340), 1);
  return g;
}
