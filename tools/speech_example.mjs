// Makes the data behind the film on the speech segmentation page.
// Run with: node tools/speech_example.mjs
//
// A synthetic clip of continuous speech, built from three kinds of sound with
// no pause between them, gets noise added and is then taken through the steps
// the paper describes. Wiener filter, MFCC and LPC, Gaussian similarity,
// normalised Laplacian, Lanczos, k-means, and a vote over neighbouring frames.
// The sounds are never given to any of these steps, only used to check them.
import { writeFileSync } from "node:fs";

const RATE = 16000, WINDOW = 400, HOP = 160, FRAMES = 273, FFT = 512;
const LENGTH = (FRAMES - 1) * HOP + WINDOW;
const SNR = 3, MFCC = 13, LPC = 12, NEIGHBOURS = 12, GROUPS = 3, ITERATIONS = 40, VOTE = 7, LINKS = 90;

let seed = 2026;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const power = (a) => dot(a, a) / a.length;

// ---- The clip ----
// Formants, voicing and level of each sound, and how long it lasts in seconds.
const SOUNDS = {
  a: { kind: "vowel", formants: [730, 1150, 2440], widths: [80, 100, 140], voice: 1, hiss: 0, level: 1 },
  m: { kind: "nasal", formants: [260, 1200, 2300], widths: [60, 300, 350], voice: 1, hiss: 0, level: 0.6 },
  s: { kind: "hiss", formants: [260, 1200, 2300], widths: [100, 300, 350], voice: 0, hiss: 1, level: 0.42 },
};
const SAID = [["m", 0.2], ["a", 0.36], ["s", 0.24], ["a", 0.34], ["m", 0.24], ["a", 0.32], ["s", 0.26], ["a", 0.3], ["m", 0.22], ["a", 0.3]];
function resonator() {
  let a = 0, b = 0;
  return (x, freq, width) => {
    const r = Math.exp((-Math.PI * width) / RATE), c = 2 * r * Math.cos((2 * Math.PI * freq) / RATE), gain = 1 - c + r * r;
    const y = gain * x + c * a - r * r * b;
    b = a;
    a = y;
    return y;
  };
}
function speak() {
  const total = SAID.reduce((s, [, d]) => s + d, 0), ends = [];
  SAID.reduce((s, [, d]) => { ends.push(((s + d) / total) * LENGTH); return s + d; }, 0);
  const kinds = [], out = [], throat = range(3, resonator), teeth = [resonator(), resonator()];
  let phase = 0, pulse = 0, slow = 0;
  const now = { formants: [...SOUNDS.m.formants], widths: [...SOUNDS.m.widths], voice: 1, hiss: 0, level: 0.6 };
  const glide = 1 - Math.exp(-1 / (0.009 * RATE)); // sounds run into each other within about 10 ms
  for (let n = 0; n < LENGTH; n++) {
    const sound = SOUNDS[SAID[ends.findIndex((e) => n < e)][0]];
    kinds.push(sound.kind);
    now.formants = now.formants.map((v, i) => v + (sound.formants[i] - v) * glide);
    now.widths = now.widths.map((v, i) => v + (sound.widths[i] - v) * glide);
    for (const key of ["voice", "hiss", "level"]) now[key] += (sound[key] - now[key]) * glide;
    phase += (128 - 26 * (n / LENGTH) + 4 * Math.sin((2 * Math.PI * 2.1 * n) / RATE)) / RATE;
    if (phase >= 1) { phase -= 1; pulse = 1; } else pulse *= 0.93;
    slow += (pulse - slow) * 0.25;
    let voiced = slow * now.voice;
    throat.forEach((r, i) => { voiced = r(voiced, now.formants[i], now.widths[i]); });
    const hissed = teeth[1](teeth[0](normal(), 5200, 1400), 6300, 1600);
    out.push(now.level * (voiced * 9 + now.hiss * hissed * 0.75));
  }
  const top = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return { clean: out.map((v) => v / top), kinds };
}

// ---- Spectra ----
function fft(re, im, back = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let size = 2; size <= n; size *= 2) {
    const angle = ((back ? 2 : -2) * Math.PI) / size;
    for (let i = 0; i < n; i += size) for (let k = 0; k < size / 2; k++) {
      const c = Math.cos(angle * k), s = Math.sin(angle * k), p = i + k, q = p + size / 2;
      const x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c;
      re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y;
    }
  }
  if (back) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
