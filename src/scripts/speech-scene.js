// The film on the speech segmentation page. The same 273 frames of one clip
// are a wave, 25 values each, a graph, a spectral embedding and a wave again.
// Every number comes from tools/speech_example.mjs, and everything drawn is a
// function of the film's time. One world unit is one pixel.
import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderer,
} from "three";
import data from "./speech-example.json";

// The pace. Each pair is a second of the film and the point of the drawing it
// has reached, so every change gets time to be read before the next one.
const PACE = [
  [0, 0], [1.4, 1.1], [2.3, 1.8], [2.6, 2], [5.5, 4.2], [7.2, 5.2],
  [8.5, 6.1], [9.1, 6.6], [10.6, 7.6], [12.5, 9.2], [13.3, 9.3], [14.8, 10.2], [15.7, 10.6], [18.9, 13.1], [19.9, 14.2],
  [20.6, 14.7], [22.8, 15.7], [25, 16.7], [26.8, 17.7], [28, 18.5], [28.2, 18.6], [30.2, 19.8], [31.5, 21],
  [33.4, 22.5], [34.4, 23.5], [39, 28], [40.4, 30], [41.2, 30.6], [44.2, 32.6],
  [45.3, 33.4], [48.1, 35.7], [48.5, 35.9], [49.5, 36.7], [50.9, 37.3], [52.6, 38.5], [52.9, 38.7], [53.9, 39.4], [55.8, 40.7], [57.4, 41.8], [59, 43.2], [60, 44.2],
];
const turned = (v, a, b) => {
  const n = Math.max(1, PACE.findIndex((p) => p[a] >= v)), [p, q] = [PACE[n - 1], PACE[n]];
  return p[b] + ((v - p[a]) / (q[a] - p[a])) * (q[b] - p[b]);
};
const clock = (time) => turned(time, 0, 1), when = (t) => turned(t, 1, 0);
const TOTAL = PACE[PACE.length - 1][0];
const STARTS = [0, 5.2, 14.2, 21, 32.6].map(when);
const REST = [...[5.1, 14.1, 20.9, 32.5].map(when), TOTAL]; // where a step button stops
const SPACE = REST[3]; // the finished embedding, where the cube opens
const ANSWER = when(43.2);
const { frames: N, columns: C, iterations: LAST } = data;
const FIRST = 4; // the first iteration with all three eigenvectors
const ROWS = data.mfcc + data.lpc, FOV = 24;

const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
const ease = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const over = (t, a, b) => ease((t - a) / (b - a));
const during = (t, a, b, fade = 0.35) => Math.min(over(t, a, a + fade), 1 - over(t, b - fade, b));

const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const waves = data.waves.map((w) => new Int8Array(bytes(w).buffer));
const cores = data.cores.map((c) => new Int8Array(bytes(c).buffer));
const samples = new Int8Array(bytes(data.samples).buffer);
const power = new Float64Array(samples.length + 1); // running sum of the squared samples
samples.forEach((v, i) => { power[i + 1] = power[i] + v * v; });
const features = new Int8Array(bytes(data.features).buffer);
const shapes = new Int16Array(bytes(data.shapes).buffer);
const raw = [...data.groups].map(Number), voted = [...data.voted].map(Number);
const turns = range(N - 1, (i) => i + 1).filter((i) => voted[i] !== voted[i - 1]);
const strays = range(N, (i) => i).filter((i) => raw[i] !== voted[i]);

const hex = (c) => new Color(c);
const BLACK = hex("#0a0a0a"), WHITE = hex("#fff"), INK = hex("#2f3f37"), GREY = hex("#9aa89f"), PALE = hex("#dbe2dd");
// The three groups, and the inner tone of their waves. The noise is a pale
// green, and the recording is a mix of the noise and the dark green speech.
const TONES = ["#9d5f63", "#003419", "#8fb09a"].map(hex), INNER = ["#7d4549", "#1f6a42", "#6c9179"].map(hex);
const NOISE = [hex("#c3d3c7"), hex("#a3baa9")], MIXED = [hex("#5d8570"), hex("#3a6550")], REST_WAVE = [PALE, PALE];
const speechTone = [TONES[1], INNER[1]], groupTone = TONES.map((c, g) => [c, INNER[g]]);
const WAITING = hex("#b3c6b8"), DEEP = hex("#7d4549"); // points with no group yet, and thin lines of the first group

// Where a frame sits along the clip, from 0 to 1. A frame is 25 ms long, 10 ms apart.
const along = (i) => (i * 0.01 + 0.0125) / data.seconds;
const voteAt = (k) => voted[clamp(Math.round((k * data.seconds - 0.0125) / 0.01), 0, N - 1)];
const cutAt = (i) => (along(i - 1) + along(i)) / 2;
const seconds = [0, 1, 2];
const LONG = 0.025 / data.seconds;
// The boundary with the most sound on both sides, to show that it needs no pause.
const loud = (i) => {
  const parts = range(7, (n) => { const at = Math.round(along(i - 3 + n) * samples.length); return Math.max(...samples.subarray(at - 80, at + 80)); });
  return Math.min(...parts);
};
const proof = turns.filter((i) => i > N * 0.25 && i < N * 0.75).sort((a, b) => loud(b) - loud(a))[0];

const [lowest, highest] = [Math.min(...data.height), Math.max(...data.height)];
const heights = data.height.map((h) => (h - lowest) / (highest - lowest));

// The three closest matches of the chosen frame that are far from it in time,
// then the rest of the links.
const self = data.chosen, partner = ([i, j]) => (i === self ? j : i);
const matches = data.links.filter(([i, j]) => i === self || j === self).sort((a, b) => b[2] - a[2])
  .reduce((list, l) => (list.length < 3 && Math.abs(self - partner(l)) > 20 && list.every((m) => Math.abs(partner(m) - partner(l)) > 5) ? [...list, l] : list), []);
const LEAD = TONES[raw[self]];
const others = data.links.filter((l) => !matches.includes(l));

