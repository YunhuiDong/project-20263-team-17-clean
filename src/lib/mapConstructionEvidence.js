const finite = value => typeof value === 'number' && Number.isFinite(value);
const validWeight = value => finite(value) && value >= 0;

/** Recompute the selected tract's displayed aggregation, without changing the model. */
export function mapConstructionEvidence(metric, group) {
  if (!metric) return {state:'no-selection', rows:[]};
  const expectedCount = metric.originCount;
  const expectedWeight = metric.totalWeight;
  if (expectedCount === 0 && expectedWeight === 0) return {state:'no-population', rows:[], totalWeight:0};
  const sourceRows = (metric.rows || []).filter(row => String(row.origin?.tractId) === String(metric.id));
  const validWeights = sourceRows.every(row => validWeight(row.origin?.weight));
  const totalWeight = validWeights ? sourceRows.reduce((sum, row) => sum + row.origin.weight, 0) : null;
  const uniqueIds = new Set(sourceRows.map(row => row.origin?.id));
  const completeInput = finite(expectedCount) && expectedCount > 0 && sourceRows.length === expectedCount &&
    uniqueIds.size === expectedCount && validWeight(expectedWeight) && validWeights &&
    Math.abs(totalWeight - expectedWeight) <= 1e-6;
  if (!completeInput) return {state:'not-ready', rows:[], expectedCount, expectedWeight};
  const rows = sourceRows.map((row, index) => {
    const access = row[group] || {};
    const minutes = finite(access.minutes) && access.minutes >= 0 ? access.minutes : null;
    return {id:row.origin.id, index:index + 1, weight:row.origin.weight, minutes,
      weightedMinutes:minutes === null ? null : row.origin.weight * minutes,
      status:access.status || 'missing', unknown:Boolean(access.unknown), reaches:Boolean(access.reaches),
      storeName:minutes === null ? null : access.best?.store?.name || null};
  });
  const numerator = rows.reduce((sum, row) => sum + (row.weightedMinutes ?? 0), 0);
  const missingWeight = rows.reduce((sum, row) => sum + (row.minutes === null ? row.weight : 0), 0);
  const unknownWeight = rows.reduce((sum, row) => sum + (row.unknown ? row.weight : 0), 0);
  const reachedWeight = rows.reduce((sum, row) => sum + (row.reaches ? row.weight : 0), 0);
  return {state:'ready', rows, totalWeight, numerator, missingWeight, unknownWeight, reachedWeight,
    mean:totalWeight > 0 && missingWeight === 0 ? numerator / totalWeight : null,
    coverage:totalWeight > 0 ? reachedWeight / totalWeight : null};
}
