// The made up customers behind Fig. 1 of the fintech page, and every measure
// taken from their payments. Nothing here draws.
export const DAYS = 90;
export const CATEGORIES = ["bills", "shops", "person"];

// A small seeded generator, so the same customers come out every time.
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The two customers share every date and amount, and differ only in category.
const AGO = [86, 77, 71, 60, 52, 41, 33, 24, 14, 5];
const AMOUNTS = [450, 300, 700, 520, 380, 650, 240, 810, 350, 600];
const pair = (name, categories) => ({ name, payments: AGO.map((ago, i) => ({ ago, amount: AMOUNTS[i], category: categories[i] })) });

export function makeCustomers(seed = 42) {
  const next = seeded(seed), whole = (a, b) => a + Math.floor(next() * (b - a + 1));
  const others = Array.from({ length: 40 }, (_, i) => ({
    name: `Customer ${i + 1}`,
    payments: Array.from({ length: whole(2, 20) }, () => ({ ago: whole(0, DAYS - 1), amount: whole(5, 120) * 10, category: CATEGORIES[whole(0, 2)] })).sort((a, b) => b.ago - a.ago),
  }));
  return [
    ...others,
    pair("Customer A", AGO.map(() => "bills")),
    pair("Customer B", ["bills", "shops", "person", "bills", "person", "shops", "bills", "person", "shops", "bills"]),
  ];
}

export const measure = ({ payments }) => ({
  recency: Math.min(...payments.map((p) => p.ago)),
  frequency: payments.length,
  monetary: payments.reduce((sum, p) => sum + p.amount, 0),
});

// Five groups of about equal size, from 1 to 5. Equal values share the middle
// of their ranks, so they always get the same score.
export function scores(values, lowIsBest = false) {
  return values.map((v) => {
    const below = values.filter((w) => (lowIsBest ? w > v : w < v)).length, same = values.filter((w) => w === v).length;
    const middle = below + (same + 1) / 2;
    return Math.min(5, Math.floor((5 * (middle - 0.5)) / values.length) + 1);
  });
}

// Shannon entropy of the payment counts, one part for each category.
export function entropy({ payments }) {
  const shares = CATEGORIES.map((c) => payments.filter((p) => p.category === c).length / payments.length);
  const parts = shares.map((p) => (p ? -p * Math.log2(p) : 0));
  return { shares, parts, total: parts.reduce((a, b) => a + b, 0) };
}
export const MOST = Math.log2(CATEGORIES.length);

export function study() {
  const customers = makeCustomers(), measures = customers.map(measure);
  const r = scores(measures.map((m) => m.recency), true), f = scores(measures.map((m) => m.frequency)), m = scores(measures.map((x) => x.monetary));
  return customers.map((c, i) => ({ ...c, ...measures[i], score: [r[i], f[i], m[i]], entropy: entropy(c) }));
}
