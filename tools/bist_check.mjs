// Checks the self test behind Fig. 1 of the VLSI page, and every wire drawn in
// it. Runs with each build, and alone with node tools/bist_check.mjs
import assert from "node:assert/strict";
import { BLOCKS, GATE, GATES, INPUTS, LAST, LEVEL, OUTPUTS, PLACES, ROUTES, WIRE, FAULT, changedBits, changedPatterns, runTest, toBits } from "../src/scripts/bist-circuit.js";

export function checkTest() {
  const healthy = runTest(), faulty = runTest(FAULT);
  assert.equal(healthy.length, LAST);
  assert.equal(new Set(healthy.map((row) => row.bits.join(""))).size, LAST, "all 31 patterns differ");
  assert.ok(healthy.every((row, i) => row.bits.join("") === faulty[i].bits.join("")), "both runs use the same patterns");
  // A truth table written out by hand from the gates, apart from the code under test.
  healthy.forEach(({ value: v }) => {
    const ten = !(v[1] && v[3]), eleven = !(v[3] && v[6]), sixteen = !(v[2] && eleven), nineteen = !(eleven && v[7]);
    assert.equal(v[22], +!(ten && sixteen));
    assert.equal(v[23], +!(sixteen && nineteen));
  });
  assert.deepEqual(changedPatterns(healthy, faulty), [6, 13, 14, 21, 25, 27]);
  assert.deepEqual(changedBits(healthy, faulty), [7, 4, 1]);
  return { healthy: toBits(healthy.at(-1).signature).join(""), faulty: toBits(faulty.at(-1).signature).join("") };
}

export function checkWiring() {
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  const on = ([u, v], { a, b }) => u > Math.min(a[0], b[0]) - 1e-6 && u < Math.max(a[0], b[0]) + 1e-6 && v > Math.min(a[1], b[1]) - 1e-6 && v < Math.max(a[1], b[1]) + 1e-6;
  // Every gate input has exactly one wire, from the right source.
  const source = (net) => (INPUTS.includes(net) ? "mux" : `gate ${net}`);
  Object.entries(GATES).forEach(([gate, nets]) => nets.forEach((net) => {
    const found = ROUTES.filter((r) => r.kind === "data" && r.to.some((end) => end.to === `gate ${gate}` && end.net === net));
    assert.equal(found.length, 1, `gate ${gate} input ${net}`);
    assert.deepEqual([found[0].name, found[0].from.to], [String(net), source(net)]);
  }));
  assert.equal(ROUTES.flatMap((r) => r.to).filter((end) => end.to.startsWith("gate")).length, 12);
  OUTPUTS.forEach((net, bit) => assert.equal(ROUTES.find((r) => r.name === String(net)).to[0].to, `signature cell ${bit}`));
  // Walking along the pieces and vias of a net reaches each of its ends.
  ROUTES.filter((r) => r.kind === "data").forEach(({ name, from, to, runs, vias }) => {
    const reached = new Set([`${from.at}|${LEVEL.low}`]);
    for (let size = 0; size !== reached.size;) {
      size = reached.size;
      const points = [...reached].map((key) => { const [at, level] = key.split("|"); return { at: at.split(",").map(Number), level: +level }; });
      runs.forEach((run) => { if (points.some((p) => near(p.level, run.level) && on(p.at, run))) [run.a, run.b, ...vias.map((via) => via.at).filter((at) => on(at, run))].forEach((at) => reached.add(`${at}|${run.level}`)); });
      vias.forEach((via) => { if (points.some((p) => near(p.at[0], via.at[0]) && near(p.at[1], via.at[1]))) [via.low, via.high].forEach((level) => reached.add(`${via.at}|${level}`)); });
    }
    to.forEach((end) => assert.ok(reached.has(`${end.at}|${LEVEL.low}`), `net ${name} reaches ${end.to}`));
  });
  // Solids of different nets never touch, and no wire passes through a gate it doesn't belong to.
  const half = WIRE / 2, solids = ROUTES.flatMap(({ name, kind, runs, vias }) => [
    ...runs.map(({ level, a, b }) => ({ name, kind, low: [Math.min(a[0], b[0]) - half, level - half, Math.min(a[1], b[1]) - half], high: [Math.max(a[0], b[0]) + half, level + half, Math.max(a[1], b[1]) + half] })),
    ...vias.map(({ at, low, high }) => ({ name, kind, low: [at[0] - half, low - half, at[1] - half], high: [at[0] + half, high + half, at[1] + half] })),
  ]);
  const gap = (a, b) => Math.max(...[0, 1, 2].map((i) => Math.max(a.low[i] - b.high[i], b.low[i] - a.high[i])));
  let tightest = Infinity, crossings = 0;
  solids.forEach((a, i) => solids.slice(i + 1).forEach((b) => {
    if (a.name === b.name || (a.kind === "control" && b.kind === "control")) return; // control wires leave the controller as one bundle
    tightest = Math.min(tightest, gap(a, b));
    if ([0, 2].every((axis) => a.low[axis] < b.high[axis] && b.low[axis] < a.high[axis])) crossings += 1;
  }));
  assert.ok(tightest > 0.05, `wires keep apart (${tightest.toFixed(3)})`);
  Object.entries(PLACES).forEach(([gate, [u, v]]) => {
    const body = { low: [u - GATE.back + 0.01, 0, v - GATE.half], high: [u + GATE.front - 0.01, 0.44, v + GATE.half] };
    solids.forEach((s) => { if (![gate, ...GATES[gate].map(String)].includes(s.name)) assert.ok(gap(body, s) > 0.05, `net ${s.name} clears gate ${gate}`); });
  });
  assert.ok(BLOCKS.mux + 0.35 < Math.min(...Object.values(PLACES).map(([u]) => u)) && BLOCKS.signature > Math.max(...Object.values(PLACES).map(([u]) => u)));
  return { nets: ROUTES.length, tightest: +tightest.toFixed(3), crossings };
}

if (process.argv[1]?.endsWith("bist_check.mjs")) console.log(checkTest(), checkWiring());