const hann = range(FFT, (i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT));
function spectrum(signal, at) {
  const re = range(FFT, (i) => (signal[at + i] ?? 0) * hann[i]), im = new Array(FFT).fill(0);
  fft(re, im);
  return { re, im };
}

// The noise level is measured on half a second of noise from before the clip.
// The gain follows equation 3 of the paper, with the speech power tracked from
// one frame to the next (the decision directed rule).
function wiener(signal, lead) {
  const step = FFT / 4, noise = new Array(FFT).fill(0), out = new Array(signal.length + 2 * FFT).fill(0), weight = [...out];
  let count = 0;
  for (let at = 0; at + FFT <= lead.length; at += step, count++) {
    const { re, im } = spectrum(lead, at);
    re.forEach((v, i) => { noise[i] += v * v + im[i] * im[i]; });
  }
  let before = null;
  for (let at = -FFT; at < signal.length; at += step) {
    const { re, im } = spectrum(signal, at);
    const kept = re.map((v, i) => {
      const n = noise[i] / count, now = (v * v + im[i] * im[i]) / n;
      const ratio = 0.94 * (before ? before[i] : 0) + 0.06 * Math.max(now - 1, 0);
      const gain = Math.max(ratio / (1 + ratio), 0.04);
      re[i] *= gain; im[i] *= gain;
      return gain * gain * now;
    });
    before = kept;
    fft(re, im, true);
    re.forEach((v, i) => { const p = at + i + FFT; if (p < out.length) { out[p] += v * hann[i]; weight[p] += hann[i] * hann[i]; } });
  }
  return range(signal.length, (i) => out[i + FFT] / Math.max(weight[i + FFT], 1e-6));
}

// ---- 13 MFCC and 12 LPC values for every frame ----
const mel = (f) => 2595 * Math.log10(1 + f / 700), hertz = (m) => 700 * (10 ** (m / 2595) - 1);
const BANDS = 26, edges = range(BANDS + 2, (i) => (hertz((mel(RATE / 2) * i) / (BANDS + 1)) * FFT) / RATE);
function describe(signal, at) {
  const wave = range(WINDOW, (i) => (signal[at + i] - 0.97 * (signal[at + i - 1] ?? 0)) * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (WINDOW - 1))));
  const re = [...wave, ...new Array(FFT - WINDOW).fill(0)], im = new Array(FFT).fill(0);
  fft(re, im);
  const bands = range(BANDS, (b) => {
    let sum = 0;
    for (let k = Math.ceil(edges[b]); k <= edges[b + 2] && k <= FFT / 2; k++) {
      const rise = (k - edges[b]) / (edges[b + 1] - edges[b]), fall = (edges[b + 2] - k) / (edges[b + 2] - edges[b + 1]);
      sum += Math.max(0, Math.min(rise, fall)) * (re[k] ** 2 + im[k] ** 2);
    }
    return Math.log(sum + 1e-6);
  });
  const mfcc = range(MFCC, (c) => bands.reduce((s, v, b) => s + v * Math.cos((Math.PI * c * (b + 0.5)) / BANDS), 0));
  const auto = range(LPC + 1, (lag) => wave.reduce((s, v, i) => s + v * (wave[i + lag] ?? 0), 0) + (lag ? 0 : 1e-6));
  let error = auto[0], lpc = [];
  for (let i = 0; i < LPC; i++) {
    const k = (auto[i + 1] - lpc.reduce((s, v, j) => s + v * auto[i - j], 0)) / error;
    lpc = [...lpc.map((v, j) => v - k * lpc[i - 1 - j]), k];
    error *= 1 - k * k;
  }
  return [...mfcc, ...lpc];
}
function standardise(rows) {
  const n = rows.length, mean = rows[0].map((_, j) => rows.reduce((s, r) => s + r[j], 0) / n);
  const spread = mean.map((m, j) => Math.sqrt(rows.reduce((s, r) => s + (r[j] - m) ** 2, 0) / n));
  return rows.map((r) => r.map((v, j) => (v - mean[j]) / spread[j]));
}

