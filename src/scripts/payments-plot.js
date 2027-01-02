// Where each dot of the PhonePe chart goes. Across is the real change on a
// ratio scale and is never touched. Only the height keeps dots apart.
export const ROWS = ["bills", "person", "shops"];
export const TICKS = [-50, -25, 0, 50, 100, 200];
const LOW = -53, HIGH = 232;
export const ratio = (change) => Math.log2(1 + change / 100);
export const across = (change) => (ratio(change) - ratio(LOW)) / (ratio(HIGH) - ratio(LOW)); // 0 to 1

// Takes the dots from left to right and gives each the free height nearest the middle.
export function spread(changes, width, size) {
  const gap = size + 1, placed = [];
  const order = changes.map((change, i) => ({ i, x: across(change) * width })).sort((a, b) => a.x - b.x || a.i - b.i);
  for (const dot of order) {
    const near = placed.filter((p) => Math.abs(p.x - dot.x) < gap);
    const tries = [0, ...near.flatMap((p) => { const d = Math.sqrt(gap ** 2 - (p.x - dot.x) ** 2); return [p.y - d, p.y + d]; })];
    const free = tries.filter((y) => near.every((p) => Math.hypot(p.x - dot.x, p.y - y) >= gap - 1e-6));
    placed.push({ ...dot, y: free.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)[0] });
  }
  return changes.map((_, i) => placed.find((p) => p.i === i).y);
}

const SMALL = new Set(["and"]);
export const stateName = (id) => id.replaceAll("&", "and").split("-").map((w) => (SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(" ");
export const percent = (v) => `${v > 0 ? "+" : v < 0 ? "\u2212" : ""}${Math.abs(v).toFixed(1)}%`;
