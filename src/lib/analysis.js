/** Shared, deterministic analysis of precomputed walking-network travel times. */
export const DEFAULT_THRESHOLD = 15;

const validTime = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
const finiteOrNull = (value) => (validTime(value) ? value : null);
const sameId = (first, second) =>
  first != null && second != null && String(first) === String(second);

export function isStoreIncluded(
  store,
  { includeOutside = true, excludedStoreId = null } = {},
) {
  return (
    (includeOutside || store.insideCity !== false) &&
    !sameId(store.id, excludedStoreId)
  );
}

function nearestForGroup(cell, stores, group, options) {
  let time = null;
  let index = null;
  let count = 0;
  for (let i = 0; i < stores.length; i += 1) {
    const store = stores[i];
    const value = cell.times?.[i];
    if (
      store.group !== group ||
      !isStoreIncluded(store, options) ||
      !validTime(value)
    )
      continue;
    if (time === null || value < time) {
      time = value;
      index = i;
    }
    if (value <= options.threshold) count += 1;
  }
  return { time, index, count };
}

export function getCellMetrics(cell, stores, options = {}) {
  const threshold = validTime(options.threshold)
    ? options.threshold
    : DEFAULT_THRESHOLD;
  const settings = {
    threshold,
    includeOutside: options.includeOutside !== false,
    excludedStoreId: options.excludedStoreId ?? null,
  };
  const baselineSettings = { ...settings, excludedStoreId: null };
  const supermarket = nearestForGroup(cell, stores, "supermarket", settings);
  const convenience = nearestForGroup(cell, stores, "convenience", settings);
  const baselineSupermarket = nearestForGroup(
    cell,
    stores,
    "supermarket",
    baselineSettings,
  );
  const baselineConvenience = nearestForGroup(
    cell,
    stores,
    "convenience",
    baselineSettings,
  );
  const excludedStore = stores.find((store) =>
    sameId(store.id, settings.excludedStoreId),
  );
  const impactGroup =
    excludedStore?.group === "convenience" ? "convenience" : "supermarket";
  const baselineTime =
    impactGroup === "supermarket"
      ? baselineSupermarket.time
      : baselineConvenience.time;
  const scenarioTime =
    impactGroup === "supermarket" ? supermarket.time : convenience.time;
  const becameUnreachable = baselineTime !== null && scenarioTime === null;
  const impactMinutes =
    baselineTime !== null && scenarioTime !== null
      ? Math.max(0, scenarioTime - baselineTime)
      : null;
  const lostSupermarketAccess =
    baselineSupermarket.count > 0 && supermarket.count === 0;
  const lostConvenienceAccess =
    baselineConvenience.count > 0 && convenience.count === 0;

  return {
    supermarketTime: supermarket.time,
    convenienceTime: convenience.time,
    supermarketIndex: supermarket.index,
    convenienceIndex: convenience.index,
    supermarketCount: supermarket.count,
    convenienceCount: convenience.count,
    difference:
      supermarket.time !== null && convenience.time !== null
        ? supermarket.time - convenience.time
        : null,
    baselineSupermarketTime: baselineSupermarket.time,
    baselineConvenienceTime: baselineConvenience.time,
    baselineSupermarketCount: baselineSupermarket.count,
    baselineConvenienceCount: baselineConvenience.count,
    supermarketAccess: supermarket.count > 0,
    convenienceAccess: convenience.count > 0,
    lostSupermarketAccess,
    lostConvenienceAccess,
    lostAccess:
      impactGroup === "supermarket"
        ? lostSupermarketAccess
        : lostConvenienceAccess,
    impactGroup,
    impactMinutes,
    becameUnreachable,
    hasImpact:
      becameUnreachable || (impactMinutes !== null && impactMinutes > 1e-6),
  };
}

export function getMetricsForCells(cells, stores, options = {}) {
  return cells.map((cell) => ({
    id: cell.id,
    center: cell.center,
    cell,
    ...getCellMetrics(cell, stores, options),
  }));
}

export function mean(values) {
  const numbers = values.filter(validTime);
  return numbers.length
    ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length
    : null;
}

export function median(values) {
  const numbers = values.filter(validTime).sort((a, b) => a - b);
  if (!numbers.length) return null;
  const middle = Math.floor(numbers.length / 2);
  return numbers.length % 2
    ? numbers[middle]
    : (numbers[middle - 1] + numbers[middle]) / 2;
}