// Every axis is drawn at its own scale, which narrows as the points settle.
const value = (m, i, k) => shapes[((m - 1) * N + i) * 3 + k];
const spans = [];
for (let m = LAST; m >= FIRST; m--) {
  spans[m] = range(3, (k) => {
    const all = range(N, (i) => value(m, i, k)), next = spans[m + 1]?.[k];
    return [Math.min(...all, next?.[0] ?? Infinity), Math.max(...all, next?.[1] ?? -Infinity)];
  });
}
const scaled = (m, i, k) => { const [a, b] = spans[m][k]; return ((value(m, i, k) - a) / (b - a)) * 1.82 - 0.91; };
const spaced = range(LAST + 1, (m) => (m < FIRST ? [] : Float32Array.from({ length: N * 3 }, (_, n) => scaled(m, Math.floor(n / 3), n % 3))));

// The shape of the space and the angle that keeps the three groups apart, for a wide stage and a tall one.
const POSES = { wide: { box: [1.6, 0.8, 1], turn: 26, tilt: 18 }, tall: { box: [1, 1.12, 0.8], turn: 28, tilt: 16 } };
const SWING = 26;
function facing(turn, tilt) {
  const angle = (turn * Math.PI) / 180, lift = (tilt * Math.PI) / 180;
  const out = new Vector3(Math.sin(angle) * Math.cos(lift), Math.sin(lift), Math.cos(angle) * Math.cos(lift));
  const right = new Vector3(Math.cos(angle), 0, -Math.sin(angle));
  return { out, right, up: out.clone().cross(right) };
}
const HOME = { turn: 0, tilt: 0, zoom: 1, x: 0, y: 0 };

