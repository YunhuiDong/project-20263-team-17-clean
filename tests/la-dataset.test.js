import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTractMetrics,summarizeAtlas} from '../src/lib/laAnalysis.js';
const atlas=JSON.parse(fs.readFileSync(new URL('../public/data/la/atlas.json',import.meta.url),'utf8'));
const publicRoot=path.resolve(new URL('../public',import.meta.url).pathname);
test('citywide atlas keeps all represented population, including unresolved route access',()=>{
  const analysis=buildTractMetrics(atlas,{threshold:15,waitSeconds:0});
  const sourceWeight=atlas.origins.reduce((sum,o)=>sum+o.weight,0);
  const unknownWeight=atlas.origins.filter(o=>o.routingStatus==='unresolved-access').reduce((sum,o)=>sum+o.weight,0);
  assert.equal(sourceWeight,atlas.meta.representedPopulation2020);
  for(const group of ['supermarket','convenience']){
    const summary=summarizeAtlas(analysis,group);
    assert.equal(summary.totalWeight,sourceWeight);assert.equal(summary.unknownWeight,unknownWeight);
    assert(summary.coverage>=0&&summary.coverage<=1);
  }
  for(const t of analysis.metrics.filter(t=>!t.rows.length))assert.equal(t.supermarket.status,'no-origins');
});
test('all lazy origin and destination detail URLs resolve to bundled static files',()=>{
  const seen=new Set();
  for(const row of [...atlas.origins,...atlas.stores]){
    assert.match(row.routeUrl,/^data\/la\/(tracts|routes)\/[\d]+\.json$/);
    if(seen.has(row.routeUrl))continue;seen.add(row.routeUrl);
    assert(fs.existsSync(path.join(publicRoot,row.routeUrl)),`${row.id}: ${row.routeUrl}`);
  }
  assert(seen.size>atlas.tracts.features.length);
});
