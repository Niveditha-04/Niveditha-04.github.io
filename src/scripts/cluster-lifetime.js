// The calculation behind Fig. 1 of the grid computing page. Ported exactly
// from cluster_lifetime.py, including its tie rules. Nothing here draws.
// Radio model and constants follow Heinzelman et al. (2000, 2002).
export const SENSORS = 100;
export const FIELD = 100.0;
export const LEADERS = 5;
export const BATTERY = 0.5; // joules
export const BITS = 4000; // bits per sensor per round
const ELEC = 50e-9;
const NEAR = 10e-12;
const FAR = 0.0013e-12;
const MERGE = 5e-9;
export const CROSSOVER = Math.sqrt(NEAR / FAR); // about 87.7 m
export const BASE = [50.0, 175.0];

function send(bits, d) {
  return bits * ELEC + bits * (d < CROSSOVER ? NEAR * d * d : FAR * d ** 4);
}

// xy is an array of [x, y] sensor positions. Returns the round of the first
// death, the round when half are dead, and (when record is set) one frame
// for every round in between, each frame the state after that round's
// transmissions.
export function simulate(xy, strategy, { kept = 0, base = BASE, record = false } = {}) {
  const n = xy.length;
  const toBase = xy.map(([x, y]) => Math.hypot(x - base[0], y - base[1]));
  const between = xy.map((p) => xy.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])));
  const energy = new Float64Array(n).fill(BATTERY);
  const frames = record ? [{ alive: new Uint8Array(n).fill(1), leaders: [], memberLeader: new Int16Array(n).fill(-1), energy: energy.slice() }] : null;
  let turn = 0, first = null, rounds = 0;

  for (;;) {
    const alive = [];
    for (let i = 0; i < n; i++) if (energy[i] > 0) alive.push(i);
    if (first === null && alive.length < n) first = rounds;
    if (alive.length <= Math.floor(n / 2)) return { first, half: rounds, frames };

    let leaders;
    if (strategy === "direct") leaders = [];
    else if (strategy === "fixed") leaders = alive.filter((i) => i < LEADERS);
    else if (strategy === "turns") {
      const line = [...alive.filter((i) => i >= turn), ...alive.filter((i) => i < turn)];
      leaders = line.slice(0, LEADERS);
      turn = (leaders[leaders.length - 1] + 1) % n;
    } else { // energy: the five with the most remaining energy, lowest index on ties
      leaders = alive.slice().sort((a, b) => energy[b] - energy[a]).slice(0, LEADERS);
    }
    const leaderSet = new Set(leaders);
    const memberLeader = record ? new Int16Array(n).fill(-1) : null;

    if (leaders.length === 0) {
      alive.forEach((i) => { energy[i] -= send(BITS, toBase[i]); });
    } else {
      const members = alive.filter((i) => !leaderSet.has(i));
      const countPerLeader = new Array(leaders.length).fill(0);
      members.forEach((m) => {
        let best = 0, bestD = between[m][leaders[0]];
        for (let k = 1; k < leaders.length; k++) {
          const d = between[m][leaders[k]];
          if (d < bestD) { bestD = d; best = k; }
        }
        countPerLeader[best] += 1;
        energy[m] -= send(BITS, bestD);
        if (record) memberLeader[m] = leaders[best];
      });
      leaders.forEach((leaderIdx, k) => {
        const cnt = countPerLeader[k];
        energy[leaderIdx] -= cnt * BITS * ELEC + (cnt + 1) * BITS * MERGE + send(BITS * (1 + kept * cnt), toBase[leaderIdx]);
      });
    }
    rounds += 1;
    if (record) frames.push({ alive: Uint8Array.from({ length: n }, (_, i) => (energy[i] > 0 ? 1 : 0)), leaders: leaders.slice(), memberLeader, energy: energy.slice() });
  }
}
