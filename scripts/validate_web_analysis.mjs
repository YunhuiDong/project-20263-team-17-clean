#!/usr/bin/env node
/** Independent full-data regression: reconstruct from shipped tract chunks. */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {buildTractMetrics,buildWebAnalysis,summarizeAtlas,summarizeBoroughs,GROUPS,GROUP_METRIC_FIELDS,WEB_THRESHOLDS,WEB_WAITS} from '../src/lib/cityAnalysis.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2),root=args.includes('--root')?path.resolve(args[args.indexOf('--root')+1]):path.join(ROOT,'public/data/nyc');
const read=name=>JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
const atlas=read('atlas.json'),details=atlas.tracts.features.map(f=>read(`tracts/${f.properties.id}.json`));
const full={...atlas,origins:details.flatMap(d=>d.origins)};
assert.equal(full.origins.length,atlas.meta.originCount);
const tractIndex=new Map(atlas.tracts.features.map((f,i)=>[String(f.properties.id),i]));
const allContributions=atlas.stores.map(s=>read(`routes/${s.id}.json`).contributions);
const originContributions=full.origins.map(()=>[]),cursors=atlas.stores.map(()=>0);
full.origins.forEach((origin,oi)=>{
  for(const raw of origin.times){
    const [si,minutes,,signals]=raw,row=allContributions[si][cursors[si]++];
    assert.ok(row,'Missing destination catchment contribution');
    assert.deepEqual(row.slice(0,4),[tractIndex.get(String(origin.tractId)),origin.weight,minutes,signals]);
    originContributions[oi].push(row);
  }
});
allContributions.forEach((rows,si)=>assert.equal(cursors[si],rows.length,'Unexpected destination catchment contribution'));
const close=(actual,expected,label)=>{
  if(typeof expected==='number'){assert.equal(typeof actual,'number',label);assert.ok(Math.abs(actual-expected)<=1e-8*Math.max(1,Math.abs(expected)),`${label}: ${actual} != ${expected}`);}
  else if(Array.isArray(expected)){assert.equal(actual.length,expected.length,label);expected.forEach((v,i)=>close(actual[i],v,`${label}[${i}]`));}
  else if(expected&&typeof expected==='object')for(const key of Object.keys(expected))close(actual[key],expected[key],`${label}.${key}`);
  else assert.equal(actual,expected,label);
};
const compare=(runtime,legacy,label)=>{
  assert.equal(runtime.metrics.length,legacy.metrics.length);
  for(let i=0;i<legacy.metrics.length;i++)for(const group of GROUPS)for(const key of GROUP_METRIC_FIELDS)close(runtime.metrics[i][group][key],legacy.metrics[i][group][key],`${label}.${i}.${group}.${key}`);
  for(const group of GROUPS)close(summarizeAtlas(runtime,group),summarizeAtlas(legacy,group),`${label}.summary.${group}`);
  close(summarizeBoroughs(runtime),summarizeBoroughs(legacy,atlas.meta.boroughs),`${label}.boroughs`);
};
const storeId='1547044',storeIndex=atlas.stores.findIndex(s=>s.id===storeId),storeDetail=read(`routes/${storeId}.json`);
const tractId='36047019100',tractDetail=details.find(d=>d.origins.some(o=>o.tractId===tractId));
let scenarios=0,closures=0,catchments=0;
for(const waitSeconds of WEB_WAITS)for(const threshold of WEB_THRESHOLDS){
  const settings={threshold,waitSeconds,selectedTractId:tractId,tractDetail},scenario=read(`scenarios/${threshold}-${waitSeconds}.json`);
  assert.equal(scenario.threshold,threshold);assert.equal(scenario.waitSeconds,waitSeconds);
  const legacy=buildTractMetrics(full,settings),runtime=buildWebAnalysis(atlas,scenario,settings);
  compare(runtime,legacy,`${threshold}/${waitSeconds}`);scenarios++;
  const bit=1<<(WEB_WAITS.indexOf(waitSeconds)*WEB_THRESHOLDS.length+WEB_THRESHOLDS.indexOf(threshold));
  // Every store's closure masks are checked against raw origin-level candidates,
  // rather than merely sampling a handful of successful destination chunks.
  legacy.allRows.forEach((row,oi)=>{
    row.origin.times.forEach((raw,ri)=>{
      const [si,minutes,,signals]=raw,group=atlas.stores[si].group,nearest=row.origin.nearest[group],contribution=originContributions[oi][ri];
      let effective=minutes+signals*waitSeconds/60;
      if(nearest?.storeIndex===si)effective=Math.min(effective,nearest.minutes+(nearest.signalCount||0)*waitSeconds/60);
      const reaches=!row[group].unknown&&effective<=threshold;
      assert.equal(Boolean(contribution[4]&bit),reaches&&row[group].count===1);
      assert.equal(Boolean(contribution[5]&bit),reaches&&row[group].count===2);
      assert.equal(Boolean(contribution[6]&bit),reaches);
    });
  });
  const closed=buildWebAnalysis(atlas,scenario,{...settings,excludedStoreId:storeId,closureDetail:storeDetail});
  compare(closed,buildTractMetrics(full,{...settings,excludedStoreId:storeId}),`closure ${threshold}/${waitSeconds}`);closures++;
  const caught=buildWebAnalysis(atlas,scenario,{...settings,selectedStoreId:storeId,storeDetail});
  const expected=new Map();
  for(const origin of full.origins){const trip=origin.times.find(t=>t[0]===storeIndex);if(trip&&trip[1]+trip[3]*waitSeconds/60<=threshold)expected.set(origin.tractId,(expected.get(origin.tractId)||0)+origin.weight);}
  for(const metric of caught.metrics)close(metric.catchmentShare,metric.totalWeight?(expected.get(metric.id)||0)/metric.totalWeight:0,`catchment ${metric.id}`);
  catchments++;
}
// A second category and a non-default tract guard against category/id-specific patches.
const other=atlas.stores.find(s=>s.group!==atlas.stores[storeIndex].group&&read(`routes/${s.id}.json`).nearestPatches?.['30']?.length);
if(other){const threshold=30,waitSeconds=30,scenario=read('scenarios/30-30.json'),closureDetail=read(`routes/${other.id}.json`);
  compare(buildWebAnalysis(atlas,scenario,{threshold,waitSeconds,excludedStoreId:other.id,closureDetail}),buildTractMetrics(full,{threshold,waitSeconds,excludedStoreId:other.id}),'second category closure');closures++;}
const report={passed:true,atlasSha256:createHash('sha256').update(fs.readFileSync(path.join(root,'atlas.json'))).digest('hex'),scenarioComparisons:scenarios,closureComparisons:closures,catchmentComparisons:catchments,origins:full.origins.length,
  storeContributionPairsChecked:cursors.reduce((a,b)=>a+b,0),storeScenarioMaskComparisons:cursors.reduce((a,b)=>a+b,0)*scenarios,
  validation:'All 18 deployed tract, city, borough summaries are recomputed from every lazy OD record. Store-removal and catchment results are compared with the complete authoritative model. No raw downloads or old validation reports are used.'};
if(args.includes('--report'))fs.writeFileSync(path.resolve(args[args.indexOf('--report')+1]),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
