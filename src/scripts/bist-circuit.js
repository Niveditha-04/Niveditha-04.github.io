// The self test behind Fig. 1 of the VLSI page. The circuit, the calculation
// and the wiring are all described here, and the 3D scene only draws them.

// ---- The circuit, ISCAS-85 c17. Each NAND gate is named after its output. ----
export const INPUTS = [1, 2, 3, 6, 7];
export const OUTPUTS = [22, 23];
export const GATES = { 10: [1, 3], 11: [3, 6], 16: [2, 11], 19: [11, 7], 22: [10, 16], 23: [16, 19] };
export const FAULT = { net: 10, value: 1 }; // the output wire of gate 10 is stuck at 1
export const LAST = 31;

// ---- The calculation ----
// The pattern register starts at 1 0 0 0 0. Each clock moves every bit one
// place on, and the exclusive or of inputs 7 and 3 enters at input 1.
function nextPattern([a, b, c, d, e]) { return [e ^ c, a, b, c, d]; }

function evaluate(bits, fault) {
  const value = Object.fromEntries(INPUTS.map((net, i) => [net, bits[i]]));
  for (const [gate, [a, b]] of Object.entries(GATES)) value[gate] = +gate === fault?.net ? fault.value : 1 - (value[a] & value[b]);
  return value;
}

// The signature register has 8 cells and the polynomial x8 + x4 + x3 + x2 + 1.
// Output 22 enters at bit 0 and output 23 at bit 1.
function fold(signature, out22, out23) {
  return ((signature << 1) & 255) ^ (signature & 128 ? 0x1d : 0) ^ out22 ^ (out23 << 1);
}

export const toBits = (signature) => signature.toString(2).padStart(8, "0").split("").map(Number); // bit 7 first

// Every pattern in order. rows[0] belongs to pattern 1.
export function runTest(fault = null) {
  const rows = [];
  let bits = [1, 0, 0, 0, 0], signature = 0;
  for (let n = 1; n <= LAST; n++) {
    const value = evaluate(bits, fault);
    signature = fold(signature, value[22], value[23]);
    rows.push({ bits, value, signature });
    bits = nextPattern(bits);
  }
  return rows;
}

export const changedPatterns = (healthy, faulty) => healthy.flatMap((row, i) => (OUTPUTS.some((net) => row.value[net] !== faulty[i].value[net]) ? [i + 1] : []));
export const changedBits = (healthy, faulty) => toBits(healthy.at(-1).signature ^ faulty.at(-1).signature).flatMap((bit, i) => (bit ? [7 - i] : []));

// ---- Where things stand. u follows the signal and v goes across it. ----
export const LEVEL = { low: 0.26, high: 0.62, control: 1.02 }; // three separate wiring levels
export const WIRE = 0.075;
export const lane = (i) => (i - 2) * 1;
export const bitLane = (bit) => (3.5 - bit) * 0.62; // bit 7 first
export const GATE = { half: 0.34, back: 0.4, front: 0.52 }; // from the middle to the inputs and to the bubble
export const PLACES = { 10: [-1.5, -1.5], 11: [-1.5, 0.5], 16: [0.35, -0.6], 19: [0.35, 1.35], 22: [2.05, -1.1], 23: [2.05, 0.9] };
export const BLOCKS = { pattern: -6.3, mux: -4.15, signature: 5, comparator: 6.75, rom: 8.4 };
export const MIX = { u: -7.6, v: 0.3, half: 0.24 }; // the exclusive or gate of the pattern register
export const CONTROLLER = { u: -4.15, v: -4.4 };
const CELL = 0.42, BIT = 0.26;

// The two inputs of a gate, a quarter to each side.
const pin = (gate, net) => {
  const [u, v] = PLACES[gate];
  return { at: [u - GATE.back, v + (GATES[gate][0] === net ? -0.25 : 0.25)], to: `gate ${gate}`, net };
};
const exit = (gate) => ({ at: [PLACES[gate][0] + GATE.front, PLACES[gate][1]], to: `gate ${gate}` });
const sinks = (net) => Object.keys(GATES).filter((gate) => GATES[gate].includes(net)).map((gate) => pin(gate, net));

