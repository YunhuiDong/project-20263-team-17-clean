import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  getCellMetrics,
  reconstructRouteDetails,
} from "../src/lib/analysis.js";

const analysis = JSON.parse(
  readFileSync(
    new URL("../public/data/analysis.json", import.meta.url),
    "utf8",
  ),
);
const network = JSON.parse(
  readFileSync(new URL("../public/data/network.json", import.meta.url), "utf8"),
);
const { cells, stores, meta } = analysis;
const isTime = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

test("every computed origin–store time has a complete serialized road path with a consistent duration", () => {
  assert.equal(
    network.parents.length,
    stores.length,
    "Each store must have its own next-node tree",
  );
  assert.equal(
    network.storeNodes.length,
    stores.length,
    "Destination-node ordering must match the store matrix",
  );
  assert.equal(
    meta.speedKph,
    4.8,
    "The displayed walking-speed assumption must match the dataset",
  );
  let checked = 0;
  let maximumDifference = 0;
  for (const cell of cells) {
    assert.equal(
      cell.times.length,
      stores.length,
      `${cell.id}: matrix columns must match stores`,
    );
    for (let index = 0; index < stores.length; index += 1) {
      const minutes = cell.times[index];
      if (!isTime(minutes)) continue;
      const route = reconstructRouteDetails(cell, index, stores, network);
      assert.ok(
        route,
        `${cell.id} → ${stores[index].id}: a computed time must have a complete route`,
      );
      assert.deepEqual(route.networkPath[0], network.nodes[cell.node]);
      assert.deepEqual(
        route.networkPath.at(-1),
        network.nodes[network.storeNodes[index]],
      );
      assert.deepEqual(route.path[0], cell.center);
      assert.deepEqual(route.path.at(-1), stores[index].coordinates);
      const geometryMinutes = (route.distanceKm / meta.speedKph) * 60;
      const difference = Math.abs(geometryMinutes - minutes);
      maximumDifference = Math.max(maximumDifference, difference);
      assert.ok(
        difference <= 0.1,
        `${cell.id} → ${stores[index].id}: serialized route differs by ${difference.toFixed(4)} minutes`,
      );
      checked += 1;
    }
  }
  assert.ok(checked > 0, "The shipped dataset must contain usable routes");
  console.log(
    `Validated ${checked.toLocaleString()} route/time pairs; maximum rounding difference ${maximumDifference.toFixed(4)} min.`,
  );
});

test("removing the nearest store never shortens its group’s walk or adds nearby choices", () => {
  let checked = 0;
  for (const includeOutside of [false, true]) {
    for (const cell of cells) {
      const baseline = getCellMetrics(cell, stores, {
        includeOutside,
        threshold: 15,
      });
      for (const group of ["supermarket", "convenience"]) {
        const nearest = baseline[`${group}Index`];
        if (nearest === null) continue;
        const scenario = getCellMetrics(cell, stores, {
          includeOutside,
          threshold: 15,
          excludedStoreId: stores[nearest].id,
        });
        const before = baseline[`${group}Time`];
        const after = scenario[`${group}Time`];
        assert.ok(
          after === null || after >= before,
          `${cell.id}: closing ${stores[nearest].id} cannot make its category closer`,
        );
        assert.ok(
          scenario[`${group}Count`] <= baseline[`${group}Count`],
          `${cell.id}: removing a destination cannot add choices`,
        );
        const other = group === "supermarket" ? "convenience" : "supermarket";
        assert.equal(
          scenario[`${other}Time`],
          baseline[`${other}Time`],
          "A closure must not change the other destination group",
        );
        assert.equal(scenario[`${other}Count`], baseline[`${other}Count`]);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 0);
});

test("larger walking budgets produce nested catchments and nondecreasing grid coverage", () => {
  const closedSupermarket = stores.find(
    (store) => store.insideCity && store.group === "supermarket",
  )?.id;
  for (const includeOutside of [false, true]) {
    for (const excludedStoreId of [null, closedSupermarket]) {
      const previous = new Map();
      let previousCoverage = { supermarket: 0, convenience: 0 };
      for (const threshold of [5, 10, 15, 20, 25, 30]) {
        const coverage = { supermarket: 0, convenience: 0 };
        for (const cell of cells) {
          const current = getCellMetrics(cell, stores, {
            threshold,
            includeOutside,
            excludedStoreId,
          });
          const before = previous.get(cell.id);
          for (const group of ["supermarket", "convenience"]) {
            if (before) {
              assert.ok(
                current[`${group}Count`] >= before[`${group}Count`],
                `${cell.id}: expanding a budget must not remove a reachable store`,
              );
              assert.equal(
                current[`${group}Time`],
                before[`${group}Time`],
                "Walking budget must not change shortest-path duration",
              );
            }
            if (current[`${group}Count`] > 0) coverage[group] += 1;
          }
          previous.set(cell.id, current);
        }
        assert.ok(coverage.supermarket >= previousCoverage.supermarket);
        assert.ok(coverage.convenience >= previousCoverage.convenience);
        previousCoverage = coverage;
      }
    }
  }
});
