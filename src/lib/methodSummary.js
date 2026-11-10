/** Describe the frozen inputs without changing the routing or access results. */
const finite = value => typeof value === 'number' && Number.isFinite(value);

/** Type-7 sample quantile: linear interpolation at (n - 1) * p. */
export function sampleQuantile(values, probability) {
  if (!finite(probability) || probability < 0 || probability > 1) return null;
  const ordered = values.filter(finite).slice().sort((a, b) => a - b);
  if (!ordered.length) return null;
  const position = (ordered.length - 1) * probability;
  const lower = Math.floor(position), upper = Math.ceil(position);
  return ordered[lower] + (ordered[upper] - ordered[lower]) * (position - lower);
}

export function summarizeMethods(atlas, benchmark = null) {
  const origins = atlas?.origins || [], stores = atlas?.stores || [], meta = atlas?.meta || {};
  // The overview stores the summary for every origin. A selected tract chunk is
  // deliberately only a local subset and must not change citywide uncertainty.
  if (meta.methodSummary) return {...meta.methodSummary, validation: {
    ...meta.methodSummary.validation,
    referenceAttempted: benchmark?.attempted ?? meta.methodSummary.validation?.referenceAttempted ?? null,
    referenceSucceeded: benchmark?.succeeded ?? meta.methodSummary.validation?.referenceSucceeded ?? null,
    referenceMeanAbsoluteDifferenceMinutes: finite(benchmark?.meanAbsoluteDifferenceMinutes)
      ? benchmark.meanAbsoluteDifferenceMinutes : meta.methodSummary.validation?.referenceMeanAbsoluteDifferenceMinutes ?? null,
    isFieldValidation: false,
  }};
  const populatedTracts = new Set(origins.map(origin => String(origin.tractId)));
  // Zero shifts are intentionally excluded from the conditional distribution.
  const relocated = origins.filter(origin => finite(origin.proxyShiftM) && origin.proxyShiftM > 0);
  const shifts = relocated.map(origin => origin.proxyShiftM);
  const radiusOrigins = origins.filter(origin => finite(origin.populationWeightedRadiusM) && finite(origin.weight) && origin.weight > 0);
  const radiusWeight = radiusOrigins.reduce((sum, origin) => sum + origin.weight, 0);
  const statusCounts = stores.reduce((counts, store) => {
    const status = store.connectorStatus || 'not-recorded';
    counts[status] = (counts[status] || 0) + 1;
    return counts;
  }, {});
  const unresolved = value => /unresolved|unverified|invalid|missing/.test(value || '');
  return {
    originCount: origins.length,
    storeCount: stores.length,
    tractCount: atlas?.tracts?.features?.length || 0,
    noOriginTractCount: (atlas?.tracts?.features || []).filter(feature => !populatedTracts.has(String(feature.properties.id))).length,
    representedWeight: origins.reduce((sum, origin) => sum + (finite(origin.weight) && origin.weight >= 0 ? origin.weight : 0), 0),
    clusterRadiusPopulationWeightedMeanM: radiusWeight ? radiusOrigins.reduce((sum, origin) => sum + origin.populationWeightedRadiusM * origin.weight, 0) / radiusWeight : null,
    originClustersPerTract: meta.originsPerTractMaximum || 5,
    relocatedOriginCount: relocated.length,
    relocatedOriginFraction: origins.length ? relocated.length / origins.length : null,
    relocatedShiftMedianM: sampleQuantile(shifts, .5),
    relocatedShiftP95M: sampleQuantile(shifts, .95),
    relocatedShiftMaxM: shifts.length ? shifts.reduce((maximum, value) => Math.max(maximum, value), 0) : null,
    shiftedOver100MCount: shifts.filter(value => value > 100).length,
    unrecordedShiftOriginCount: origins.filter(origin => !finite(origin.proxyShiftM)).length,
    unresolvedOriginCount: origins.filter(origin => unresolved(origin.routingStatus) || unresolved(origin.connectorStatus)).length,
    storeStatusCounts: statusCounts,
    disconnectedOriginsByGroup: Object.fromEntries(['supermarket', 'convenience'].map(group => [group,
      origins.filter(origin => /disconnect|unreach|no.route/.test(origin.nearest?.[group]?.status || '')).length])),
    speedKph: meta.speedKph || 4.8,
    defaultThresholdMinutes: meta.defaultThreshold || 15,
    sparseBudgetMinutes: meta.maximumBudgetMinutes || meta.maxBudget || 30,
    dates: {
      population: meta.populationVintage,
      retailers: meta.retailerUpdatedAt,
      network: meta.networkSource?.osmTimestamp,
      buildings: meta.networkSource?.buildingFootprints?.sourceUpdatedAt,
    },
    validation: {
      nearestPathsChecked: meta.network?.nearestPathsChecked,
      retainedApproachConflicts: meta.network?.endpointGeometryFailures,
      referenceAttempted: benchmark?.attempted ?? null,
      referenceSucceeded: benchmark?.succeeded ?? null,
      referenceMeanAbsoluteDifferenceMinutes: finite(benchmark?.meanAbsoluteDifferenceMinutes) ? benchmark.meanAbsoluteDifferenceMinutes : null,
      isFieldValidation: false,
    },
  };
}
