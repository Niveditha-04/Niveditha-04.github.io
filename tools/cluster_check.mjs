// Checks the calculation behind Fig. 1 of the grid computing page. Runs with
// each build, and alone with node tools/cluster_check.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BATTERY, simulate } from "../src/scripts/cluster-lifetime.js";

export function checkLifetime() {
  const { film } = JSON.parse(readFileSync("src/data/clusterLifetime.json", "utf8"));
  const positions = film.positions;
  assert.equal(positions.length, 100);
  const reference = { direct: [90, 336], fixed: [48, 402], turns: [472, 938], energy: [961, 979] };
  const left = { direct: 65, fixed: 95, turns: 49, energy: 2 }; // percent of all battery at the first empty one
  const results = {};
  for (const strategy of ["direct", "fixed", "turns", "energy"]) {
    const { first, half, frames } = simulate(positions, strategy, { record: true });
    assert.deepEqual([first, half], reference[strategy], `${strategy} matches the data file's own layout`);
    assert.deepEqual(reference[strategy], film[strategy], `${strategy} matches the given film values`);
    const all = frames[first].energy.reduce((sum, e) => sum + Math.max(0, e), 0) / (positions.length * BATTERY);
    assert.equal(Math.round(all * 100), left[strategy], `${strategy} has the battery left that the film shows`);
    results[strategy] = { first, half, left: left[strategy] };
  }
  return results;
}

if (process.argv[1]?.endsWith("cluster_check.mjs")) console.log(checkLifetime());
