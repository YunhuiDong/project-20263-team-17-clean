// Computed research facts for the local NYC evidence pack and writing framework.
import fs from 'node:fs/promises';
import {buildTractMetrics, summarizeAtlas, summarizeBoroughs, isNumber} from '../../../src/lib/cityAnalysis.js';
import {summarizeMethods} from '../../../src/lib/methodSummary.js';

const dir = 'public/data/nyc';
const atlas = JSON.parse(await fs.readFile(`${dir}/atlas.json`, 'utf8'));
if(atlas.meta.schemaVersion>=3)atlas.origins=(await Promise.all(atlas.tracts.features.map(f=>fs.readFile(`${dir}/tracts/${f.properties.id}.json`,'utf8')))).flatMap(text=>JSON.parse(text).origins);
const sourceValidation = JSON.parse(await fs.readFile('docs/nyc/validation/source-validation.json', 'utf8'));
const validation = JSON.parse(await fs.readFile(`${dir}/validation.json`, 'utf8'));
let benchmark = {attempted:0, succeeded:0};
try { benchmark = JSON.parse(await fs.readFile(`${dir}/benchmark.json`, 'utf8')); } catch {}
const groups = ['supermarket', 'convenience'];
const settings = {threshold:15, waitSeconds:0, maxBudget:30};
const analysis = buildTractMetrics(atlas, settings);
const summary = Object.fromEntries(groups.map(g => [g, summarizeAtlas(analysis, g)]));
const boroughRows = summarizeBoroughs(analysis, atlas.meta.boroughs).map(row => ({
  ...row, name:row.borough, populationWeight:row.totalWeight,
}));
const candidates = analysis.metrics.filter(t => t.originCount > 1 && isNumber(t.supermarket.minutes)
  && t.supermarket.minutes > 3 && t.supermarket.minutes < 25
  && t.supermarket.detourRatio > 1.1 && t.supermarket.detourRatio < 4)
  .sort((a,b) => b.supermarket.detourRatio-a.supermarket.detourRatio);
const hasBuildingConflict = r => r.origin.naiveConnectorPath && r.origin.naiveConnectorObstacles?.includes('building-interior')
  && r.supermarket.best && isNumber(r.supermarket.minutes) && r.supermarket.minutes < 25;
// Frozen illustrative access case: no proxy shift or inferred shop door, an actual
// rejected building-interior candidate, and a longer geometry-cleared approach.
// This is a legible inspection example, not a representative effect-size estimate.
const selected = analysis.byId.get('36047019100') || candidates.find(t => t.rows.some(hasBuildingConflict))
  || candidates[0] || analysis.metrics.find(t => t.originCount > 1 && isNumber(t.supermarket.minutes));
const eligibleRows = selected?.rows.filter(r => r.supermarket.best && isNumber(r.supermarket.minutes)) || [];
const selectedRow = eligibleRows.find(r => r.origin.id === '36047019100-1') || eligibleRows.find(hasBuildingConflict)
  || eligibleRows.sort((a,b) => (b.supermarket.detourRatio||0)-(a.supermarket.detourRatio||0))[0];
const sensitivity = [];
for (const threshold of [10,15,20,30]) for (const waitSeconds of [0,15,30]) {
  const a = buildTractMetrics(atlas,{threshold,waitSeconds,maxBudget:30});
  sensitivity.push({threshold,waitSeconds,...Object.fromEntries(groups.map(g => [g,summarizeAtlas(a,g)]))});
}
const metadataSources = [...(atlas.meta.sources || [])];
if (atlas.meta.networkSource?.url && !metadataSources.some(s => s.url === atlas.meta.networkSource.url)) {
  metadataSources.push(atlas.meta.networkSource);
}
const out = {
  generatedAt:new Date().toISOString(), city:'New York City', scope:atlas.meta.scope,
  meta:atlas.meta, sources:metadataSources, sourceValidation,
  methodSummary:summarizeMethods(atlas, benchmark),
  tractCount:atlas.tracts.features.length, populatedTractCount:analysis.metrics.filter(t => t.originCount > 0).length,
  originCount:atlas.origins.length, storeCount:atlas.stores.length,
  representedPopulation:summary.supermarket.totalWeight, summary, boroughRows, sensitivity, validation, benchmark,
  selectedTractId:selected?.id, selectedTractName:selected?.name, selectedOriginId:selectedRow?.origin.id,
  selectedStoreId:selectedRow?.supermarket.best?.store.id,
  selectedCase:selectedRow ? {origin:selectedRow.origin, store:selectedRow.supermarket.best.store,
    tractMinutes:selected.supermarket.minutes, tractDirectMinutes:selected.supermarket.directMinutes,
    tractDetourRatio:selected.supermarket.detourRatio,
    minutes:selectedRow.supermarket.minutes, directMinutes:selectedRow.supermarket.directMinutes,
    detourRatio:selectedRow.supermarket.detourRatio, distanceM:selectedRow.supermarket.best.distanceM,
    naiveConnectorDistanceM:selectedRow.origin.naiveConnectorDistanceM,
    acceptedConnectorDistanceM:selectedRow.origin.connectorDistanceM,
    connectorCorrectionM:selectedRow.origin.connectorDistanceM-selectedRow.origin.naiveConnectorDistanceM,
    originShiftM:selectedRow.origin.proxyShiftM,
    interpretation:'Illustrative route inspection. A detour ratio alone does not identify its physical cause.'} : null,
  aggregationRows:(selected?.rows||[]).map(row => ({id:row.origin.id, weight:row.origin.weight,
    minutes:row.supermarket.minutes, status:row.supermarket.status})),
  coverageBars:groups.map(g => ({name:g==='supermarket'?'Supermarkets':'Convenience',value:+(summary[g].coverage*100).toFixed(1)})),
  validationRows:[
    ['Census population weights',`${summary.supermarket.totalWeight.toLocaleString()} conserved`],
    ['Nearest paths checked',String(validation.nearestPathsChecked)],
    ['Maximum distance-accounting difference',`${validation.maximumDistanceAccountingErrorM} m`],
    ['Independent routing-engine comparison',`${benchmark.succeeded}/${benchmark.attempted} routes`],
    ['Field time observations','No observed trip-time dataset supplied'],
  ],
};
await fs.writeFile('docs/nyc/review/results.json',JSON.stringify(out,null,2)+'\n');
await fs.writeFile('docs/nyc/validation/results-summary.json',JSON.stringify({city:out.city,generatedAt:out.generatedAt,
  tractCount:out.tractCount,originCount:out.originCount,storeCount:out.storeCount,
  representedPopulation:out.representedPopulation,summary,boroughRows,sensitivity,
  validation,methodSummary:out.methodSummary,benchmark:{attempted:benchmark.attempted,succeeded:benchmark.succeeded,
    meanAbsoluteDifferenceMinutes:benchmark.meanAbsoluteDifferenceMinutes,isFieldValidation:false}},null,2)+'\n');
console.log(JSON.stringify({tracts:out.tractCount,origins:out.originCount,stores:out.storeCount,summary,boroughRows,
  selectedTractId:out.selectedTractId,selectedOriginId:out.selectedOriginId,selectedStoreId:out.selectedStoreId},null,2));
