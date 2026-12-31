// The film on the IoT chapter page. One small environmental sensor, seen from
// one fixed place. Its battery feeds the probe, the chip that locks a message
// and the antenna, one after another. Everything is a function of the film's time.
import {
  AmbientLight, BoxGeometry, CanvasTexture, CatmullRomCurve3, Color, CurvePath, CylinderGeometry, DirectionalLight, DoubleSide,
  Group, LineCurve3, Mesh, MeshBasicMaterial, MeshStandardMaterial, 
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, RingGeometry, Scene, ShaderMaterial, ShadowMaterial, SphereGeometry, TorusGeometry,
  TubeGeometry, Vector3, VSMShadowMap, WebGLRenderer,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { PROBE, ground } from "./sensor-ground.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const STARTS = [0, 3, 6, 8.6];
const DONE = 10.8; // the picture is complete and the takeaway appears
const TOTAL = 13.6;
const PETROL = "#07515d", BRIGHT = "#1597ad", SUN = "#e2a93b";

const V = (x, y, z) => new Vector3(x, y, z);
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const clamp = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, k) => a + (b - a) * k;
const over = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
// How full the battery looks. Each demand takes a clear part, down to about a third, and sunlight fills it again.
const charge = (t) => 1 - 0.22 * (over(t, 0.5, 2.4) + over(t, 3.4, 5.3) + over(t, 6.2, 7.9)) + 0.61 * over(t, 8.8, 10.7);

