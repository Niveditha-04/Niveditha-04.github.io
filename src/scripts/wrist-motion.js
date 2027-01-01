// The arm's movement on the smart wearables page, and what a watch on that
// wrist would measure. Positions are in centimeters, times in seconds. The
// watch sits at the wrist, so its path and its turning give all six channels.
import { Matrix4, Quaternion, Vector3 } from "three";

export const LENGTH = 3, WINDOW = [0.5, 2.5], RATE = 100; // each recording, the gesture inside it, and samples per second
export const CHANNELS = ["ax", "ay", "az", "gx", "gy", "gz"];
const FOREARM = 24, GRAVITY = 9.81, TURN = Math.PI / 180;
export const PEN = { lift: 1.9 }; // when the pen leaves the desk

const clamp = (v) => Math.min(1, Math.max(0, v));
export const smooth = (v) => { const k = clamp(v); return k * k * k * (k * (6 * k - 15) + 10); }; // the smoothest path between two rests
const mix = (a, b, k) => a + (b - a) * k;

// One pose holds the wrist, a point the elbow leans to, the roll of the
// forearm, and how the hand bends. The last four say how far each hand shape is taken.
const pose = (wrist, elbow, roll, bend, side, point = 0, open = 0, grip = 0) => [...wrist, ...elbow, roll, bend, side, point, open, grip];
const REST = pose([2, 6.2, 7], [-22, 4.4, 3], 0, -5, 0);
const HOVER = pose([-4, 19, 5], [-21, 4.5, 1], 14, -6, 0, 1);
const ABOVE = pose([7.4, 13, 6], [-16, 4.7, 3], 4, -16, 0, 0, 1);
const GRASP = pose([8, 9.9, 6], [-15, 4.6, 3], 4, -20, 0, 0, 1);
const HELD = pose([8, 9.9, 6], [-15, 4.6, 3], 4, -20, 0, 0, 0, 1);
const LIFTED = pose([3, 15.5, 6.5], [-18, 4.5, 2.5], 12, -14, 0, 0, 0, 1);
const between = (a, b, k) => a.map((v, i) => mix(v, b[i], k));
export const raise = (k) => between(REST, HOVER, smooth(k));
export const lower = (k) => between(HOVER, REST, smooth(k));

const RADIUS = 6.5;
export function circle(t) {
  const turn = 2 * Math.PI * smooth((t - WINDOW[0]) / (WINDOW[1] - WINDOW[0])), now = [...HOVER];
  const x = RADIUS * Math.sin(turn), y = RADIUS * (Math.cos(turn) - 1);
  now[0] += x;
  now[1] += y;
  now[3] += x * 0.3; // the elbow follows a little
  now[4] += y * 0.25;
  now[6] += 17 * Math.sin(turn); // and the forearm rolls with the circle
  now[7] -= y * 1.1;
  return now;
}
export function reach(t) {
  const legs = [[0.4, 1.2, REST, ABOVE], [1.05, 1.6, ABOVE, GRASP], [1.55, 1.9, GRASP, HELD], [PEN.lift, 2.8, HELD, LIFTED]];
  // Each leg adds its own change, so legs that overlap blend without a stop.
  return legs.reduce((now, [from, to, a, b]) => now.map((v, i) => v + (b[i] - a[i]) * smooth((t - from) / (to - from))), [...REST]);
}

const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), basis = new Matrix4();
// The wrist's place and the forearm's turn. x runs to the hand, y out of the watch face, z to the thumb.
export function wrist(now) {
  const place = new Vector3(now[0], now[1], now[2]);
  X.set(now[0] - now[3], now[1] - now[4], now[2] - now[5]).normalize();
  Z.crossVectors(X, Y.set(0, 1, 0)).normalize();
  Y.crossVectors(Z, X);
  const turn = new Quaternion().setFromRotationMatrix(basis.makeBasis(X, Y, Z));
  return { place, turn: turn.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), now[6] * TURN)), elbow: place.clone().addScaledVector(X, -FOREARM) };
}

// An accelerometer measures acceleration less gravity, in the watch's own
// axes. A gyroscope measures how fast those axes turn.
export const WATCH = new Vector3(-4.2, 2.75, 0);
export function measure(move, t, h = 0.002) {
  const at = [-h, 0, h].map((d) => { const w = wrist(move(t + d)); return { turn: w.turn, place: WATCH.clone().applyQuaternion(w.turn).add(w.place).multiplyScalar(0.01) }; });
  const back = at[1].turn.clone().invert();
  const pull = at[0].place.clone().add(at[2].place).addScaledVector(at[1].place, -2).divideScalar(h * h);
  pull.y += GRAVITY;
  pull.applyQuaternion(back);
  const step = at[0].turn.clone().invert().multiply(at[2].turn);
  if (step.w < 0) step.set(-step.x, -step.y, -step.z, -step.w);
  const size = Math.hypot(step.x, step.y, step.z), rate = size > 1e-12 ? 2 * Math.atan2(size, step.w) / size / (2 * h) : 0;
  return [pull.x, pull.y, pull.z, step.x * rate, step.y * rate, step.z * rate];
}
export const record = (move) => Array.from({ length: LENGTH * RATE + 1 }, (_, i) => measure(move, i / RATE));
