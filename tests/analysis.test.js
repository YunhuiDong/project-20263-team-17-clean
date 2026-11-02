import test from "node:test";
import assert from "node:assert/strict";
import {
  getCellMetrics,
  getMetricsForCells,
  summarizeMetrics,
  reconstructRoute,
  reconstructRouteDetails,
} from "../src/lib/analysis.js";

const stores = [
  { id: "s1", group: "supermarket", insideCity: true, coordinates: [0.003, 0] },
  { id: "s2", group: "supermarket", insideCity: true, coordinates: [0.003, 0] },
  { id: "c1", group: "convenience", insideCity: true, coordinates: [0.003, 0] },
  {
    id: "s-out",
    group: "supermarket",
    insideCity: false,
    coordinates: [0.003, 0],
  },
];
const cell = {
  id: "grid-a",
  center: [-0.001, 0],
  node: 0,
  times: [10, 18, 15, 5],
};

test("threshold includes its boundary, and outside-city destinations are an explicit option", () => {
  const withBorder = getCellMetrics(cell, stores, { threshold: 15 });
  assert.equal(withBorder.supermarketTime, 5);
  assert.equal(withBorder.supermarketCount, 2);
  assert.equal(withBorder.convenienceCount, 1);
  const cityOnly = getCellMetrics(cell, stores, {
    threshold: 15,
    includeOutside: false,
  });
  assert.equal(cityOnly.supermarketTime, 10);
  assert.equal(cityOnly.supermarketCount, 1);
  assert.equal(cityOnly.difference, -5);
});

test("closing a store recomputes its alternative without making travel faster", () => {
  const closed = getCellMetrics(cell, stores, {
    threshold: 15,
    excludedStoreId: "s1",
    includeOutside: false,
  });
  assert.equal(closed.supermarketTime, 18);
  assert.equal(closed.baselineSupermarketTime, 10);
  assert.equal(closed.impactMinutes, 8);
  assert.equal(closed.lostSupermarketAccess, true);
  assert.equal(closed.convenienceTime, 15);
  for (const store of stores) {
    const value = getCellMetrics(cell, stores, { excludedStoreId: store.id });
    assert.ok(
      value.supermarketTime === null ||
        value.supermarketTime >= value.baselineSupermarketTime,
    );
    assert.ok(
      value.convenienceTime === null ||
        value.convenienceTime >= value.baselineConvenienceTime,
    );
  }
});

test("null, negative, and non-finite travel times cannot become reachable stores", () => {
  const value = getCellMetrics(
    { ...cell, times: [null, -2, Infinity, undefined] },
    stores,
  );
  assert.equal(value.supermarketTime, null);
  assert.equal(value.convenienceTime, null);
  assert.equal(value.supermarketCount, 0);
  assert.equal(value.difference, null);
});

test("losing the final route is reported as disconnected, not a zero-minute change", () => {
  const value = getCellMetrics(
    { ...cell, times: [10, null, 15, null] },
    stores,
    { excludedStoreId: "s1" },
  );
  assert.equal(value.supermarketTime, null);
  assert.equal(value.impactMinutes, null);
  assert.equal(value.becameUnreachable, true);
  assert.equal(value.hasImpact, true);
  assert.equal(value.lostAccess, true);
});

test("summary percentages count every grid origin, including unreachable cells", () => {
  const metrics = getMetricsForCells(
    [cell, { ...cell, id: "grid-b", times: [null, null, null, null] }],
    stores,
  );
  const summary = summarizeMetrics(metrics);
  assert.equal(summary.totalCells, 2);
  assert.equal(summary.supermarketCoveragePct, 50);
  assert.equal(summary.neitherCovered, 1);
  assert.equal(summary.medianSupermarketTime, 5);
  assert.equal(summary.comparableCells, 1);
});

const network = {
  nodes: [
    [0, 0],
    [0.001, 0],
    [0.002, 0],
  ],
  storeNodes: [2, 2, 2, 2],
  parents: [
    [1, 2, null],
    [1, 2, null],
    [1, 2, null],
    [1, 2, null],
  ],
};

test("route follows actual saved network nodes and separates approximate endpoint connectors", () => {
  const result = reconstructRouteDetails(cell, 0, stores, network);
  assert.deepEqual(result.networkPath, network.nodes);
  assert.deepEqual(result.path, [
    cell.center,
    ...network.nodes,
    stores[0].coordinates,
  ]);
  assert.equal(result.connectors.length, 2);
  assert.ok(result.distanceKm > 0);
});

test("corrupt, cyclic, incomplete, and unavailable routes cannot draw misleading partial paths", () => {
  assert.equal(
    reconstructRoute(cell, 0, stores, { ...network, parents: [[1, 0, null]] }),
    null,
  );
  assert.equal(
    reconstructRoute(cell, 0, stores, {
      ...network,
      parents: [[1, null, null]],
    }),
    null,
  );
  assert.equal(
    reconstructRoute(cell, 0, stores, { ...network, parents: [[1, 7, null]] }),
    null,
  );
  assert.equal(
    reconstructRoute({ ...cell, times: [null] }, 0, stores, network),
    null,
  );
});
