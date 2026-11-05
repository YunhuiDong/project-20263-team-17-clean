/** Shared, explicit treatment of sparse citywide OD data and population-weighted tract aggregation. */
export const GROUPS = ['supermarket', 'convenience'];
export const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
export function haversine(a, b) {
  if (!a || !b) return null;
  const rad = Math.PI / 180;
  const dlat = (b[1] - a[1]) * rad, dlon = (b[0] - a[0]) * rad;
  const z = Math.sin(dlat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dlon / 2) ** 2;
  return 6371008.8 * 2 * Math.asin(Math.min(1, Math.sqrt(z)));
}
export function originWeight(origin) {
  return isNumber(origin.weight) && origin.weight >= 0 ? origin.weight : 1;
}
export function tripFromRaw(raw, stores, origin) {
  if (!raw) return null;
  const index = Array.isArray(raw) ? raw[0] : (raw.storeIndex ?? raw.index);
  const store = stores[index];
  const minutes = Array.isArray(raw) ? raw[1] : (raw.minutes ?? raw.timeMinutes ?? raw.time);
  if (!store || !isNumber(minutes) || minutes < 0) return null;
  const distanceM = Array.isArray(raw) ? raw[2] : (raw.distanceM ?? raw.networkDistanceM);
  const signalCount = Array.isArray(raw) ? raw[3] : raw.signalCount;
  return {
    ...(Array.isArray(raw) ? {} : raw), storeIndex: index, store,
    minutes, baseMinutes: minutes, distanceM: isNumber(distanceM) ? distanceM : minutes * 80,
    signalCount: isNumber(signalCount) ? signalCount : 0,
    directDistanceM: Array.isArray(raw) && isNumber(raw[4]) ? raw[4] : !Array.isArray(raw) && isNumber(raw.directDistanceM)
      ? raw.directDistanceM : haversine(origin.coordinates, store.coordinates),
  };
}
export function getOriginAccess(origin, stores, group, options = {}) {
  const { threshold = 15, excludedStoreId = null, waitSeconds = 0, maxBudget = 30 } = options;
  const candidates = new Map();
  const add = (raw) => {
    const trip = tripFromRaw(raw, stores, origin);
    if (trip && trip.store.group === group && trip.store.id !== excludedStoreId) {
      trip.minutes = trip.baseMinutes + trip.signalCount * waitSeconds / 60;
      const previous = candidates.get(trip.storeIndex);
      if (!previous || previous.minutes > trip.minutes || (!Array.isArray(raw) && previous.minutes === trip.minutes)) candidates.set(trip.storeIndex, trip);
    }
  };
  (origin.times || []).forEach(add);
  const precomputed = origin.nearest?.[group];
  if (precomputed) add(precomputed);
  const ordered = [...candidates.values()].sort((a, b) => a.minutes - b.minutes || a.storeIndex - b.storeIndex);
  const best = ordered[0] || null;
  const count = ordered.filter(t => t.minutes <= threshold).length;
  let status = best ? 'ok' : (precomputed?.status || origin.status || 'over-budget');
  const connectorState = [origin.status, origin.routingStatus, origin.connectorStatus, precomputed?.status].filter(value => typeof value === 'string').join(' ');
  if ((!best && !precomputed && !origin.routingStatus && !origin.status) || /unverified|unresolved|invalid|missing/i.test(connectorState)) return { status: 'unverified-connector', minutes: null, count: 0, best: null, reaches: false, unknown: true };
  // Sparse candidates are complete only to maxBudget. With waits or a removed nearest store,
  // a larger value is a lower-bound classification, not an exact new nearest time.
  const changed = waitSeconds > 0 || (precomputed && stores[precomputed.storeIndex]?.id === excludedStoreId);
  if (best && changed && best.minutes > maxBudget) status = 'over-budget';
  if (!best && !/disconnect|unreach|no.route/i.test(status)) status = 'over-budget';
  return {
    status, minutes: status === 'over-budget' ? null : best?.minutes ?? null,
    count, best, reaches: count > 0, unknown: false,
    directMinutes: best && isNumber(best.directDistanceM) ? best.directDistanceM / 80 : null,
    detourRatio: best && best.directDistanceM > 1 ? best.distanceM / best.directDistanceM : null,
  };
}
function weightedMean(rows, getValue) {
  let sum = 0, weight = 0, missingWeight = 0;
  for (const row of rows) {
    const w = originWeight(row.origin), value = getValue(row);
    if (isNumber(value)) { sum += value * w; weight += w; } else missingWeight += w;
  }
  return { value: missingWeight === 0 && weight > 0 ? sum / weight : null, knownValue: weight > 0 ? sum / weight : null, weight, missingWeight };
}
export function buildTractMetrics(atlas, options = {}) {
  const stores = atlas.stores || [], origins = atlas.origins || [];
  const rowsByTract = new Map();
  const allRows = origins.map(origin => {
    const row = { origin, supermarket: getOriginAccess(origin, stores, 'supermarket', options), convenience: getOriginAccess(origin, stores, 'convenience', options) };
    const id = String(origin.tractId);
    if (!rowsByTract.has(id)) rowsByTract.set(id, []);
    rowsByTract.get(id).push(row);
    return row;
  });
  const features = atlas.tracts?.features || atlas.tracts || [];
  const metrics = features.map(feature => {
    const props = feature.properties || feature, id = String(props.id ?? props.geoid ?? feature.id);
    const rows = rowsByTract.get(id) || [];
    const totalWeight = rows.reduce((sum, row) => sum + originWeight(row.origin), 0);
    const result = { id, name: props.name || `Tract ${id.slice(-6)}`, population: props.population2020, feature, rows, originCount: rows.length, totalWeight };
    for (const group of GROUPS) {
      const mean = weightedMean(rows, row => row[group].minutes);
      const direct = weightedMean(rows, row => row[group].directMinutes);
      const reachableWeight = rows.reduce((sum, row) => sum + (row[group].reaches ? originWeight(row.origin) : 0), 0);
      const choices = weightedMean(rows, row => row[group].unknown ? null : row[group].count);
      const allOver = rows.length > 0 && rows.every(row => row[group].status === 'over-budget');
      result[group] = {
        minutes: mean.value, directMinutes: direct.value, knownMinutes: mean.knownValue,
        status: !rows.length ? 'no-origins' : allOver ? 'over-budget' : mean.missingWeight ? 'partial' : 'ok',
        coverage: totalWeight > 0 ? reachableWeight / totalWeight : null,
        reachableWeight, unknownWeight: rows.reduce((sum, row) => sum + (row[group].unknown ? originWeight(row.origin) : 0), 0), disconnectedWeight: rows.reduce((sum, row) => sum + (/disconnect|unreach|no.route/i.test(row[group].status) ? originWeight(row.origin) : 0), 0), censoredWeight: rows.reduce((sum, row) => sum + (row[group].status === 'over-budget' ? originWeight(row.origin) : 0), 0), choices: choices.value,
        detourRatio: mean.value !== null && direct.value > 0 ? mean.value / direct.value : null,
      };
    }
    if (options.selectedStoreId) {
      const index = stores.findIndex(store => store.id === options.selectedStoreId);
      result.catchmentShare = totalWeight && options.selectedStoreId !== options.excludedStoreId ? rows.reduce((sum, row) => {
        const raw = (row.origin.times || []).find(raw => (Array.isArray(raw) ? raw[0] : raw.storeIndex) === index);
        const trip = tripFromRaw(raw, stores, row.origin);
        return sum + (trip && trip.minutes + trip.signalCount * (options.waitSeconds || 0) / 60 <= (options.threshold || 15) ? originWeight(row.origin) : 0);
      }, 0) / totalWeight : 0;
    }
    return result;
  });
  return { metrics, byId: new Map(metrics.map(m => [m.id, m])), allRows };
}
export function summarizeAtlas(analysis, group = 'supermarket') {
  const rows = analysis.allRows;
  const totalWeight = rows.reduce((sum, row) => sum + originWeight(row.origin), 0);
  const accessible = rows.reduce((sum, row) => sum + (row[group].reaches ? originWeight(row.origin) : 0), 0);
  const alternatives = rows.reduce((sum, row) => sum + (row[group].count >= 2 ? originWeight(row.origin) : 0), 0);
  const unknownWeight = rows.reduce((sum, row) => sum + (row[group].unknown ? originWeight(row.origin) : 0), 0);
  return { totalWeight, unknownWeight, assessedWeight: totalWeight - unknownWeight, coverage: totalWeight ? accessible / totalWeight : null, alternatives: totalWeight ? alternatives / totalWeight : null };
}
export function formatMinutes(value, status = 'ok') {
  if (isNumber(value)) return `${value.toFixed(1)} min`;
  if (status === 'over-budget') return '>30 min';
  if (status === 'no-origins') return 'No residential sample';
  if (status === 'partial') return 'Mixed / incomplete routes';
  if (/disconnect|unreach|no.route/i.test(status)) return 'No connected route';
  return 'Incomplete access data';
}
export function assetUrl(path) {
  if (!path) return null;
  if (/^https?:/.test(path)) return path;
  const clean = path.replace(/^\/+/, '').replace(/^data\/la\//, '');
  return `${import.meta.env?.BASE_URL || '/'}data/la/${clean}`;
}
export function routeMinutes(route, waitSeconds = 0) {
  const base = route?.minutes ?? route?.timeMinutes;
  return isNumber(base) ? base + (route.signalCount || 0) * waitSeconds / 60 : null;
}
/** Only draw selected-origin geometry when its destination still matches the current model. */
export function selectRouteDetails(routes, stores, rows, { group, selectedStoreId = null, selectedOriginId = null, excludedStoreId = null, threshold = 30, waitSeconds = 0 } = {}) {
  const selected = (routes || []).filter(route => {
    const store = stores[route.storeIndex] || stores.find(s => s.id === route.storeId);
    if (!store || store.id === excludedStoreId) return false;
    if (selectedStoreId) {
      const minutes = routeMinutes(route, waitSeconds);
      return store.id === selectedStoreId && isNumber(minutes) && minutes <= threshold;
    }
    const routeGroup = route.group || store.group;
    if (routeGroup !== group || (selectedOriginId && route.originId !== selectedOriginId)) return false;
    const best = rows.find(row => row.origin.id === route.originId)?.[routeGroup]?.best;
    return best && (route.storeId === best.store.id || route.storeIndex === best.storeIndex);
  });
  return selected.slice(0, selectedStoreId ? 20 : 5);
}