export async function start(root, steps) {
  const find = (name) => root.querySelector(`[data-${name}]`);
  const [stage, layer, cube, reset, toggle] = ["stage", "labels", "cube", "reset", "toggle"].map(find);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  await document.fonts.ready;

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setClearColor(0xffffff);
  stage.prepend(renderer.domElement);
  const scene = new Scene(), camera = new PerspectiveCamera(FOV, 1, 10, 20000);
  let W = 1, H = 1, time = 0, place = {}, eye = facing(0, 0), near = 1;

  // ---- Everything flat is made of quads, written again for every picture ----
  function sheet(most, order) {
    const geometry = new BufferGeometry(), index = [];
    const at = new BufferAttribute(new Float32Array(most * 12), 3).setUsage(DynamicDrawUsage), ink = new BufferAttribute(new Float32Array(most * 16), 4).setUsage(DynamicDrawUsage);
    for (let q = 0; q < most; q++) index.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 2, q * 4 + 1, q * 4 + 3);
    geometry.setIndex(index);
    geometry.setAttribute("position", at);
    geometry.setAttribute("color", ink);
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, side: DoubleSide, depthWrite: false, depthTest: false }));
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    scene.add(mesh);
    let n = 0;
    const put = (x, y, z, c, a) => { at.setXYZ(n, x, y, z); ink.setXYZW(n++, c.r, c.g, c.b, a); };
    const across = new Vector3(), one = new Vector3(), two = new Vector3();
    const pen = {
      clear() { n = 0; },
      box(x0, y0, x1, y1, c, a = 1) { if (n + 4 <= most * 4) { put(x0, y0, 0, c, a); put(x1, y0, 0, c, a); put(x0, y1, 0, c, a); put(x1, y1, 0, c, a); } },
      strip(x0, a0, b0, x1, a1, b1, c, a) { if (n + 4 <= most * 4) { put(x0, a0, 0, c, a); put(x0, b0, 0, c, a); put(x1, a1, 0, c, a); put(x1, b1, 0, c, a); } },
      line(p, q, wide, c, a = 1) {
        if (n + 4 > most * 4 || a <= 0) return;
        across.subVectors(q, p).cross(eye.out).normalize().multiplyScalar(wide / 2 / near);
        put(p.x + across.x, p.y + across.y, p.z + across.z, c, a); put(p.x - across.x, p.y - across.y, p.z - across.z, c, a);
        put(q.x + across.x, q.y + across.y, q.z + across.z, c, a); put(q.x - across.x, q.y - across.y, q.z - across.z, c, a);
      },
      flat(x0, y0, x1, y1, wide, c, a) { pen.line(one.set(x0, y0, 0), two.set(x1, y1, 0), wide, c, a); },
      frame(x0, y0, x1, y1, wide, c, a) { pen.flat(x0, y0, x1, y0, wide, c, a); pen.flat(x1, y0, x1, y1, wide, c, a); pen.flat(x1, y1, x0, y1, wide, c, a); pen.flat(x0, y1, x0, y0, wide, c, a); },
      ring(p, r, wide, c, a) {
        const spot = (k) => p.clone().addScaledVector(eye.right, r * Math.cos(k)).addScaledVector(eye.up, r * Math.sin(k));
        for (let s = 0; s < 28; s++) pen.line(spot((s / 28) * 2 * Math.PI), spot(((s + 1.1) / 28) * 2 * Math.PI), wide, c, a);
      },
      // A small round patch lying flat, made of four slices.
      disc(x, y, z, r, c, a) {
        if (n + 16 > most * 4 || a <= 0) return;
        for (let q = 0; q < 4; q++) for (const k of [q, q + 1]) { const turn = (k / 4 - 0.5) * Math.PI, w = r * Math.cos(turn), d = r * Math.sin(turn); put(x - w, y, z + d, c, a); put(x + w, y, z + d, c, a); }
      },
      send() { geometry.setDrawRange(0, (n / 4) * 6); at.needsUpdate = ink.needsUpdate = true; },
    };
    return pen;
  }
  const under = sheet(14000, 0), above = sheet(3000, 2);

  // ---- The 273 points ----
  const points = new InstancedMesh(new SphereGeometry(1, 20, 14), new ShaderMaterial({
    transparent: true,
    uniforms: { round: { value: 0 } },
    vertexShader: `
      attribute vec4 tint; varying vec3 shade; varying vec3 side;
      void main() { shade = tint.rgb; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); gl_Position.z -= tint.w * 0.3 * gl_Position.w; side = normalize(mat3(viewMatrix) * normal); }`,
    fragmentShader: `
      uniform float round; varying vec3 shade; varying vec3 side;
      void main() { float light = 0.74 + 0.34 * max(dot(side, normalize(vec3(-0.35, 0.65, 0.7))), 0.0); float rim = mix(0.62, 1.0, smoothstep(0.3, 0.55, side.z)); gl_FragColor = vec4(shade * mix(1.0, light, round) * rim, 1.0);
        #include <colorspace_fragment>
      }`,
  }), N);
  const tint = new InstancedBufferAttribute(new Float32Array(N * 4), 4);
  points.geometry.setAttribute("tint", tint);
  points.frustumCulled = false;
  points.renderOrder = 1;
  scene.add(points);
  const spots = range(N, () => new Vector3()), matrix = new Matrix4(), shade = new Color();

  // ---- What the time says ----
  // The filter runs, one frame is described, the same is done for every frame,
  // three matches are shown, the graph follows, and the iterations tick by.
  const swept = (i) => 10.6 + (2.4 * i) / N;
  const matchAt = (n) => 14.7 + n * 1;
  const iteration = (t) => {
// Little changes after iteration 28, so the last ones pass quickly.
    const m = t < 28 ? mix(FIRST, 28, clamp((t - 23.5) / 4.5) ** 1.25) : mix(28, LAST, clamp((t - 28) / 0.8)), a = Math.floor(m);
    return a + ease((m - a) * 1.4);
  };
  const back = (i) => 33.8 + 1.1 * along(i);
  // The part of the clip in view. It closes in on one boundary and opens again.
  const lens = (t) => {
    const k = Math.min(over(t, 37.3, 38.5), 1 - over(t, 40.7, 41.8)), wide = 0.13 ** k;
    return { from: clamp(cutAt(proof) - wide / 2, 0, 1 - wide) * (k > 0 ? 1 : 0), wide, k };
  };
  let part = lens(0);
  const across = (k) => place.left + (place.wide * (k - part.from)) / part.wide;
  const lane = (g) => place.lanes - g * place.step;

  // ---- Drawing ----
  // An outline made ahead of time, for the recording and the noise.
  function outline(n, y, tall, [color, inner], alpha, upTo = 1) {
    const last = Math.min(Math.floor(C * upTo), C), list = waves[n];
    for (const core of [false, true]) {
      let was = null;
      for (let c = 0; c < last; c++) {
        const [a, b] = core ? [-cores[n][c], cores[n][c]] : [list[c * 2], Math.max(list[c * 2 + 1], list[c * 2] + 1)];
        const now = [place.left + (place.wide * (c + 0.5)) / C, y + (a / 127) * tall, y + (b / 127) * tall];
        if (was) under.strip(...was, ...now, core ? inner : color, alpha);
        was = now;
      }
    }
  }
  // The cleaned speech, read from its samples, so it stays sharp when the view closes in.
  const LOUD = Math.max(...waves[1].map(Math.abs)) / 127;
  function speech(y, tall, tone, alpha, upTo = 1) {
    const bins = Math.min(Math.round(place.wide * 1.5), 1600), size = samples.length;
    let was = null, core = null;
    for (let b = 0; b < bins * upTo; b++) {
      const k = part.from + (part.wide * (b + 0.5)) / bins, a = Math.floor((part.from + (part.wide * b) / bins) * size), z = Math.max(Math.ceil((part.from + (part.wide * (b + 1)) / bins) * size), a + 2);
      let low = 127, high = -127;
      for (let s = a; s < z && s < size; s++) { if (samples[s] < low) low = samples[s]; if (samples[s] > high) high = samples[s]; }
      const now = [place.left + (place.wide * (b + 0.5)) / bins, y + (low / 127) * tall - 0.5, y + (high / 127) * tall + 0.5];
      // The average loudness needs at least 15 ms of sound, also up close.
      const from = Math.max(Math.min(a, ((a + z) >> 1) - 120), 0), to = Math.min(Math.max(z, from + 240), size);
      const loud = Math.sqrt((power[to] - power[from]) / (to - from)), mid = [now[0], y + (Math.max(-loud, low) / 127) * tall, y + (Math.min(loud, high) / 127) * tall], [color, inner] = tone(k);
      if (was) under.strip(...was, ...now, color, alpha);
      if (core) under.strip(...core, ...mid, inner, alpha);
      was = now;
      core = mid;
    }
  }
  // The box around one frame on the wave.
  function mark(i, { y, tall }, color, alpha) {
    const x = across(along(i)), half = Math.max((place.wide * LONG) / part.wide, 7) / 2;
    above.box(x - half, y - tall, x + half, y + tall, TONES[raw[self]], alpha * 0.6);
    above.frame(x - half, y - tall, x + half, y + tall, 4, WHITE, alpha);
    above.frame(x - half, y - tall, x + half, y + tall, 1.5, color, alpha);
  }
  // The sound of one frame, enlarged.
  function trace(i, y, tall, color, alpha, grown = 1, inset = 6) {
    const at = Math.round(i) * 160, part = samples.subarray(at, at + 400), top = Math.max(...part.map(Math.abs), 1), { x, wide } = place.panel;
    for (let s = 2; s < 400 * grown; s += 2) above.flat(x + inset + ((wide - inset - 6) * (s - 2)) / 400, y + (part[s - 2] / top) * tall, x + inset + ((wide - inset - 6) * s) / 400, y + ((part[s] ?? 0) / top) * tall, 1.6, color, alpha);
  }
  const barAt = (r) => { const upper = r < data.mfcc, group = upper ? place.mfcc : place.lpc, n = upper ? r : r - data.mfcc, step = group.wide / (upper ? data.mfcc : data.lpc); return [group.x + step * n + step * 0.14, step * 0.72]; };
  const level = (i, r) => clamp(features[Math.round(i) * ROWS + r] / 127 * 1.25, -1, 1) * place.bars.tall;

  function draw(t) {
    under.clear();
    above.clear();
    part = lens(t);
    const { clean, small, bars, panel } = place;

    // Clean. One recording comes apart into speech and noise.
    if (t < 6) {
      const up = over(t, 1.1, 1.8), gone = 1 - over(t, 5.2, 5.6), scan = clamp((t - 2) / 2.2);
      outline(0, mix(0, clean[0], up), mix(H * 0.36, place.loud, up), MIXED, gone);
      outline(2, clean[2], place.loud, NOISE, gone, scan);
      if (scan > 0 && scan < 1) above.flat(across(scan), clean[0] + place.loud, across(scan), clean[2] - place.loud, 1.5, BLACK, 1);
      const move = over(t, 5.2, 6);
      if (t < 6) speech(mix(clean[1], small.y, move), mix(place.loud * LOUD, small.tall, move), () => speechTone, 1, scan);
    }

    const scale = during(t, 1.8, 5.6);
    if (scale > 0) {
      above.flat(place.left, place.floor, place.left + place.wide, place.floor, 1, GREY, scale);
      seconds.forEach((n) => above.flat(across(n / data.seconds), place.floor, across(n / data.seconds), place.floor - 5, 1, INK, scale));
    }

    // Describe and connect. The speech stays at the top.
    const wave = 1 - over(t, 21, 21.6);
    if (t >= 6 && wave > 0) speech(small.y, small.tall, () => speechTone, wave);
    const spread = over(t, 17.8, 18.5), work = Math.min(over(t, 6.9, 7.4), 1 - over(t, 17.7, 18.1));
    const sweeping = t > 10.6 && t < 13.1, now = sweeping ? clamp((t - 10.6) / 2.4) * (N - 1) : self;
    const pair = matches.findIndex((_, n) => t >= matchAt(n) && t < matchAt(n) + 1), other = pair < 0 ? (t >= matchAt(2) ? partner(matches[2]) : null) : partner(matches[pair]);
    const paired = other === null ? 0 : pair < 0 ? 1 : over(t, matchAt(pair), matchAt(pair) + 0.3);
    if (t > 6.1 && t < 21) {
      mark(now, small, BLACK, Math.min(over(t, 6.1, 6.5), wave));
      if (other !== null) matches.forEach((l, n) => mark(partner(l), small, BLACK, over(t, matchAt(n), matchAt(n) + 0.3)));
    }
    if (work > 0) {
      const x = across(along(now)), half = Math.max(place.wide * LONG, 7) / 2, down = over(t, 6.6, 7.2), low = small.y - small.tall;
      if (other === null && !sweeping) {
        above.flat(x - half, low, mix(x - half, panel.x, down), mix(low, panel.top, down), 1, GREY, work);
        above.flat(x + half, low, mix(x + half, panel.x + panel.wide, down), mix(low, panel.top, down), 1, GREY, work);
      }
      above.frame(panel.x, panel.low, panel.x + panel.wide, panel.top, 1, GREY, work);
      const split = other === null ? 0 : over(t, 14.2, 14.7), full = panel.top - panel.low, mid = (panel.top + panel.low) / 2;
      const apart = over(t, 14.2, 14.7), inset = place.low ? mix(6, 78, apart) : 6;
      trace(now, mix(mid, mid + full * 0.17, apart), full * mix(0.38, 0.13, apart), DEEP, work, over(t, 6.9, 7.6), inset);
      if (split > 0) trace(other, mid - full * 0.31, full * 0.13, BLACK, work * paired, 1, inset);
      // The 25 values, and the black marks of the frame it is compared with.
      const ready = Math.min(over(t, 7.7, 8), work);
      [place.mfcc, place.lpc].forEach((g) => above.flat(g.x, bars.y, g.x + g.wide, bars.y, 1, GREY, ready));
      for (let r = 0; r < ROWS; r++) {
        const [x0, w] = barAt(r), h = level(now, r) * over(t, 7.8 + r * 0.03, 8.2 + r * 0.03);
        above.box(x0, bars.y, x0 + w, bars.y + h, LEAD, work);
        above.frame(x0, bars.y, x0 + w, bars.y + h, 1, DEEP, work * ready);
        if (other !== null) { const m = bars.y + level(other, r); above.flat(x0 - 1, m, x0 + w + 1, m, 2.25, BLACK, work * paired); }
        // A copy of every value travels into the point.
        const go = over(t, 9.3 + r * 0.012, 9.9 + r * 0.012);
        if (go > 0 && go < 1) {
          const [px, py] = [across(along(self)), dotAt(self, 0)];
          above.box(mix(x0, px - 1, go), mix(bars.y, py - 1, go), mix(x0 + w, px + 1, go), mix(bars.y + h, py + 1, go), LEAD, 1);
        }
      }
    }

    // The points, from their place in time into the space and back.
    const m = iteration(t), a = Math.min(Math.floor(m), LAST - 1), k = m - a, colored = over(t, 30, 30.6), size = place.size;
    const inside = Math.min(over(t, 21.2, 22.4), 1 - over(t, 33.4, 34.4)), settle = over(t, 35.9, 36.6);
    for (let i = 0; i < N; i++) {
      const p = spots[i], into = over(t, 21.2 + 0.3 * along(i), 22.4 + 0.3 * along(i)), home = over(t, back(i), back(i) + 0.8), x = across(along(i));
      p.set(x, dotAt(i, spread), 0);
      if (into > 0) {
        const s = range(3, (c) => mix(spaced[a][i * 3 + c], spaced[a + 1][i * 3 + c], k) * place.box[c] * size);
        p.set(mix(p.x, s[0], into), mix(p.y, s[1], into), mix(p.z, s[2], into));
      }
      const row = mix(raw[i], voted[i], settle);
      if (home > 0) p.set(mix(p.x, x, home), mix(p.y, lane(row), home), mix(p.z, 0, home));
      const found = matches.findIndex((l) => partner(l) === i), mine = i === self;
      const lead = Math.max(mine ? over(t, 9.8, 10.1) : 0, found >= 0 ? over(t, matchAt(found) + 0.4, matchAt(found) + 0.7) : 0) * (1 - over(t, 30, 30.6));
      const shown = mine ? over(t, 9.75, 10.1) : over(t, swept(i), swept(i) + 0.2);
      const flat = mix(place.dot, Math.min((place.wide * 0.0036 * 0.44) / part.wide, 7), part.k);
      const r = Math.max(mix(flat, place.ball, inside) * (1 + (inside > 0.5 ? 0.35 : 0.9) * lead) * shown, 1e-4);
      points.setMatrixAt(i, matrix.makeScale(r, r, r).setPosition(p.x, p.y, p.z + lead * 3));
      shade.copy(WAITING).lerp(TONES[raw[i]], colored).lerp(TONES[voted[i]], settle).lerp(LEAD, lead);
      tint.setXYZW(i, shade.r, shade.g, shade.b, lead);
    }
    points.instanceMatrix.needsUpdate = tint.needsUpdate = true;
    points.visible = t > 9.7;
    points.material.uniforms.round.value = inside;
    const ringed = Math.min(over(t, 9.9, 10.2), 1 - over(t, 30, 30.6));
    if (ringed > 0) above.ring(spots[self], mix(place.dot, place.ball, inside) * mix(1.9, 1.35, inside) + 3.5, 1.75, BLACK, ringed);

    // Links. An arc over time, and a straight tie in the space.
    const curve = 1 - over(t, 21.2, 22.4), hold = 1 - over(t, 29.2, 29.8);
    const link = ([i, j], grown, wide, color, alpha) => {
      if (grown <= 0 || alpha <= 0) return;
      const [p, q] = j === self ? [spots[j], spots[i]] : [spots[i], spots[j]], bow = (heights[i] + heights[j] > 1.1 ? 1 : -0.4) * curve * Math.min(Math.abs(q.x - p.x) * 0.3, mix(place.arc, place.wideArc, spread));
      const at = (s) => new Vector3(mix(p.x, q.x, s), mix(p.y, q.y, s) + 4 * s * (1 - s) * bow, mix(p.z, q.z, s));
      const parts = curve > 0 ? 26 : 1;
      for (let s = 0; s < parts; s++) under.line(at((s / parts) * grown), at(((s + 1) / parts) * grown), wide, color, alpha);
    };
    if (t > matchAt(0) && hold > 0) {
      others.forEach((l, n) => link(l, clamp((t - 18.6) / 1.1 * 1.6 - (n / others.length) * 0.6), 1, GREY, mix(0.7, 0.45, 1 - curve) * hold));
      matches.forEach((l, n) => link(l, over(t, matchAt(n) + 0.2, matchAt(n) + 0.7), mix(2.25, 1.75, 1 - curve), DEEP, hold));
    }

    // The space. A grid on the three far walls, and one named edge for every axis.
    const room = Math.min(over(t, 21.7, 22.5), 1 - over(t, 32.6, 33.2));
    if (room > 0) {
      const half = place.box.map((b) => b * size), far = eye.out.toArray().map((v) => (v > 0 ? -1 : 1)), spot = (v) => new Vector3(...v.map((c, n) => c * half[n]));
      for (let w = 0; w < 3; w++) {
        const [b, c] = [0, 1, 2].filter((n) => n !== w);
        for (const [d, e] of [[b, c], [c, b]]) for (let s = -2; s <= 2; s++) {
          const from = [0, 0, 0], to = [0, 0, 0];
          from[w] = to[w] = far[w];
          from[d] = to[d] = s / 2;
          from[e] = -1;
          to[e] = 1;
          under.line(spot(from), spot(to), 1, PALE, room * (Math.abs(s) === 2 ? 1 : 0.7));
        }
      }
      // Every point has a soft shadow on the floor, straight below it.
      if (far[1] < 0) spots.forEach((p) => under.disc(p.x, -half[1], p.z, place.ball * 0.9, GREY, room * inside * 0.28));
      place.edges = axisEdges(far, spot);
      place.edges.forEach(([p, q]) => under.line(p, q, 1.75, INK, room));
    }

    // Return. The wave takes the colour of each point that lands.
    if (t > 33.2) {
      const landed = (k) => (t - 33.8 - 1.1 * k) / 0.8 > 0.9;
      speech(place.wave.y, place.wave.tall, (k) => (landed(k) ? groupTone[voteAt(k)] : REST_WAVE), over(t, 33.2, 33.8));
      const low = lane(2) - 7;
      turns.forEach((i, n) => {
        const first = i === proof, grown = first ? over(t, 38.7, 39.4) : over(t, 41.9 + n * 0.09, 42.3 + n * 0.09), x = across(cutAt(i));
        if (grown > 0) { above.flat(x, low, x, mix(low, place.top, grown), 5, WHITE, 1); above.flat(x, low, x, mix(low, place.top, grown), 1.75, BLACK, 1); }
      });
      if (part.k > 0.9) [proof - 1, proof].forEach((i) => above.ring(spots[i], place.slim ? 6.5 : 10, 1.75, BLACK, during(t, 38.4, 40.8)));
      strays.forEach((i) => above.ring(spots[i], 7, 1.75, BLACK, during(t, 35.3, 37.2)));
    }
    under.send();
    above.send();
  }
  // The edges to name are the ones on the outline of the box, below and to the left.
  function axisEdges(far, spot) {
    return [[[-1, far[1], -far[2]], [1, far[1], -far[2]]], [[far[0], -1, -far[2]], [far[0], 1, -far[2]]], [[-far[0], far[1], -1], [-far[0], far[1], 1]]].map(([a, b]) => [spot(a), spot(b)]);
  }
  const dotAt = (i, spread) => mix(place.row.y + heights[i] * place.row.tall, place.tallRow.y + heights[i] * place.tallRow.tall, spread);

  // ---- Labels ----
  function label(html, at, alpha, kind = "") {
    const el = document.createElement("p");
    el.className = `scene-label ${kind}`;
    if (typeof html === "string") el.innerHTML = html;
    layer.append(el);
    return { el, html, at, alpha, text: null, w: 0, h: 0 };
  }
  // A point, and which side of it the label takes.
  const flat = (x, y, side = 0, down = 0) => [new Vector3(x, y, 0), side, down];
  const foot = () => "foot";
  const above2d = (x, y) => () => flat(x(), y(), 1, -1);
  // The middle of an edge, on the side away from the middle of the box.
  const beside = (k) => {
    const [p, q] = place.edges[k], mid = p.clone().add(q).multiplyScalar(0.5), on = mid.clone().project(camera), centre = new Vector3().project(camera);
    if (k === 1) return [p.y > q.y ? p : q, place.low ? -0.6 : 0.45, place.low ? 0 : -1];
    const x = (on.x - centre.x) * W, y = (centre.y - on.y) * H, far = Math.hypot(x, y) || 1;
    return [mid, (x / far) * 0.95, (y / far) * 0.6 + 0.6, [p, q]];
  };
  // A group's name stands above its points as they are seen now.
  const crown = (g) => {
    const middle = new Vector3(), one = new Vector3();
    // The first group is a thin line that ends near the second, so its name stands to its left.
    if (g === 0) return [spots[self], -1.25, 0];
    let top = -Infinity, count = 0, x = 0;
    for (let i = 0; i < N; i++) if (raw[i] === g) { one.copy(spots[i]).project(camera); x += one.x; count++; if (one.y > top) top = one.y; }
    return [middle.set(x / count, top + (place.ball * 2.6) / H, one.z).unproject(camera), g === 1 && place.slim ? 0.66 : 0, -1];
  };
  // The name of a frame, above its sound, or beside it on a low stage.
  const name = (n) => {
    const { x, top, low } = place.panel, tall = top - low;
    return place.low ? flat(x, top - tall * (0.33 + n * 0.48), 1, 0) : flat(x, top - (tall * n) / 2 + 1, 1, 1);
  };
  const words = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
  const residual = (m) => {
    const top = Math.max(...data.errors.slice(FIRST - 1)), at = (n) => [4 + ((n - FIRST) / (LAST - FIRST)) * 112, 36 - (data.errors[n - 1] / top) * 32];
    const line = range(LAST - FIRST + 1, (n) => at(n + FIRST).map((v) => v.toFixed(1)).join(" ")), low = Math.floor(m), next = Math.min(low + 1, LAST);
    const [x, y] = [0, 1].map((c) => mix(at(low)[c], at(next)[c], m - low).toFixed(1));
    return `<svg viewBox="0 0 120 40" width="120" height="40"><path class="error-base" d="M4 36H116"/><path class="error-line" d="M${line.join("L")}"/><circle cx="${x}" cy="${y}" r="4"/></svg><span>Eigenvector residual</span>`;
  };
  const labels = [
    ...["Speech with noise", "Speech kept", "Noise removed"].map((name, n) => label(name, above2d(() => place.left - 6, () => (n ? place.clean[n] + place.loud : mix(H / 2 - 26, place.clean[0] + place.loud, over(clock(time), 1.1, 1.8)))), (t) => (n ? during(t, 2.1, 5.6) : 1 - over(t, 5.2, 5.6)), "is-strong")),
    ...data.snr.map((v, n) => label(`${v} dB SNR`, () => flat(place.left + place.wide + 6, n ? place.clean[1] + place.loud : mix(H / 2 - 26, place.clean[0] + place.loud, over(clock(time), 1.1, 1.8)), -1, -1), (t) => (n ? during(t, 4.1, 5.6) : 1 - over(t, 5.2, 5.6)), "is-side")),
    ...seconds.map((n) => label(`${n} s`, () => flat(across(n / data.seconds), place.floor - 3, n ? 0 : 0.6, 1), (t) => during(t, 1.8, 5.6), "is-quiet")),
    label(() => (place.slim ? "One frame" : "One 25 ms frame"), above2d(() => place.panel.x - 6, () => place.panel.top), (t) => during(t, 7, 14.4), "is-side"),
    label(() => (place.slim ? "Two frames" : "Two frames, far apart"), above2d(() => place.panel.x - 6, () => place.panel.top), (t) => during(t, 14.7, 18), "is-side"),
    label(`${data.mfcc} MFCC`, above2d(() => place.mfcc.x - 6, () => place.panel.top), (t) => during(t, 7.6, 18), "is-side"),
    label(`${data.lpc} LPC`, above2d(() => place.lpc.x - 6, () => place.panel.top), (t) => during(t, 7.9, 18), "is-side"),
    label(`Frame ${self + 1}`, () => name(0), (t) => during(t, 14.7, 18), "is-side is-first"),
    label((t) => `Frame ${partner(matches[clamp(Math.floor(t - matchAt(0)), 0, 2)]) + 1}`, () => name(1), (t) => during(t, 14.7, 18), "is-side"),
    label("One frame becomes one point", foot, (t) => during(t, 9.4, 10.9)),
    label(`${N} frames, one point each`, foot, (t) => during(t, 11, 14.6)),
    label(() => (W < 300 ? "Among its closest matches" : "Among its closest matches, so a link"), foot, (t) => during(t, 14.9, 18.2)),
    label(() => `Height shows the${W < 300 || (place.low && W < 600) ? "<br>" : " "}first principal component`, () => (place.note ? flat(place.left - 6, mix(place.panel.low, place.small.y - place.small.tall, over(clock(time), 17.8, 18.5)) - 4, 1, 1) : "beside"), (t) => during(t, 10.2, 21), "is-quiet"),
    label(`${data.links.length} of ${data.ties.toLocaleString("en")} links shown`, foot, (t) => during(t, 18.8, 21.3)),
    label((t) => `Lanczos iteration <b>${Math.round(iteration(t))}</b>`, foot, (t) => during(t, 22, 32.9), "is-count"),
    label((t) => residual(iteration(t)), () => "corner", (t) => during(t, 22.4, W < 300 ? 30.4 : 32.9), "is-side is-error"),
    ...range(3, (k) => label(`Eigenvector ${k + 2}`, () => beside(k), (t) => during(t, 22.2, 32.9), "is-side")),
    label(() => `Frame ${self + 1}${W < 300 ? "" : " and its matches"}`, () => "start", (t) => during(t, 22.2, 30.2), "is-side is-first"),
    ...range(3, (g) => label(() => `Group ${g + 1}${place.slim || place.low ? "" : `<small>${raw.filter((v) => v === g).length} frames</small>`}`, () => crown(g), (t) => during(t, 30.5, 32.9), "is-strong")),
    label(range(3, (g) => `<span class="tone-${g}">Group ${g + 1}</span>`).join(""), foot, (t) => over(t, 34, 34.4), "is-side is-key"),
    label(`${words[strays.length]} stray frames join their neighbors`, () => flat(0, H / 2 - 1, 0, 1), (t) => during(t, 35.2, 37.3), "is-side"),
    label(`New group at ${(cutAt(proof) * data.seconds).toFixed(2)} s, no pause`, () => flat(across(cutAt(proof)), place.top, 0, -1), (t) => during(t, 39.2, 41), "is-strong"),
    label(`${words[turns.length]} candidate boundaries`, () => flat(0, H / 2 - 1, 0, 1), (t) => over(t, 42.7, 43.1), "is-strong"),
  ];

  // How far down an edge reaches between two sides of a label.
  const lowest = (edge, x0, x1) => {
    const [[ax, ay], [bx, by]] = edge.map((p) => { const on = p.clone().project(camera); return [((on.x + 1) / 2) * W, ((1 - on.y) / 2) * H]; });
    return Math.max(...[x0, x1].map((x) => mix(ay, by, clamp((x - ax) / (bx - ax || 1)))));
  };
  function write(t) {
    const taken = [], home = !view.turn && !view.tilt && view.zoom === 1;
    labels.forEach((l) => {
      const alpha = l.alpha(t);
      l.el.style.visibility = alpha > 0.02 ? "visible" : "hidden";
      if (alpha <= 0.02) return;
      if (typeof l.html === "function") { const text = l.html(t); if (text !== l.text) { l.el.innerHTML = l.text = text; l.w = 0; } }
      if (!l.w) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
      const spot = l.at(), edge = Array.isArray(spot) && spot[3];
      let x, y;
      if (spot === "foot") { x = l.w / 2; y = H - 22; }
      else if (spot === "beside") { x = W - 52 - l.w / 2; y = H - 22; }
      else if (spot === "start") { x = l.w / 2; y = l.h / 2 + 2; }
      else if (spot === "corner") { x = W - l.w / 2; y = l.h / 2; }
      else {
        const on = spot[0].clone().project(camera);
        x = ((on.x + 1) / 2) * W + spot[1] * (l.w / 2 + 6);
        y = ((1 - on.y) / 2) * H + spot[2] * (l.h / 2 + 4);
      }
      if (view.zoom < 1.05) { x = clamp(x, l.w / 2, W - l.w / 2); if (edge) y = Math.max(y, lowest(edge, x - l.w / 2, x + l.w / 2) + l.h / 2 + 2); y = clamp(y, l.h / 2, H - l.h / 2); }
      const box = [x - l.w / 2, y - l.h / 2, x + l.w / 2, y + l.h / 2];
      const met = (explore || !home) && taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
      if (met) l.el.style.visibility = "hidden";
      else taken.push(box);
      l.el.style.opacity = alpha;
      l.el.style.transform = `translate(${(x - l.w / 2).toFixed(1)}px, ${(y - l.h / 2).toFixed(1)}px)`;
    });
  }

  // ---- The camera faces the flat steps and turns only for the space ----
  const view = { ...HOME }, goal = { ...HOME };
  function look(turn, tilt, x, y, zoom) {
    eye = facing(turn, tilt);
    near = zoom;
    const at = new Vector3().addScaledVector(eye.right, x).addScaledVector(eye.up, y);
    camera.position.copy(at).addScaledVector(eye.out, H / 2 / Math.tan((FOV * Math.PI) / 360) / zoom);
    camera.up.copy(eye.up);
    camera.lookAt(at);
    camera.updateMatrixWorld();
  }
  function aim(t) {
    const k = Math.min(over(t, 21.2, 22.6), 1 - over(t, 32.8, 33.7)), { turn, tilt } = place.pose;
    look(mix(turn + SWING, turn, over(t, 23.5, 30)) * k + view.turn, tilt * k + view.tilt, -view.x, place.sink * k + view.y, view.zoom);
  }
  function show() {
    const t = clock(time);
    aim(t);
    draw(t);
    renderer.render(scene, camera);
    write(t);
    steps.show(STARTS.reduce((n, s, i) => (time >= s ? i : n), 0));
    steps.reveal(time > ANSWER);
  }

  // ---- Time ----
  let frame = null, last = 0, playing = false, visible = false, started = false, explore = false;
  let rate = 1; // seconds of film passed in one second on the way to or from the space
  let from = null, travel = null; // where the film was when the cube was pressed, and where it is heading
  const ended = () => time >= TOTAL;
  function run(now) {
    frame = null;
    const gap = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (travel !== null) {
      const way = travel - time, pace = gap * rate;
      time = calm || Math.abs(way) <= pace ? travel : time + Math.sign(way) * pace;
      if (time === travel) { travel = null; setPlaying(false); }
    } else if (playing) {
      time = Math.min(time + gap, explore ? SPACE : TOTAL);
      if (ended() || (explore && time === SPACE)) setPlaying(false);
    }
    let moving = false;
    const pull = calm ? 1 : 1 - Math.exp(-gap * 9);
    Object.keys(HOME).forEach((name) => {
      const left = goal[name] - view[name];
      if (Math.abs(left) < (name === "zoom" ? 0.001 : 0.05)) view[name] = goal[name];
      else { view[name] += left * pull; moving = true; }
    });
    show();
    if (visible && (playing || moving || travel !== null)) frame = requestAnimationFrame(run);
  }
  function wake() {
    if (frame !== null) return;
    last = performance.now();
    frame = requestAnimationFrame(run);
  }
  function setPlaying(on) {
    playing = on;
    steps.button(on ? "pause" : ended() ? "again" : "play");
    wake();
  }
  function stop(at) {
    from = travel = null;
    close();
    time = at;
    setPlaying(false);
  }
  steps.ticks.forEach((tick, i) => tick.addEventListener("click", () => stop(REST[i])));
  toggle.addEventListener("click", () => {
    if (calm) { stop(ended() ? REST[0] : REST.find((r) => r > time + 0.01)); return; }
    if (playing) { setPlaying(false); return; }
    const at = ended() ? 0 : time;
    stop(at);
    setPlaying(true);
  });

  // ---- The cube opens the embedding, the one step where depth has a meaning ----
  function settle() {
    const whole = Math.round(view.turn / 360) * 360;
    view.turn -= whole;
    Object.assign(goal, HOME);
  }
  function close() {
    explore = false;
    cube.setAttribute("aria-pressed", false);
    stage.classList.remove("is-open");
    stage.tabIndex = -1;
    if (document.activeElement === reset) cube.focus({ preventScroll: true });
    reset.hidden = true;
    fingers.clear();
    settle();
  }
  function open() {
    explore = true;
    cube.setAttribute("aria-pressed", true);
    stage.classList.add("is-open");
    stage.tabIndex = 0;
    reset.hidden = false;
    if (time < STARTS[3] || time > SPACE) {
      from = time;
      playing = false;
      if (time < STARTS[3]) time = STARTS[3];
      head(SPACE);
    }
    wake();
  }
  function head(to) {
    travel = to;
    rate = Math.max(6, Math.abs(to - time) / 3);
  }
  // Leaving puts the film back on the picture it was opened from.
  function leave() {
    if (!explore) return;
    close();
    if (from !== null) {
      if (from > SPACE) head(from);
      else { travel = null; time = from; }
      from = null;
      setPlaying(false);
    }
    wake();
  }
  function turnBy(dx, dy) {
    goal.turn -= dx * 0.4;
    goal.tilt = clamp(goal.tilt + dy * 0.3, -85 - place.pose.tilt, 85 - place.pose.tilt);
    wake();
  }
  function moveBy(dx, dy) {
    goal.x = clamp(goal.x + dx / goal.zoom, -W / 2, W / 2);
    goal.y = clamp(goal.y + dy / goal.zoom, -H / 2, H / 2);
    wake();
  }
  function zoomBy(by, x = W / 2, y = H / 2) {
    const before = goal.zoom;
    goal.zoom = clamp(before * by, 0.6, 12);
    const k = 1 / before - 1 / goal.zoom;
    goal.x = clamp(goal.x - (x - W / 2) * k, -W / 2, W / 2);
    goal.y = clamp(goal.y - (y - H / 2) * k, -H / 2, H / 2);
    wake();
  }
  cube.addEventListener("click", () => (explore ? leave() : open()));
  reset.addEventListener("click", leave);
  document.addEventListener("pointerdown", (e) => { if (!root.contains(e.target)) leave(); });

  const fingers = new Map();
  const spot = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  let sideways = false;
  stage.addEventListener("pointerdown", (e) => {
    if (!explore) return;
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
    const act = { ArrowLeft: () => turnBy(-30, 0), ArrowRight: () => turnBy(30, 0), ArrowUp: () => turnBy(0, -24), ArrowDown: () => turnBy(0, 24), "+": () => zoomBy(1.25), "=": () => zoomBy(1.25), "-": () => zoomBy(0.8), Escape: leave }[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  });

  // ---- Fitting the page ----
  // The largest box that stays inside the stage from every angle the film uses, and how far its picture sits from the middle.
  function fit(box, pose, wide, tall) {
    let a = 10, b = H * 0.7, sink = 0;
    for (let n = 0; n < 16; n++) {
      const size = (a + b) / 2;
      const seen = [pose.turn, pose.turn + SWING].flatMap((turn) => {
        look(turn, pose.tilt, 0, 0, 1);
        return range(8, (c) => new Vector3(...box.map((v, k) => (c >> k & 1 ? v : -v) * size)).project(camera));
      });
      const [low, high] = [Math.min(...seen.map((p) => p.y)), Math.max(...seen.map((p) => p.y))];
      if (seen.every((p) => Math.abs(p.x) * W <= wide) && ((high - low) / 2) * H <= tall) { a = size; sink = ((high + low) / 4) * H; } else b = size;
    }
    return [a, sink];
  }
  function layout() {
    W = stage.clientWidth || 1;
    H = stage.clientHeight || 1;
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    const slim = W < 480, low = H < 320, top = H / 2, room = H - 42, floor = top - room, left = -W / 2 + 6, wide = W - 12;
    const third = room / 3, loud = (third - 24) / 2;
    const small = { tall: room * 0.115, y: top - 4 - room * 0.115 }, under = small.y - small.tall;
    const panelTop = under - room * 0.05 - 20, panelTall = room * (low ? 0.26 : 0.29), gap = slim ? 12 : 26;
    const panel = { x: left, wide: wide * (slim ? 0.27 : 0.29), top: panelTop, low: panelTop - panelTall };
    const step = (wide - panel.wide - gap * 2) / ROWS, rest = panel.low - floor, whole = under - floor;
    const pose = POSES[W / H < 1.1 ? "tall" : "wide"], lanes = low ? 9 : 13, note = low || W >= 600 ? 0 : W < 300 ? 40 : 22;
    place = {
      slim, low, note, floor: floor + 6, left, wide, panel, pose, box: pose.box, loud,
      clean: range(3, (n) => top - n * third - 22 - loud), small,
      mfcc: { x: panel.x + panel.wide + gap, wide: step * data.mfcc }, lpc: { x: panel.x + panel.wide + gap * 2 + step * data.mfcc, wide: step * data.lpc },
      bars: { y: (panel.top + panel.low) / 2, tall: panelTall / 2 - 1 },
      row: { y: floor + 10, tall: (rest - note) * 0.52 }, arc: (rest - note) * 0.36,
      tallRow: { y: floor + whole * 0.12, tall: (whole - note) * 0.5 }, wideArc: (whole - note) * 0.36,
      step: lanes, lanes: floor + 8 + lanes * 2, top: top - 27,
      dot: slim || low ? 2.3 : 3, ball: low ? 4 : slim ? 5 : 6.5, edges: [],
    };
    const base = place.lanes + lanes, head = slim ? 44 : 14, foot = 46;
    place.wave = { tall: (place.top - base) / 2, y: (place.top + base) / 2 };
    const [size, sink] = fit(pose.box, pose, W - (slim ? 10 : 70), H - head - foot);
    place.size = size;
    place.sink = sink + (head - foot) / 2;
    labels.forEach((l) => { l.w = 0; });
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
