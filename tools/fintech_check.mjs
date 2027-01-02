// Checks both figures of the fintech page. The site isn't built when a value
// of the made up customers or of the PhonePe data is not the expected one.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CATEGORIES, MOST, entropy, makeCustomers, scores, study } from "../src/scripts/rfm-customers.js";
import { ROWS, across, ratio, spread, stateName } from "../src/scripts/payments-plot.js";

export function checkCustomers() {
  const all = study(), [a, b] = all.slice(-2), others = all.slice(0, 40);
  assert.equal(all.length, 42);
  assert.deepEqual(makeCustomers(), makeCustomers());
  for (const c of others) {
    assert.ok(c.frequency >= 2 && c.frequency <= 20);
    assert.ok(c.payments.every((p) => p.amount > 0 && p.ago >= 0 && p.ago < 90 && CATEGORIES.includes(p.category)));
  }
  for (const c of [a, b]) assert.deepEqual([c.recency, c.frequency, c.monetary], [5, 10, 5000]);
  assert.deepEqual(a.payments.map((p) => [p.ago, p.amount]), b.payments.map((p) => [p.ago, p.amount]));
  assert.deepEqual(a.score, b.score);
  assert.ok(others.every((c) => c.recency !== 5 || c.frequency !== 10 || c.monetary !== 5000), "only two customers share the point");
  const count = (c) => CATEGORIES.map((k) => c.payments.filter((p) => p.category === k).length);
  assert.deepEqual([count(a), count(b)], [[10, 0, 0], [4, 3, 3]]);
  assert.ok(b.payments.slice(1).filter((p, i) => p.category !== b.payments[i].category).length > 2, "mixed order");
  assert.equal(a.entropy.total, 0);
  assert.ok(Math.abs(b.entropy.total - 1.570950594) < 1e-9);
  assert.equal(b.entropy.total.toFixed(2), "1.57");
  assert.equal(MOST.toFixed(3), "1.585");
  assert.equal(entropy({ payments: CATEGORIES.map((category) => ({ category })) }).total.toFixed(3), "1.585");
  assert.deepEqual(scores([1, 2, 2, 3, 9]), [1, 3, 3, 4, 5]);
  assert.deepEqual(scores([1, 2, 3, 4, 5], true), [5, 4, 3, 2, 1]);
  return all;
}

export function checkPayments() {
  const data = JSON.parse(readFileSync("src/data/pulse-lockdown.json", "utf8")), { states } = data;
  const of = (id) => states.find((s) => s.state === id);
  assert.equal(states.length, 36);
  assert.equal(new Set(states.map((s) => s.state)).size, 36);
  assert.deepEqual(data.national, { shops: -21.6, person: -9.1, bills: 36.8 });
  assert.deepEqual(data.national2019, { shops: 42.9, person: -4.9, bills: 11 });
  assert.deepEqual(ROWS.map((k) => states.filter((s) => s[k] > 0).length), [34, 13, 18]);
  assert.deepEqual(states.filter((s) => s.bills < 0).map((s) => [s.state, s.bills]), [["chandigarh", -3.6], ["delhi", -15.6]]);
  const { bills, person, shops } = of("jammu-&-kashmir");
  assert.deepEqual([bills, person, shops], [206.2, 183.5, 191.3]);
  ROWS.forEach((k) => assert.equal(Math.max(...states.map((s) => s[k])), of("jammu-&-kashmir")[k]));
  assert.deepEqual([data.total, data.shareQ1.bills, data.shareQ2.bills], [-10.6, 9.8, 15]);
  for (const share of [data.shareQ1, data.shareQ2]) assert.ok(Math.abs(Object.values(share).reduce((a, b) => a + b) - 100) < 0.15);
  assert.deepEqual([ratio(100), ratio(0), ratio(-50)], [1, 0, -1]);
  assert.ok(across(225) < 1 && across(-50) > 0);
  // No two dots touch at any width, and the spread returns heights only.
  let tallest = 0;
  for (const [width, size] of [[240, 7], [300, 7], [460, 8], [640, 9], [1100, 9]]) {
    for (const k of ROWS) {
      const values = states.map((s) => s[k]), ys = spread(values, width, size);
      assert.ok(ys.length === 36 && ys.every(Number.isFinite));
      values.forEach((v, i) => values.forEach((w, j) => { if (j > i) assert.ok(Math.hypot((across(v) - across(w)) * width, ys[i] - ys[j]) >= size); }));
      tallest = Math.max(tallest, ...ys.map((y) => Math.abs(y) + size / 2));
    }
  }
  assert.equal(stateName("dadra-&-nagar-haveli-&-daman-&-diu"), "Dadra and Nagar Haveli and Daman and Diu");
  return tallest;
}

if (process.argv[1]?.endsWith("fintech_check.mjs")) {
  const all = checkCustomers();
  console.log("customers pass", all.at(-1).score, "most spent", Math.max(...all.map((c) => c.monetary)), "recency", Math.max(...all.map((c) => c.recency)));
  console.log("payments pass, tallest half row", checkPayments().toFixed(1));
}