// ---- The model. One unit is about ten centimetres, and the ground's surface is at 0. ----
function build(scene) {
  const paints = {};
  const solid = (color, roughness = 0.55, metalness = 0) => (paints[[color, roughness, metalness]] ??= new MeshStandardMaterial({ color, roughness, metalness }));
  const white = solid("#d3dcdf", 0.45), shade = solid("#b4c1c6", 0.6), petrol = solid(PETROL, 0.38), metal = solid("#b9c2c7", 0.28, 0.75), dark = solid("#25343a", 0.5);
  const add = (parent, geometry, material, x = 0, y = 0, z = 0) => {
    const m = new Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const block = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 5, r);
  const rod = (r, h) => new CylinderGeometry(r, r, h, 40);

  const screw = (parent, x, y, z, r = 0.026) => {
    const head = add(parent, rod(r, 0.018), metal, x, y, z);
    head.rotation.x = Math.PI / 2;
    const slot = add(parent, new BoxGeometry(r * 1.5, r * 0.28, 0.004), dark, x, y, z + 0.009);
    slot.rotation.z = x * 7 + y * 5;
  };
  const ring = (parent, r, tube, material, y) => { const m = add(parent, new TorusGeometry(r, tube, 14, 48), material, 0, y, 0); m.rotation.x = Math.PI / 2; return m; };

  // The post, its foot and the clamp that carries the case.
  const post = new Group();
  post.position.x = -0.15;
  scene.add(post);
  add(post, rod(0.075, 1.1), metal, 0, 0.5, 0);
  add(post, rod(0.19, 0.04), metal, 0, 0.045, 0);
  add(post, new CylinderGeometry(0.085, 0.12, 0.09, 40), metal, 0, 0.1, 0);
  range(6, (i) => add(post, new CylinderGeometry(0.02, 0.02, 0.035, 6), dark, Math.cos(i * 1.047 + 0.3) * 0.15, 0.08, Math.sin(i * 1.047 + 0.3) * 0.15));
  add(post, block(0.32, 0.13, 0.24, 0.03), dark, 0, 0.9, 0);
  [-0.115, 0.115].forEach((x) => screw(post, x, 0.9, 0.125, 0.022));
  ring(post, 0.078, 0.008, dark, 0.45);

  // The case. A body, a lid with its seal, four screws, slots for air and glands for the cables.
  add(scene, block(1.95, 1.34, 0.62, 0.13), white, 0, 1.64, 0);
  add(scene, block(1.99, 0.035, 0.66, 0.015), petrol, 0, 2.155, 0);
  add(scene, block(1.97, 0.02, 0.64, 0.01), dark, 0, 2.128, 0);
  add(scene, block(1.74, 1.0, 0.03, 0.014), solid("#c6d1d5", 0.5), 0, 1.6, 0.303);
  [[-0.81, 2.04], [0.81, 2.04], [-0.81, 1.16], [0.81, 1.16]].forEach(([x, y]) => screw(scene, x, y, 0.322));
  range(5, (i) => add(scene, block(0.26, 0.022, 0.012, 0.005), dark, -0.62, 1.78 + i * 0.055, 0.316));
  [-0.6, 0.6].forEach((x) => add(scene, block(0.16, 0.1, 0.05, 0.015), metal, x, 2.15, 0.33));

  // The holder, with the battery between its contacts.
  add(scene, block(1.36, 0.46, 0.05, 0.02), shade, -0.13, 1.34, 0.325);
  add(scene, block(1.28, 0.38, 0.01, 0.004), solid("#8fa0a6", 0.7), -0.13, 1.34, 0.352);
  [[-0.76, 1.52], [0.5, 1.52], [-0.76, 1.16], [0.5, 1.16]].forEach(([x, y]) => screw(scene, x, y, 0.352, 0.017));
  const lying = new Group();
  lying.position.set(-0.13, 1.34, 0.42);
  lying.rotation.z = -Math.PI / 2;
  scene.add(lying);
  // Its sleeve shows the charge, dark where it is full and pale where it is used up.
  const full = add(lying, rod(0.155, 1), petrol.clone()), empty = add(lying, rod(0.155, 1), solid("#8db3ba", 0.45).clone());
  add(lying, rod(0.157, 0.16), solid("#e9eeef", 0.35), 0, 0.33, 0);
  [[0.07, 0.016], [0.016, 0.07]].forEach(([w, h]) => add(lying, new BoxGeometry(w, h, 0.004), petrol, 0, 0.33, 0.158));
  ring(lying, 0.15, 0.008, metal, 0.415);
  add(lying, rod(0.148, 0.04), metal, 0, 0.43, 0);
  add(lying, new CylinderGeometry(0.05, 0.06, 0.07, 32), metal, 0, 0.48, 0);
  add(lying, rod(0.148, 0.03), metal, 0, -0.5, 0);
  // A spring at the closed end.
  const coil = new CatmullRomCurve3(range(41, (i) => V(Math.cos(i * 0.628) * mix(0.1, 0.06, i / 40), -0.51 - i * 0.0018, Math.sin(i * 0.628) * mix(0.1, 0.06, i / 40))));
  add(lying, new TubeGeometry(coil, 160, 0.009, 8), metal);
  [-0.6, 0.59].forEach((y) => add(lying, block(0.24, 0.035, 0.18, 0.012), metal, 0, y, -0.02));
  // Two straps that hold it down.
  [-0.4, 0.2].forEach((y) => { const strap = add(lying, new TorusGeometry(0.16, 0.007, 10, 40, Math.PI), dark, 0, y, 0); strap.rotation.x = Math.PI / 2; });

  // The circuit board, with the chip that protects the message.
  add(scene, block(0.84, 0.4, 0.02, 0.012), solid("#2c6d72", 0.5), 0.0, 1.89, 0.324);
  const gold = solid("#c8a765", 0.35, 0.6), pale = solid("#6fa3a5", 0.5);
  [[-0.38, 2.055], [0.38, 2.055], [-0.38, 1.725], [0.38, 1.725]].forEach(([x, y]) => { const pad = add(scene, new TorusGeometry(0.014, 0.006, 8, 24), gold, x, y, 0.336); pad.castShadow = false; });
  const track = (x, y, w, h) => { add(scene, new BoxGeometry(w, h, 0.003), pale, x, y, 0.3355).castShadow = false; };
  range(4, (i) => {
    const y = 1.81 + i * 0.053;
    track(0.2, y, 0.16, 0.007);
    track(-0.27, y, 0.12, 0.007);
    add(scene, block(0.05, 0.026, 0.022, 0.006), i % 2 ? gold : solid("#d9dfe0", 0.5), 0.31, y, 0.343);
  });
  track(-0.33, 1.89, 0.007, 0.16);
  range(2, (i) => { const can = add(scene, rod(0.03, 0.06), metal, -0.33, 1.83 + i * 0.12, 0.36); can.rotation.x = Math.PI / 2; });
  range(6, (i) => { const hole = add(scene, rod(0.006, 0.003), gold, -0.12 + i * 0.045, 2.06, 0.3355); hole.rotation.x = Math.PI / 2; });
  const chip = add(scene, block(0.3, 0.26, 0.06, 0.018), dark.clone(), -0.05, 1.89, 0.36);
  add(scene, block(0.17, 0.14, 0.006, 0.002), solid("#3a4c53", 0.4), -0.05, 1.89, 0.392);
  const dot = add(scene, rod(0.011, 0.003), pale, -0.16, 1.98, 0.391);
  dot.rotation.x = Math.PI / 2;
  range(6, (i) => [-1, 1].forEach((way) => add(scene, new BoxGeometry(0.05, 0.016, 0.012), metal, -0.05 + way * 0.17, 1.79 + i * 0.04, 0.342)));

  // The probe. A sealed head, a steel rod with marks on it, and the sensing tip.
  const head = new Group();
  head.position.set(PROBE.x, 0, PROBE.z);
  scene.add(head);
  add(head, block(0.21, 0.25, 0.21, 0.05), white, 0, 0.17, 0);
  add(head, block(0.215, 0.04, 0.215, 0.018), petrol, 0, 0.08, 0);
  add(head, block(0.11, 0.09, 0.012, 0.005), shade, 0, 0.19, 0.105);
  add(head, rod(0.055, 0.05), dark, 0, 0.31, 0);
  ring(head, 0.045, 0.012, metal, 0.342);
  add(head, new CylinderGeometry(0.07, 0.045, 0.06, 32), metal, 0, 0.035, 0);
  add(head, rod(0.036, 0.5), metal, 0, -0.2, 0);
  range(5, (i) => ring(head, 0.036, 0.0045, dark, -0.09 - i * 0.075));
  ring(head, 0.038, 0.009, petrol, -0.43);
  const tip = add(head, new CylinderGeometry(0.038, 0.006, 0.17, 32), petrol.clone(), 0, -0.525, 0);

  // The antenna, on a threaded foot.
  const aerial = new Group();
  aerial.position.x = 0.74;
  scene.add(aerial);
  add(aerial, new CylinderGeometry(0.095, 0.095, 0.045, 6), metal, 0, 2.33, 0);
  add(aerial, rod(0.05, 0.07), metal, 0, 2.38, 0);
  range(3, (i) => ring(aerial, 0.05, 0.005, dark, 2.36 + i * 0.02));
  add(aerial, new CylinderGeometry(0.042, 0.062, 0.16, 36), dark, 0, 2.48, 0);
  add(aerial, new CylinderGeometry(0.02, 0.032, 0.62, 32), dark, 0, 2.86, 0);
  range(5, (i) => ring(aerial, 0.038 - i * 0.001, 0.006, dark, 2.57 + i * 0.024));
  ring(aerial, 0.026, 0.006, petrol, 2.95);
  const crown = add(aerial, new SphereGeometry(0.052, 32, 24), petrol.clone(), 0, 3.19, 0);

  // The solar panel, on a hinge and turned to the light.
  add(scene, rod(0.05, 0.42), metal, -0.42, 2.45, -0.05);
  add(scene, rod(0.12, 0.03), metal, -0.42, 2.32, -0.05);
  range(4, (i) => add(scene, new CylinderGeometry(0.016, 0.016, 0.025, 6), dark, -0.42 + Math.cos(i * 1.571 + 0.78) * 0.09, 2.345, -0.05 + Math.sin(i * 1.571 + 0.78) * 0.09));
  const hinge = add(scene, rod(0.055, 0.2), dark, -0.42, 2.64, -0.03);
  hinge.rotation.z = Math.PI / 2;
  const panel = new Group();
  panel.position.set(-0.42, 2.76, 0);
  panel.rotation.set(0.72, 0, 0.16, "ZXY");
  scene.add(panel);
  add(panel, block(1.5, 0.04, 0.96, 0.015), solid("#dfe6e8", 0.6));
  [-0.485, 0.485].forEach((z) => add(panel, block(1.56, 0.075, 0.035, 0.012), metal, 0, 0.006, z));
  [-0.763, 0.763].forEach((x) => add(panel, block(0.035, 0.075, 1, 0.012), metal, x, 0.006, 0));
  const cells = solid("#0a4552", 0.18, 0.3), line = solid("#a9c3c8", 0.35, 0.5), thin = solid("#2f6a75", 0.35, 0.3);
  range(4, (i) => range(3, (j) => {
    const x = -0.54 + i * 0.36, z = -0.305 + j * 0.305;
    add(panel, block(0.345, 0.02, 0.29, 0.008), cells, x, 0.03, z);
    [-0.075, 0.075].forEach((d) => { add(panel, new BoxGeometry(0.345, 0.002, 0.006), line, x, 0.0415, z + d).castShadow = false; });
    range(11, (n) => { add(panel, new BoxGeometry(0.0025, 0.002, 0.28), thin, x - 0.155 + n * 0.031, 0.041, z).castShadow = false; });
  }));

  // Glands where the cables enter the case.
  add(scene, rod(0.05, 0.05), dark, -0.05, 2.33, 0.14);
  add(scene, rod(0.034, 0.05), metal, -0.05, 2.365, 0.14);

  return { chip, tip, crown, panel, full, empty };
}