// ---- Eigenvalues of a small symmetric matrix, by Jacobi rotations ----
function eigen(matrix) {
  const n = matrix.length, a = matrix.map((r) => [...r]), v = range(n, (i) => range(n, (j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      off += a[p][q] ** 2;
      if (Math.abs(a[p][q]) < 1e-14) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = (theta < 0 ? -1 : 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = c * x - s * y; a[k][q] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = c * x - s * y; a[q][k] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = c * x - s * y; v[k][q] = s * x + c * y; }
    }
    if (off < 1e-22) break;
  }
  return range(n, (i) => ({ value: a[i][i], vector: v.map((r) => r[i]) })).sort((x, y) => x.value - y.value);
}

// ---- Gaussian similarity between each frame and its nearest neighbours ----
function graph(points) {
  const far = points.map((p) => points.map((q) => Math.sqrt(p.reduce((s, v, i) => s + (v - q[i]) ** 2, 0))));
  const near = far.map((row, i) => row.map((d, j) => [d, j]).filter(([, j]) => j !== i).sort((x, y) => x[0] - y[0]).slice(0, NEIGHBOURS));
  const sigma = near.map((n) => n[n.length - 1][0]).sort((x, y) => x - y)[Math.floor(FRAMES / 2)];
  const w = range(FRAMES, () => new Array(FRAMES).fill(0));
  near.forEach((list, i) => list.forEach(([d, j]) => { w[i][j] = w[j][i] = Math.exp(-(d * d) / (2 * sigma * sigma)); }));
  return { w, sigma };
}

// L = I - D^-1/2 W D^-1/2. Lanczos with full reorthogonalisation, and the Ritz
// vectors after every iteration. The first belongs to the eigenvalue near zero
// and only reflects how connected a frame is, so the next three are the axes.
function lanczos(w) {
  const root = w.map((r) => 1 / Math.sqrt(r.reduce((s, v) => s + v, 0)));
  const L = w.map((r, i) => r.map((v, j) => (i === j ? 1 : 0) - root[i] * v * root[j]));
  const times = (x) => L.map((r) => dot(r, x));
  let v = range(FRAMES, normal);
  v = v.map((x, _, all) => x / Math.sqrt(dot(all, all)));
  const basis = [v], alpha = [], beta = [], steps = [];
  for (let m = 1; m <= ITERATIONS; m++) {
    let next = times(basis[m - 1]);
    alpha.push(dot(next, basis[m - 1]));
    for (let pass = 0; pass < 2; pass++) basis.forEach((b) => { const k = dot(next, b); next = next.map((x, i) => x - k * b[i]); });
    const size = Math.sqrt(dot(next, next));
    const small = range(m, (i) => range(m, (j) => (i === j ? alpha[i] : Math.abs(i - j) === 1 ? beta[Math.min(i, j)] : 0)));
    const ritz = eigen(small).slice(0, 4).map(({ value, vector }) => ({ value, vector: range(FRAMES, (i) => vector.reduce((s, c, k) => s + c * basis[k][i], 0)) }));
    steps.push({ ritz, residuals: ritz.map(({ value, vector }) => { const r = times(vector).map((x, i) => x - value * vector[i]); return Math.sqrt(dot(r, r)); }) });
    beta.push(size);
    basis.push(next.map((x) => x / size));
  }
  return { steps, exact: eigen(L).slice(0, 5) };
}

// An eigenvector can flip its sign or trade places with another from one
// iteration to the next without the shape changing. So every set of axes is
// turned as a whole to fit the next one best (orthogonal Procrustes), back
// from the last iteration, which is left as computed. Before the fourth
// iteration some axes don't exist yet, and the points lie on a line or a plane.
function turnTo(axes, target) {
  const m = axes.map((a) => target.map((b) => dot(a, b)));
  const pairs = eigen(range(3, (i) => range(3, (j) => m.reduce((s, r) => s + r[i] * r[j], 0)))).reverse(); // m'm = V S^2 V'
  const left = [];
  for (const { vector } of pairs) {
    let u = m.map((r) => dot(r, vector));
    if (Math.sqrt(dot(u, u)) < 1e-9) u = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((e) => left.reduce((x, l) => x.map((v, i) => v - dot(e, l) * l[i]), e)).sort((a, b) => dot(b, b) - dot(a, a))[0];
    left.forEach((l) => { const k = dot(u, l); u = u.map((v, i) => v - k * l[i]); });
    const size = Math.sqrt(dot(u, u));
    left.push(u.map((v) => v / size));
  }
  return range(3, (j) => range(FRAMES, (n) => axes.reduce((s, a, i) => s + a[n] * left.reduce((t, l, k) => t + l[i] * pairs[k].vector[j], 0), 0)));
}
function embeddings(steps) {
  const all = steps.map(({ ritz }) => range(3, (k) => ritz[k + 1]?.vector ?? new Array(FRAMES).fill(0)));
  for (let m = all.length - 2; m >= 0; m--) all[m] = turnTo(all[m], all[m + 1]);
  return all.map((axes) => range(FRAMES, (i) => axes.map((axis) => axis[i])));
}

function kmeans(points) {
  let best = null;
  const gap = (p, q) => p.reduce((s, v, i) => s + (v - q[i]) ** 2, 0);
  for (let run = 0; run < 50; run++) {
    let centres = range(GROUPS, () => points[Math.floor(random() * FRAMES)]), groups = [];
    for (let turn = 0; turn < 100; turn++) {
      const now = points.map((p) => centres.map((c) => gap(p, c)).reduce((b, d, i, a) => (d < a[b] ? i : b), 0));
      if (now.every((g, i) => g === groups[i])) break;
      groups = now;
      centres = centres.map((c, g) => { const own = points.filter((_, i) => groups[i] === g); return own.length ? c.map((_, k) => own.reduce((s, p) => s + p[k], 0) / own.length) : c; });
    }
    const cost = points.reduce((s, p, i) => s + gap(p, centres[groups[i]]), 0);
    if (!best || cost < best.cost) best = { cost, groups };
  }
  const order = [];
  best.groups.forEach((g) => { if (!order.includes(g)) order.push(g); });
  return best.groups.map((g) => order.indexOf(g)); // numbered by first appearance
}

// The most common group among a frame and its three neighbours on each side.
const vote = (groups) => groups.map((own, i) => {
  const count = new Array(GROUPS).fill(0);
  for (let j = i - (VOTE - 1) / 2; j <= i + (VOTE - 1) / 2; j++) if (groups[j] !== undefined) count[groups[j]]++;
  return count[own] === Math.max(...count) ? own : count.indexOf(Math.max(...count));
});

// ---- The run ----
const { clean, kinds } = speak();
const amount = Math.sqrt(power(clean) / 10 ** (SNR / 10));
const lead = range(RATE / 2, () => amount * normal());
const noisy = clean.map((v) => v + amount * normal());
const filtered = wiener(noisy, lead);
const left = (x) => 10 * Math.log10(power(clean) / power(x.map((v, i) => v - clean[i])));
const features = standardise(range(FRAMES, (f) => describe(filtered, f * HOP)));
const { w, sigma } = graph(features);
const { steps, exact } = lanczos(w);
const shapes = embeddings(steps);
const raw = kmeans(shapes[ITERATIONS - 1]), smooth = vote(raw);
const turns = (g) => range(FRAMES - 1, (i) => i + 1).filter((i) => g[i] !== g[i - 1]);

// The height of a point before the graph is its first principal component.
const spread = range(features[0].length, (a) => range(features[0].length, (b) => features.reduce((s, r) => s + r[a] * r[b], 0) / FRAMES));
const main = eigen(spread).at(-1);
let height = features.map((r) => dot(r, main.vector));

// Links to draw. All those of one frame, then others picked at random from the
// graph, with a better chance for stronger ones and at most a third short ones.
const ties = [];
for (let i = 0; i < FRAMES; i++) for (let j = i + 1; j < FRAMES; j++) if (w[i][j]) ties.push([i, j, w[i][j]]);
const own = (f) => ties.filter(([i, j]) => i === f || j === f);
const reach = (f) => own(f).filter(([i, j]) => j - i > 30).length;
const chosen = range(FRAMES, (i) => i).filter((f) => own(f).length <= 20 && f > 5 && f < 16).sort((a, b) => reach(b) - reach(a) || a - b)[0];
const links = own(chosen), taken = new Set(links);
for (const [short, many] of [[false, LINKS - 30], [true, LINKS]]) {
  while (links.length < many) {
    const tie = ties[Math.floor(random() * ties.length)];
    if (taken.has(tie) || tie[1] - tie[0] < 12 !== short || random() > tie[2]) continue;
    taken.add(tie);
    links.push(tie);
  }
}

// ---- A check against the sounds the clip was built from ----
const truth = range(FRAMES, (f) => kinds[f * HOP + WINDOW / 2]);
const table = range(GROUPS, (g) => Object.fromEntries(["vowel", "nasal", "hiss"].map((k) => [k, truth.filter((t, i) => t === k && smooth[i] === g).length])));
console.log({ seconds: LENGTH / RATE, snrBefore: left(noisy).toFixed(2), snrAfter: left(filtered).toFixed(2), sigma: sigma.toFixed(3), ties: ties.length, chosen, reach: reach(chosen) });
console.log("exact eigenvalues", exact.map((e) => e.value.toFixed(5)).join(" "));
[2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 22, 24, 26, 28, 30, 35, 40].forEach((m) => console.log(m, steps[m - 1].ritz.map((r) => r.value.toFixed(5)).join(" "), "residual", steps[m - 1].residuals.map((r) => r.toExponential(1)).join(" ")));
const stride = (m) => Math.sqrt(shapes[m].reduce((s, p, i) => s + p.reduce((t, v, k) => t + (v - shapes[m - 1][i][k]) ** 2, 0), 0) / 3);
console.log("change from one iteration to the next", range(ITERATIONS - 1, (m) => stride(m + 1).toFixed(2)).join(" "));
console.log(table, "raw changes", turns(raw).length, "after the vote", turns(smooth).join(" "));
console.log("sounds change at", range(FRAMES - 1, (i) => i + 1).filter((i) => truth[i] !== truth[i - 1]).join(" "));

// ---- For the film ----
const COLUMNS = 1280;
const outline = (signal) => range(COLUMNS, (c) => {
  const part = signal.slice(Math.floor((c * LENGTH) / COLUMNS), Math.floor(((c + 1) * LENGTH) / COLUMNS));
  return [part.reduce((a, b) => Math.min(a, b)), part.reduce((a, b) => Math.max(a, b))];
}).flat();
// How loud each column is on average, the darker core of the drawn waves.
const core = (signal) => range(COLUMNS, (c) => Math.sqrt(power(signal.slice(Math.floor((c * LENGTH) / COLUMNS), Math.floor(((c + 1) * LENGTH) / COLUMNS)))));
const lanes = [noisy, filtered, noisy.map((v, i) => v - filtered[i])]; // recorded, kept, taken out
const waves = lanes.map(outline);
const pack = (values, top) => Buffer.from(Int8Array.from(values.map((v) => Math.round(Math.max(-1, Math.min(1, v / top)) * 127))).buffer).toString("base64");
const wide = (list) => list.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const all = shapes.flat(2), top = wide(all);
const fine = Buffer.from(Int16Array.from(all.map((v) => Math.round((v / top) * 32767))).buffer).toString("base64");
height = height.map((h) => +(h / wide(height)).toFixed(3));
writeFileSync(new URL("../src/scripts/speech-example.json", import.meta.url), JSON.stringify({
  seconds: LENGTH / RATE, frames: FRAMES, columns: COLUMNS, iterations: ITERATIONS, mfcc: MFCC, lpc: LPC, chosen, ties: ties.length,
  snr: [noisy, filtered].map((signal) => +left(signal).toFixed(1)),
  waves: waves.map((o) => pack(o, wide(waves[0]))), cores: lanes.map((o) => pack(core(o), wide(waves[0]))), samples: pack(filtered, wide(filtered)),
  errors: steps.map(({ residuals }) => +Math.max(...residuals.slice(1)).toFixed(4)), features: pack(features.flat(), 3), shapes: fine,
  height, groups: raw.join(""), voted: smooth.join(""), links: links.map(([i, j, v]) => [i, j, +v.toFixed(3)]),
}) + "\n");