// Each net runs along u on the low level and across v on the high level. A
// via joins the two levels, and only where the same net turns or branches.
const wires = [];
function net(name, from, to, trunk, kind = "data") { wires.push({ name: String(name), from, to, trunk, kind }); }
INPUTS.forEach((n, i) => {
  net(`p${n}`, { at: [BLOCKS.pattern + CELL, lane(i)], to: `pattern cell ${n}` }, [{ at: [BLOCKS.mux - 0.35, lane(i)], to: "mux" }]);
  net(n, { at: [BLOCKS.mux + 0.35, lane(i)], to: "mux" }, sinks(n), { 1: -2.4, 2: -0.75, 3: -2.22, 6: -2.4, 7: -0.75 }[n]);
});
net(10, exit(10), sinks(10), 1.3);
net(11, exit(11), sinks(11), -0.55);
net(16, exit(16), sinks(16), 1.3);
net(19, exit(19), sinks(19), 1.3);
net(22, exit(22), [{ at: [BLOCKS.signature - BIT, bitLane(0)], to: "signature cell 0" }], 3.95);
net(23, exit(23), [{ at: [BLOCKS.signature - BIT, bitLane(1)], to: "signature cell 1" }], 3.5);
for (let bit = 7; bit >= 0; bit--) {
  net(`s${bit}`, { at: [BLOCKS.signature + BIT, bitLane(bit)], to: `signature cell ${bit}` }, [{ at: [BLOCKS.comparator - BIT, bitLane(bit)], to: `comparator ${bit}` }]);
  net(`r${bit}`, { at: [BLOCKS.rom - BIT, bitLane(bit)], to: `stored bit ${bit}` }, [{ at: [BLOCKS.comparator + BIT, bitLane(bit)], to: `comparator ${bit}` }]);
}
// The feedback of both registers.
net("x7", { at: [BLOCKS.pattern - CELL, lane(4)], to: "pattern cell 7" }, [{ at: [MIX.u, MIX.v + MIX.half], to: "mix" }], MIX.u);
net("x3", { at: [BLOCKS.pattern - CELL, MIX.v], to: "pattern cell 3" }, [{ at: [MIX.u + MIX.half, MIX.v], to: "mix" }]);
net("x1", { at: [MIX.u, MIX.v - MIX.half], to: "mix" }, [{ at: [BLOCKS.pattern - CELL, lane(0)], to: "pattern cell 1" }], MIX.u);
net("m7", { at: [BLOCKS.signature - BIT, bitLane(7)], to: "signature cell 7" }, [4, 3, 2, 0].map((bit) => ({ at: [BLOCKS.signature - BIT, bitLane(bit) - 0.17], to: `signature cell ${bit}` })), 4.45);
// Control wires stay on the top level, apart from everything that carries data.
Object.keys(BLOCKS).forEach((name) => net(`control ${name}`, { at: [CONTROLLER.u, CONTROLLER.v], to: "controller" }, [{ at: [BLOCKS[name], -2.56], to: name }], null, "control"));

// Straight pieces and vias for one net. d is the distance from its start.
function route({ name, from, to, trunk, kind }) {
  const runs = [], vias = [];
  const run = (level, a, b, d) => { const long = Math.hypot(b[0] - a[0], b[1] - a[1]); if (long > 1e-6) runs.push({ level, a, b, d, long }); return d + long; };
  if (kind === "control") { // along the controller's side, then across to the block
    const [u, v] = from.at, [tu, tv] = to[0].at;
    run(LEVEL.control, [u, v], [tu, v], 0);
    run(LEVEL.control, [tu, v], [tu, tv], Math.abs(tu - u));
    vias.push({ at: [tu, tv], low: 0.1, high: LEVEL.control, d: 0 });
    return { name, kind, from, to, runs, vias };
  }
  const level = LEVEL.low;
  if (trunk == null || to.every((end) => end.at[1] === from.at[1])) {
    to.forEach((end) => run(level, from.at, end.at, 0));
    return { name, kind, from, to, runs, vias };
  }
  const turn = (v, d) => vias.push({ at: [trunk, v], low: level, high: LEVEL.high, d });
  const start = run(level, from.at, [trunk, from.at[1]], 0);
  turn(from.at[1], start);
  const reach = to.map((end) => end.at[1]), top = Math.min(...reach), bottom = Math.max(...reach);
  if (top < from.at[1]) run(LEVEL.high, [trunk, from.at[1]], [trunk, top], start);
  if (bottom > from.at[1]) run(LEVEL.high, [trunk, from.at[1]], [trunk, bottom], start);
  to.forEach((end) => {
    const d = start + Math.abs(end.at[1] - from.at[1]);
    if (end.at[1] !== from.at[1]) turn(end.at[1], d);
    run(level, [trunk, end.at[1]], end.at, d);
  });
  return { name, kind, from, to, runs, vias };
}
export const ROUTES = wires.map(route);