// Parts that never move and share a material become one, which is far less to draw.
function join(scene, moving) {
  scene.updateMatrixWorld();
  const groups = new Map();
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || moving.includes(o)) return;
    const key = o.material.uuid + o.castShadow;
    groups.set(key, [...(groups.get(key) ?? []), o]);
  });
  groups.forEach((parts) => {
    if (parts.length < 2) return;
    const shapes = parts.map((o) => (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld));
    const whole = new Mesh(mergeGeometries(shapes), parts[0].material);
    whole.castShadow = parts[0].castShadow;
    whole.receiveShadow = true;
    parts.forEach((o) => o.removeFromParent());
    scene.add(whole);
  });
}

// A thin line on the model that energy runs along. on is how far it has come.
function wire(scene, points, radius, soft) {
  const curve = soft ? new CatmullRomCurve3(points) : new CurvePath();
  if (!soft) points.slice(1).forEach((p, i) => curve.add(new LineCurve3(points[i], p)));
  const material = new ShaderMaterial({
    uniforms: { on: { value: 0 }, glow: { value: 0 }, rest: { value: new Color("#a9bdc3") }, lit: { value: new Color(PETROL) }, hot: { value: new Color(BRIGHT) } },
    vertexShader: "varying float u; varying vec3 n; void main() { u = uv.x; n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform float on, glow; uniform vec3 rest, lit, hot; varying float u; varying vec3 n;
      void main() {
        vec3 c = mix(rest, lit, step(u, on) * step(.001, on));
        c = mix(c, hot, glow * smoothstep(.2, 0., abs(u - on)));
        gl_FragColor = vec4(c * (.8 + .2 * n.y + .12 * n.z), 1.);
        #include <colorspace_fragment>
      }`,
  });
  const line = new Mesh(new TubeGeometry(curve, 120, radius, 12), material);
  scene.add(line);
  return (from, to) => (t) => {
    material.uniforms.on.value = over(t, from, to);
    material.uniforms.glow.value = Math.min(over(t, from, from + 0.15), 1 - over(t, to, to + 0.5));
  };
}

const flat = (color, opacity = 1) => new MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, side: DoubleSide });

// The small message, and the lock it is given.
function letter(scene) {
  const card = new Group();
  scene.add(card);
  const paper = new MeshStandardMaterial({ color: "#f4f8f8", roughness: 0.5 });
  const ink = new MeshStandardMaterial({ color: PETROL, roughness: 0.4 });
  card.add(new Mesh(new RoundedBoxGeometry(0.8, 0.56, 0.07, 5, 0.034), paper));
  const edge = new Mesh(new RoundedBoxGeometry(0.84, 0.6, 0.05, 5, 0.024), ink);
  edge.position.z = -0.015;
  card.add(edge);
  // The reading it carries.
  const reading = new CatmullRomCurve3(range(9, (i) => V(-0.27 + i * 0.0675, 0.02 + 0.1 * Math.sin(i * 0.95 - 0.6), 0.045)));
  card.add(new Mesh(new TubeGeometry(reading, 60, 0.015, 8), ink));
  const lock = new Group();
  card.add(lock);
  const brass = new MeshStandardMaterial({ color: PETROL, roughness: 0.3, metalness: 0.15 });
  lock.add(new Mesh(new RoundedBoxGeometry(0.3, 0.24, 0.12, 5, 0.04), brass));
  const shackle = new Group();
  const bow = new Mesh(new TorusGeometry(0.085, 0.026, 16, 40, Math.PI), new MeshStandardMaterial({ color: "#8fa1a8", roughness: 0.25, metalness: 0.7 }));
  bow.position.y = 0.05;
  const legs = [-0.085, 0.085].map((x) => { const leg = new Mesh(new CylinderGeometry(0.026, 0.026, 0.12, 20), bow.material); leg.position.set(x, 0, 0); return leg; });
  shackle.add(bow, ...legs);
  lock.add(shackle);
  const hole = new Mesh(new CylinderGeometry(0.03, 0.03, 0.02, 24), paper);
  hole.rotation.x = Math.PI / 2;
  hole.position.z = 0.058;
  lock.add(hole);
  return { card, lock, shackle };
}

// ---- What is in view, for wide and for upright stages ----
const SHOTS = {
  wide: { x: 0.62, y: 1.27, w: 6.3, h: 5.35, made: V(1.75, 1.75, 0.6), sent: V(2.85, 2.9, 0.2), size: 1 },
  narrow: { x: 0.2, y: 1.27, w: 4.5, h: 5.35, made: V(1.55, 1.62, 0.6), sent: V(1.86, 2.36, 0.2), size: 0.9 },
};

export function start(root, steps) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const stage = find("stage"), toggle = find("toggle");
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setClearColor("#ffffff");
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;
  renderer.shadowMap.autoUpdate = false; // the device never moves
  renderer.shadowMap.needsUpdate = true;
  renderer.domElement.setAttribute("aria-hidden", "true");
  stage.append(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(20, 1, 1, 60);
  const studio = new PMREMGenerator(renderer);
  scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  studio.dispose();

  // Three lamps close together give one soft shadow.
  scene.add(new AmbientLight("#ffffff", 0.75));
  [[-3.6, 7, 4.4], [-2.7, 7.4, 4.6], [-4.3, 6.6, 4]].forEach(([x, y, z]) => {
    const lamp = new DirectionalLight("#ffffff", 0.72);
    lamp.position.set(x, y, z);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(1024, 1024);
    lamp.shadow.radius = 16;
    lamp.shadow.blurSamples = 25;
    lamp.shadow.bias = -0.0004;
    lamp.shadow.normalBias = 0.03;
    Object.assign(lamp.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 18 });
    scene.add(lamp);
  });
  // The floor shows only the shadow, so the page stays pure white.
  const floor = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ color: "#14323a", opacity: 0.17 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.94;
  floor.receiveShadow = true;
  scene.add(floor);
  // The darker line where the block meets the floor.
  const spot = document.createElement("canvas");
  spot.width = spot.height = 128;
  const pen = spot.getContext("2d");
  pen.filter = "blur(9px)";
  pen.fillStyle = "rgba(20, 50, 58, .55)";
  pen.fillRect(26, 26, 76, 76);
  const contact = new Mesh(new PlaneGeometry(5.1, 3.35), new MeshBasicMaterial({ map: new CanvasTexture(spot), transparent: true, depthWrite: false }));
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = -0.935;
  scene.add(contact);

  const { chip, tip, crown, panel, full, empty } = build(scene);
  ground(scene);
  join(scene, [chip, tip, crown, full, empty]);
  scene.updateMatrixWorld();
  const z = 0.345, r = 0.017;
  const moves = [
    wire(scene, [V(0.47, 1.34, 0.36), V(0.74, 1.34, z), V(0.74, 1.0, z), V(0.76, 0.9, 0.36), V(0.86, 0.62, 0.72), V(1, 0.46, 1), V(1.02, 0.3, 1.03)], 0.024, true)(0.4, 1.5),
    wire(scene, [V(-0.05, 1.5, z + 0.02), V(-0.05, 1.77, z)], r)(3.3, 3.8),
    wire(scene, [V(0.55, 1.4, z), V(0.74, 1.46, z), V(0.74, 2.1, z), V(0.74, 2.24, 0.37), V(0.74, 2.34, 0.24), V(0.74, 2.33, 0.05)], r, true)(6.1, 6.8),
  ];
  // From the solar panel down into the case, used only in the last step.
  moves.push(wire(scene, [V(-0.3, 2.68, 0.06), V(-0.2, 2.56, 0.12), V(-0.08, 2.5, 0.14), V(-0.05, 2.42, 0.14), V(-0.05, 2.36, 0.14)], 0.017, true)(8.9, 9.4));
  const { card, lock, shackle } = letter(scene);

  // Rings where the probe reads, and waves beside the antenna.
  const rings = range(3, () => { const m = new Mesh(new RingGeometry(0.92, 1, 64), flat("#e4f6f8")); m.position.set(PROBE.x, -0.5, 1.09); scene.add(m); return m; });
  const waves = range(3, (i) => { const m = new Mesh(new RingGeometry(0.2 + i * 0.17, 0.228 + i * 0.17, 48, 1, -0.62, 1.24), flat(BRIGHT)); crown.getWorldPosition(m.position); scene.add(m); return m; });

  // Sunlight, as short soft strokes that drift down to the panel.
  const sunward = V(-0.62, 0.86, 0.42).normalize();
  const light = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { drift: { value: 0 }, shown: { value: 0 }, tint: { value: new Color(SUN) } },
    vertexShader: "varying float u; void main() { u = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform float drift, shown; uniform vec3 tint; varying float u;
      void main() {
        float stroke = smoothstep(.0, .25, fract(u * 2.5 - drift)) * smoothstep(1., .7, fract(u * 2.5 - drift));
        gl_FragColor = vec4(tint, shown * stroke * smoothstep(0., .35, u) * .9);
        #include <colorspace_fragment>
      }`,
  });
  panel.updateMatrixWorld();
  [[-0.55, -0.3], [-0.2, 0.18], [0.12, -0.22], [0.45, 0.2], [0.58, -0.32]].forEach(([x, d]) => {
    const end = panel.localToWorld(V(x, 0.07, d));
    scene.add(new Mesh(new TubeGeometry(new LineCurve3(end.clone().addScaledVector(sunward, 1), end), 40, 0.014, 8), light));
  });

  let W = 1, H = 1, shot, time = calm ? TOTAL : 0, playing = false, visible = false, started = false, frame = null, last = 0;
  const ended = () => time >= TOTAL;
  const stepAt = (t) => STARTS.filter((from) => t >= from).length - 1;
  const glow = (mesh, k) => { mesh.material.emissive.set(BRIGHT); mesh.material.emissiveIntensity = k * 0.75; };

  // ---- One moment of the film ----
  function paint() {
    const t = time;
    moves.forEach((move) => move(t));
    // The battery, from its closed end to the band beside its contact.
    const level = mix(-0.49, 0.26, charge(t));
    full.scale.y = level + 0.49;
    full.position.y = (level - 0.49) / 2;
    empty.scale.y = 0.43 - level;
    empty.position.y = (level + 0.43) / 2;
    glow(full, over(t, 8.8, 9.2) * (1 - over(t, 10.3, DONE)) * 0.25);
    // Sense.
    glow(tip, over(t, 1.4, 1.7) * (1 - over(t, 2.8, 3.3)));
    rings.forEach((ring, i) => {
      const k = clamp((t - 1.5 - i * 0.35) / 1.1);
      ring.scale.setScalar(mix(0.06, 0.34, k));
      ring.material.opacity = k > 0 && k < 1 ? Math.sin(k * Math.PI) * 0.95 : 0;
    });
    // Protect.
    glow(chip, over(t, 3.7, 4) * (1 - over(t, 5.4, 5.9)));
    const born = over(t, 2.5, 3.2), away = over(t, 6.7, 7.9);
    card.visible = born > 0;
    card.position.copy(V(-0.05, 1.9, 0.5).lerp(shot.made, born)).lerp(shot.sent, away);
    card.scale.setScalar(Math.max(0.001, born * shot.size));
    card.quaternion.copy(camera.quaternion);
    const given = over(t, 4, 4.7), shut = over(t, 4.75, 5.1);
    lock.visible = given > 0;
    lock.scale.setScalar(Math.max(0.001, given));
    lock.position.set(0.36, mix(0.12, -0.24, given), 0.1);
    shackle.position.y = mix(0.22, 0.14, shut);
    // Communicate.
    glow(crown, over(t, 6.7, 6.9) * (1 - over(t, 8.2, 8.8)) * 1.3);
    waves.forEach((wave, i) => {
      wave.quaternion.copy(camera.quaternion);
      const beat = 0.5 + 0.5 * Math.cos((t - 6.9 - i * 0.22) * 6);
      wave.material.opacity = over(t, 6.8 + i * 0.18, 7 + i * 0.18) * mix(0.35 + 0.6 * beat, 0.85 - i * 0.2, over(t, 8.2, 8.8));
    });
    // Harvest. The sunlight comes in with the caption and settles before the end.
    light.uniforms.shown.value = over(t, STARTS[3], STARTS[3] + 0.5);
    light.uniforms.drift.value = 1.3 * (1 - (1 - clamp((t - STARTS[3]) / (DONE - STARTS[3]))) ** 2);
    renderer.render(scene, camera);
    steps.show(stepAt(t));
    steps.reveal(t >= DONE);
  }

  // ---- Clock. It runs only while the film plays in view. ----
  function run(now) {
    frame = null;
    if (!playing || !visible) return;
    time = Math.min(TOTAL, time + Math.min(0.1, Math.max(0, now - last) / 1000));
    last = now;
    if (ended()) setPlaying(false);
    else frame = requestAnimationFrame(run);
    paint();
  }
  function wake() {
    if (frame !== null || !playing || !visible) return;
    last = performance.now();
    frame = requestAnimationFrame(run);
  }
  function setPlaying(on) {
    playing = on;
    steps.button(on ? "pause" : ended() ? "again" : "play");
    wake();
  }
  // A chosen step shows its last frame, and Play goes on from there.
  function goTo(i) {
    started = true;
    time = i + 1 < STARTS.length ? STARTS[i + 1] - 0.5 : TOTAL;
    setPlaying(false);
    paint();
  }
  steps.ticks.forEach((tick, i) => tick.addEventListener("click", () => goTo(i)));
  toggle.addEventListener("click", () => {
    started = true;
    if (calm) return goTo(ended() ? 0 : stepAt(time) + 1);
    if (!playing && ended()) time = 0;
    setPlaying(!playing);
    paint();
  });

  // ---- The fixed camera, fitted to the stage ----
  function layout() {
    W = stage.clientWidth || 1;
    H = stage.clientHeight || 1;
    shot = W / H < 1.25 ? SHOTS.narrow : SHOTS.wide;
    camera.aspect = W / H;
    const high = Math.max(shot.h, shot.w / camera.aspect);
    const far = high / 2 / Math.tan((camera.fov * Math.PI) / 360);
    const target = V(shot.x, shot.y, 0);
    camera.position.copy(target).addScaledVector(V(0.4, 0.3, 1).normalize(), far);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    paint();
  }
  layout();
  setPlaying(false);
  new ResizeObserver(() => { if (stage.clientWidth !== W || stage.clientHeight !== H) layout(); }).observe(stage);
  // Plays once by itself when most of it is in view, and rests when out of view.
  new IntersectionObserver((entries) => {
    const seen = entries[entries.length - 1].intersectionRatio;
    visible = seen >= 0.2;
    if (seen >= 0.6 && !started && !calm) {
      started = true;
      setPlaying(true);
    }
    wake();
  }, { threshold: [0, 0.2, 0.6] }).observe(stage);
}