/** Coverage percentages describe origin grid cells, never population. */
export function summarizeMetrics(metrics) {
  const total = metrics.length;
  const supermarketCovered = metrics.filter(
    (value) => value.supermarketCount > 0,
  ).length;
  const convenienceCovered = metrics.filter(
    (value) => value.convenienceCount > 0,
  ).length;
  const bothCovered = metrics.filter(
    (value) => value.supermarketCount > 0 && value.convenienceCount > 0,
  ).length;
  const neitherCovered = metrics.filter(
    (value) => value.supermarketCount === 0 && value.convenienceCount === 0,
  ).length;
  const supermarketSingleChoice = metrics.filter(
    (value) => value.supermarketCount === 1,
  ).length;
  const supermarketMultipleChoices = metrics.filter(
    (value) => value.supermarketCount >= 2,
  ).length;
  const pct = (count) => (total ? (count / total) * 100 : 0);
  const impactValues = metrics
    .map((value) => value.impactMinutes)
    .filter(validTime);
  const summary = {
    total,
    totalCells: total,
    gridCount: total,
    supermarketCovered,
    convenienceCovered,
    bothCovered,
    neitherCovered,
    supermarketSingleChoice,
    supermarketMultipleChoices,
    supermarketCoveragePct: pct(supermarketCovered),
    convenienceCoveragePct: pct(convenienceCovered),
    bothCoveragePct: pct(bothCovered),
    supermarketMultipleChoicesPct: pct(supermarketMultipleChoices),
    supermarketSingleChoicePct: pct(supermarketSingleChoice),
    meanSupermarketTime: mean(metrics.map((value) => value.supermarketTime)),
    meanConvenienceTime: mean(metrics.map((value) => value.convenienceTime)),
    medianSupermarketTime: median(
      metrics.map((value) => value.supermarketTime),
    ),
    medianConvenienceTime: median(
      metrics.map((value) => value.convenienceTime),
    ),
    lostAccessCount: metrics.filter((value) => value.lostAccess).length,
    lostSupermarketAccessCount: metrics.filter(
      (value) => value.lostSupermarketAccess,
    ).length,
    lostConvenienceAccessCount: metrics.filter(
      (value) => value.lostConvenienceAccess,
    ).length,
    affectedCells: metrics.filter((value) => value.hasImpact).length,
    becameUnreachableCount: metrics.filter((value) => value.becameUnreachable)
      .length,
    meanImpactMinutes: mean(impactValues),
    maxImpactMinutes: impactValues.length ? Math.max(...impactValues) : null,
    comparableCells: metrics.filter(
      (value) =>
        value.supermarketTime !== null && value.convenienceTime !== null,
    ).length,
    supermarketCloser: metrics.filter(
      (value) => value.difference !== null && value.difference < -0.1,
    ).length,
    convenienceCloser: metrics.filter(
      (value) => value.difference !== null && value.difference > 0.1,
    ).length,
  };
  // Short aliases retain the same explicit percentage units.
  return {
    ...summary,
    supermarketCoverage: summary.supermarketCoveragePct,
    convenienceCoverage: summary.convenienceCoveragePct,
  };
}

const validCoordinate = (point) =>
  Array.isArray(point) &&
  point.length >= 2 &&
  Number.isFinite(point[0]) &&
  Number.isFinite(point[1]) &&
  Math.abs(point[0]) <= 180 &&
  Math.abs(point[1]) <= 90;
const sameCoordinate = (a, b) =>
  Math.abs(a[0] - b[0]) < 1e-8 && Math.abs(a[1] - b[1]) < 1e-8;

function haversineKm(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const q =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return (
    6371.0088 * 2 * Math.atan2(Math.sqrt(q), Math.sqrt(Math.max(0, 1 - q)))
  );
}

/** Follow the saved next-node tree. Invalid, incomplete, or cyclic chains return null. */
export function reconstructRouteDetails(cell, storeIndex, stores, network) {
  if (
    !cell ||
    !network ||
    !Number.isInteger(storeIndex) ||
    storeIndex < 0 ||
    storeIndex >= stores.length
  )
    return null;
  if (!validTime(cell.times?.[storeIndex])) return null;
  const nodes = network.nodes;
  const parents = network.parents?.[storeIndex];
  const target = network.storeNodes?.[storeIndex];
  const origin = cell.node;
  const validNode = (node) =>
    Number.isInteger(node) &&
    node >= 0 &&
    node < nodes?.length &&
    validCoordinate(nodes[node]);
  if (
    !Array.isArray(nodes) ||
    !Array.isArray(parents) ||
    !validNode(origin) ||
    !validNode(target)
  )
    return null;
  const networkPath = [];
  const visited = new Set();
  let current = origin;
  while (current !== target) {
    if (!validNode(current) || visited.has(current)) return null;
    visited.add(current);
    networkPath.push(nodes[current]);
    current = parents[current];
  }
  networkPath.push(nodes[target]);
  const center = cell.center;
  const destination = stores[storeIndex].coordinates;
  if (!validCoordinate(center) || !validCoordinate(destination)) return null;
  const path = [];
  const append = (point) => {
    if (!path.length || !sameCoordinate(path[path.length - 1], point))
      path.push(point);
  };
  append(center);
  networkPath.forEach(append);
  append(destination);
  const connectors = [];
  if (!sameCoordinate(center, networkPath[0]))
    connectors.push([center, networkPath[0]]);
  if (!sameCoordinate(networkPath[networkPath.length - 1], destination))
    connectors.push([networkPath[networkPath.length - 1], destination]);
  const distanceKm = path
    .slice(1)
    .reduce((sum, point, index) => sum + haversineKm(path[index], point), 0);
  return {
    path,
    networkPath,
    connectors,
    storeIndex,
    distanceKm,
    minutes: finiteOrNull(cell.times[storeIndex]),
  };
}

export function reconstructRoute(cell, storeIndex, stores, network) {
  return (
    reconstructRouteDetails(cell, storeIndex, stores, network)?.path ?? null
  );
}

export const buildRoute = reconstructRoute;

export function formatMinutes(value, digits = 1) {
  return validTime(value) ? `${value.toFixed(digits)} min` : "No route";
}
