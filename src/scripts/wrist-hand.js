// A left hand for the smart wearables film, in centimeters. It starts at the
// wrist, x runs to the fingertips, y is the back of the hand and z the thumb
// side. The skin is one smooth surface around a skeleton, so fingers can bend.
import { Bone, BufferAttribute, BufferGeometry, Euler, Mesh, MeshStandardMaterial, Quaternion, Skeleton, SkinnedMesh, SphereGeometry, Vector3 } from "three";
import { edgeTable, triTable } from "three/examples/jsm/objects/MarchingCubes.js";

const TURN = Math.PI / 180;
// Where each finger starts, its lengths, its thickness and how far it fans out.
const FINGERS = [
  { at: [8.9, 0.15, 2.9], long: [4.3, 2.6, 2.1], thick: [0.92, 0.8, 0.72, 0.6], fan: -7 },
  { at: [9.3, 0.3, 0.9], long: [4.8, 3, 2.2], thick: [0.94, 0.82, 0.74, 0.62], fan: -1 },
  { at: [8.9, 0.2, -1.15], long: [4.4, 2.8, 2.2], thick: [0.9, 0.78, 0.7, 0.58], fan: 6 },
  { at: [8.1, -0.05, -3], long: [3.4, 2.1, 1.9], thick: [0.8, 0.68, 0.6, 0.5], fan: 15 },
];
const THUMB = { at: [2.4, -0.5, 2.6], long: [4, 3.3, 2.6], thick: [1.35, 1.05, 0.92, 0.72], aim: new Quaternion().setFromEuler(new Euler(0, -44 * TURN, -8 * TURN, "YZX")) };

// Bends of each finger's three joints, in degrees, for the shapes the hand takes.
const SHAPES = {
  rest: { bend: [[14, 20, 12], [16, 22, 12], [18, 24, 14], [20, 26, 14]], fan: 0.6, thumb: [6, 0, 10, 8] },
  point: { bend: [[2, 6, 4], [62, 88, 46], [66, 90, 46], [68, 88, 44]], fan: 0.25, thumb: [34, -24, 34, 28] },
  open: { bend: [[36, 32, 12], [33, 38, 18], [54, 54, 30], [58, 58, 32]], fan: 0.35, thumb: [32, -22, 8, 10] },
  grip: { bend: [[53, 44, 20], [49, 56, 28], [66, 62, 34], [70, 64, 34]], fan: 0.15, thumb: [38, -34, 20, 22] },
};

// Fine skin. The creases sit where the fingers bend, and everything else is a
// quiet grain that only shows from close by.
function weather(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec2 finger; varying vec2 vFinger; varying vec3 vSkin;\n${shader.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvFinger = finger; vSkin = position;");
    shader.fragmentShader = `varying vec2 vFinger; varying vec3 vSkin;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float grain(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      float line(float at, float wide) { float d = (vFinger.x - at) / wide; return exp(-d * d); }
      float creases() { float n = 0.0, wave = 0.05 * (grain(vSkin * 3.0) - 0.5); for (int j = 1; j < 3; j++) { float k = float(j) + wave; n += line(k, 0.03) + 0.5 * line(k - 0.075, 0.024) + 0.5 * line(k + 0.075, 0.024); } return n * smoothstep(0.55, 1.0, vFinger.y); }
      ${shader.fragmentShader}`
      .replace("#include <color_fragment>", `#include <color_fragment>
        float fold = creases(), warm = smoothstep(2.1, 3.0, vFinger.x) + 0.6 * (line(1.0, 0.16) + line(2.0, 0.14)) ;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.04, 0.9, 0.86), clamp(warm, 0.0, 1.0) * vFinger.y * 0.55) * (1.0 - 0.1 * min(fold, 1.0)) * (0.965 + 0.07 * grain(vSkin * 2.2));`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        float high = -0.014 * creases() + 0.006 * grain(vSkin * 9.0) + 0.004 * grain(vSkin * 21.0);
        vec3 acrossX = dFdx(-vViewPosition), acrossY = dFdy(-vViewPosition), one = cross(acrossY, normal), two = cross(normal, acrossX);
        float flatness = dot(acrossX, one), even = smoothstep(0.8, 0.97, abs(dot(normal, normalize(cross(acrossX, acrossY))))); // the grain fades out in sharp folds
        normal = normalize(abs(flatness) * normal - sign(flatness) * even * (dFdx(high) * one + dFdy(high) * two));`);
  };
  return material;
}

export function makeHand(material) {
  // ---- The skeleton ----
  const root = new Bone(), palm = new Bone(), chains = [...FINGERS, THUMB].map((finger) => {
    const aim = finger.aim ?? new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), finger.fan * TURN), bones = [0, 1, 2].map(() => new Bone());
    bones[0].position.set(...finger.at);
    bones[0].quaternion.copy(aim);
    bones[1].position.x = finger.long[0];
    bones[2].position.x = finger.long[1];
    bones[0].add(bones[1]);
    bones[1].add(bones[2]);
    palm.add(bones[0]);
    return { bones, aim, finger };
  });
  root.add(palm);
  root.updateMatrixWorld(true);
  const bones = [root, palm, ...chains.flatMap((chain) => chain.bones)];

  // ---- The surface at rest ----
  const parts = chains.map(({ bones: joints, finger }) => {
    const points = [...joints.map((b) => new Vector3().setFromMatrixPosition(b.matrixWorld)), new Vector3(finger.long[2] - finger.thick[3], 0, 0).applyMatrix4(joints[2].matrixWorld)];
    return joints.map((_, i) => [points[i], points[i + 1], finger.thick[i], finger.thick[i + 1]]);
  });
  const limb = (x, y, z, [a, b, ra, rb]) => {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, k = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz)));
    return Math.hypot(x - a.x - dx * k, y - a.y - dy * k, z - a.z - dz * k) - ra - (rb - ra) * k;
  };
  const blend = (a, b, soft) => { const k = Math.max(soft - Math.abs(a - b), 0) / soft; return Math.min(a, b) - k * k * k * soft / 6; };
  const box = (x, y, z, hx, hy, hz, r) => { const a = Math.abs(x) - hx + r, b = Math.abs(y) - hy + r, c = Math.abs(z) - hz + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r; };
  // The forearm narrows to the wrist and ends in a round cap inside the palm.
  const arm = (x, y, z) => { const thin = 1 - 0.2 * Math.min(1, Math.max(0, (x + 9) / 9)); return (Math.hypot(y / (2.35 * thin), z / (3.1 * thin), Math.max(x + 1.5, 0) / 3.4) - 1) * 2.2; };
  function depth(x, y, z) {
    const wide = 3.55 + Math.min(Math.max(x, 0), 8) * 0.07, back = 0.0045 * z * z * 4; // the back of the hand curves
    let d = blend(arm(x, y, z), box(x - 4.8, y + back * 0.5, z, 4.5, 1.42, wide, 1.35), 2.2);
    d = blend(d, limb(x, y, z, [new Vector3(1.4, -0.5, 1.6), new Vector3(4.6, -0.75, 3.1), 1.35, 1.3]), 1.6); // the ball of the thumb
    let fingers = 99;
    parts.forEach((finger) => { const one = finger.reduce((n, part) => blend(n, limb(x, y, z, part), 0.35), 99); fingers = blend(fingers, one, 0.12); });
    return blend(d, fingers, 1.1);
  }

  // ---- Marching cubes ----
  const CELL = 0.3, from = [-9, -4.3, -6.6], size = [98, 26, 60], [nx, ny, nz] = size, field = new Float32Array(nx * ny * nz);
  const spot = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) field[spot(i, j, k)] = depth(from[0] + i * CELL, from[1] + j * CELL, from[2] + k * CELL);
  const CORNERS = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  const places = [], index = [], known = new Map();
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const at = CORNERS.map(([a, b, c]) => spot(i + a, j + b, k + c)), kind = at.reduce((n, p, c) => n | (field[p] > 0 ? 1 << c : 0), 0);
    if (!edgeTable[kind]) continue;
    for (let n = kind * 16; triTable[n] !== -1; n += 3) {
      const face = [0, 1, 2].map((v) => {
        const [a, b] = EDGES[triTable[n + v]], key = Math.min(at[a], at[b]) * 300000 + Math.max(at[a], at[b]);
        if (!known.has(key)) {
          const share = field[at[a]] / (field[at[a]] - field[at[b]]);
          known.set(key, places.length / 3);
          [i, j, k].forEach((c, axis) => places.push(from[axis] + CELL * (c + CORNERS[a][axis] + (CORNERS[b][axis] - CORNERS[a][axis]) * share)));
        }
        return known.get(key);
      });
      index.push(...face);
    }
  }
  const normals = [], owners = [], weights = [], marks = [], e = 0.05;
  for (let v = 0; v < places.length; v += 3) {
    const [x, y, z] = places.slice(v, v + 3), n = new Vector3(depth(x + e, y, z) - depth(x - e, y, z), depth(x, y + e, z) - depth(x, y - e, z), depth(x, y, z + e) - depth(x, y, z - e)).normalize();
    normals.push(n.x, n.y, n.z);
    // A point follows the bones it is closest to, and never the next finger.
    // How far along its finger a point lies, where whole numbers are the joints.
    let nearest = [9, -1, -1], other = 9;
    parts.forEach((finger, f) => finger.forEach(([a, b, ra, rb], i) => {
      const way = b.clone().sub(a), share = Math.min(1, Math.max(0, new Vector3(x, y, z).sub(a).dot(way) / way.lengthSq())), d = limb(x, y, z, [a, b, ra, rb]);
      if (d < nearest[0]) { if (nearest[2] !== f) other = nearest[0]; nearest = [d, i + share, f]; } else if (nearest[2] !== f) other = Math.min(other, d);
    }));
    marks.push(nearest[1], Math.min(1, Math.max(0, (other - 0.35) / 0.5)) * (nearest[0] < 0.25 && !(nearest[2] === 4 && nearest[1] < 1.5) ? 1 : 0)); // no folds where fingers meet
    const near = parts.map((finger) => Math.min(...finger.map((part) => limb(x, y, z, part)))), mine = near.indexOf(Math.min(...near));
    const pull = [[0, x < 1.5 ? arm(Math.min(x, 1), y, z) + Math.max(x, 0) * 1.1 : 9], [1, box(x - 4.3, y, z, 4.4, 1.4, 3.9, 1.3) + Math.max(-x, 0) * 0.4], ...[...new Set([mine, 4])].flatMap((f) => parts[f].map((part, i) => [2 + f * 3 + i, limb(x, y, z, part)]))] // the thumb shares its skin with the palm and its neighbor
     
      .map(([bone, d]) => [bone, Math.exp(-Math.max(d, -0.6) / 0.22)]).sort((a, b) => b[1] - a[1]).slice(0, 4), all = pull.reduce((sum, p) => sum + p[1], 0) || 1;
    pull.forEach(([bone, w]) => { owners.push(bone); weights.push(w / all); });
  }
  // The faces look outward.
  const P = (i) => new Vector3(...places.slice(i * 3, i * 3 + 3)), N = new Vector3(...normals.slice(index[0] * 3, index[0] * 3 + 3));
  if (P(index[1]).sub(P(index[0])).cross(P(index[2]).sub(P(index[0]))).dot(N) < 0) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  const skin = new BufferGeometry();
  skin.setAttribute("position", new BufferAttribute(new Float32Array(places), 3));
  skin.setAttribute("normal", new BufferAttribute(new Float32Array(normals), 3));
  skin.setAttribute("skinIndex", new BufferAttribute(new Uint16Array(owners), 4));
  skin.setAttribute("skinWeight", new BufferAttribute(new Float32Array(weights), 4));
  skin.setAttribute("finger", new BufferAttribute(new Float32Array(marks), 2));
  skin.setIndex(index);
  const mesh = new SkinnedMesh(skin, weather(material));
  mesh.add(root);
  mesh.bind(new Skeleton(bones));
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = true;

  // A nail on every fingertip, held by the last bone.
  const nail = new SphereGeometry(1, 28, 18), polish = new MeshStandardMaterial({ color: "#e3bba4", roughness: 0.3 });
  chains.forEach(({ bones: joints, finger }) => {
    const size = finger.thick[3], plate = new Mesh(nail, polish);
    plate.scale.set(size * 0.95, size * 0.3, size * 0.74);
    plate.position.set(finger.long[2] - size * 1.12, size * 0.83, 0);
    plate.rotation.z = -0.1;
    joints[2].add(plate);
  });

  // ---- Bending it ----
  const turn = new Quaternion(), Zaxis = new Vector3(0, 0, 1), Yaxis = new Vector3(0, 1, 0);
  function bend(shape, flex, side) {
    const rest = 1 - Object.values(shape).reduce((a, b) => a + b, 0), share = { rest, ...shape };
    const sum = (read) => Object.entries(share).reduce((n, [name, k]) => n + k * read(SHAPES[name]), 0);
    palm.quaternion.setFromAxisAngle(Zaxis, flex * TURN).multiply(turn.setFromAxisAngle(Yaxis, side * TURN));
    chains.slice(0, 4).forEach(({ bones: joints, finger }, f) => {
      joints.forEach((joint, i) => joint.quaternion.setFromAxisAngle(Zaxis, -sum((s) => s.bend[f][i]) * TURN));
      joints[0].quaternion.premultiply(turn.setFromAxisAngle(Yaxis, finger.fan * sum((s) => s.fan) * TURN));
    });
    // The thumb first swings under the palm, then bends.
    const [swing, drop, first, last] = [0, 1, 2, 3].map((i) => sum((s) => s.thumb[i])), thumb = chains[4];
    thumb.bones[0].quaternion.setFromAxisAngle(Yaxis, swing * TURN).multiply(turn.setFromAxisAngle(Zaxis, drop * TURN)).multiply(thumb.aim);
    thumb.bones[1].quaternion.setFromAxisAngle(Yaxis, first * TURN);
    thumb.bones[2].quaternion.setFromAxisAngle(Yaxis, last * TURN);
  }
  const tipOf = (f) => new Vector3((f === 4 ? THUMB : FINGERS[f]).long[2], 0, 0).applyMatrix4(chains[f].bones[2].matrixWorld);
  return { mesh, bend, tipOf };
}
