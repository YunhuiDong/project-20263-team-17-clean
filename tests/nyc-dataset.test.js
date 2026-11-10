import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {assetUrl,buildTractMetrics,buildWebAnalysis,decodeWebDetail,getOriginAccess,selectRouteDetails,summarizeAtlas,summarizeBoroughs} from '../src/lib/cityAnalysis.js';
const overview=JSON.parse(fs.readFileSync(new URL('../public/data/nyc/atlas.json',import.meta.url),'utf8'));
const publicRoot=fileURLToPath(new URL('../public',import.meta.url));
// Integration checks reconstruct the complete analysis from actual lazy chunks.
const atlas={...overview,origins:overview.meta.schemaVersion>=3?overview.tracts.features.flatMap(f=>JSON.parse(fs.readFileSync(path.join(publicRoot,`data/nyc/tracts/${f.properties.id}.json`),'utf8')).origins):overview.origins};
const groups=['supermarket','convenience'];
const analysis=buildTractMetrics(atlas,{threshold:15,waitSeconds:0});

test('NYC atlas preserves all five borough populations and no-population tracts',()=>{
  const boroughByCounty={'005':'Bronx','047':'Brooklyn','061':'Manhattan','081':'Queens','085':'Staten Island'};
  assert.equal(atlas.meta.cityId,'nyc');assert.equal(atlas.meta.projectedCrs,'EPSG:32618');
  for(const feature of atlas.tracts.features){
    assert.match(feature.properties.id,/^36\d{9}$/);
    assert.equal(feature.properties.borough,boroughByCounty[feature.properties.id.slice(2,5)]);
  }
  const sourceWeight=atlas.origins.reduce((sum,o)=>sum+o.weight,0);
  assert.equal(sourceWeight,8_804_190);assert.equal(sourceWeight,atlas.meta.representedPopulation2020);
  const boroughs=summarizeBoroughs(analysis,atlas.meta.boroughs);
  assert.deepEqual(boroughs.map(b=>b.borough),atlas.meta.boroughs);
  assert.equal(boroughs.reduce((sum,b)=>sum+b.totalWeight,0),sourceWeight);
  assert.equal(boroughs.reduce((sum,b)=>sum+b.tractCount,0),atlas.tracts.features.length);
  for(const group of groups){
    const summary=summarizeAtlas(analysis,group);
    const unknown=analysis.allRows.filter(r=>r[group].unknown).reduce((sum,r)=>sum+r.origin.weight,0);
    assert.equal(summary.totalWeight,sourceWeight);assert.equal(summary.unknownWeight,unknown);
    const boroughAccess=boroughs.reduce((sum,b)=>sum+b[group].coverage*b.totalWeight,0);
    assert(Math.abs(boroughAccess-summary.coverage*sourceWeight)<1e-7);
  }
  const empty=analysis.metrics.filter(m=>!m.originCount);
  assert(empty.length>0);for(const metric of empty)assert.equal(metric.supermarket.status,'no-origins');
});

test('actual NYC sparse pairs and exact nearest summaries retain consistent projected distances and statuses',()=>{
  const unresolved=new Set(atlas.stores.map((s,i)=>s.routingStatus==='unresolved-access'?i:null).filter(i=>i!==null));
  let count=0,disconnected=0;
  for(const row of analysis.allRows){
    const origin=row.origin,seen=new Set();
    assert(Number.isFinite(origin.weight)&&origin.weight>=0);
    for(const raw of origin.times){
      count++;assert.equal(raw.length,5);assert(Number.isInteger(raw[0])&&atlas.stores[raw[0]]);
      assert(!unresolved.has(raw[0]));assert(!seen.has(raw[0]));seen.add(raw[0]);
      assert(raw.slice(1).every(Number.isFinite));assert(raw[1]>=0&&raw[1]<=30.001);
      assert(raw[2]>=0&&raw[4]>=0&&raw[2]+.02>=raw[4]);assert(Number.isInteger(raw[3])&&raw[3]>=0);
      assert(Math.abs(raw[1]-raw[2]/80)<.0007);
    }
    for(const group of groups){
      const nearest=origin.nearest[group],result=row[group];
      if(nearest.status==='ok'||(nearest.status==='over-budget'&&Number.isFinite(nearest.minutes))){
        assert.equal(result.best.storeIndex,nearest.storeIndex,`${origin.id} ${group}`);
        // Independent path accumulations are serialized to milliminute precision.
        assert(Math.abs(result.minutes-nearest.minutes)<=.00101);assert.equal(result.directMinutes,nearest.directDistanceM/80);
        if(nearest.status==='over-budget')assert(nearest.minutes>30);
      }else if(nearest.status==='disconnected'){
        disconnected++;assert.equal(result.unknown,false);assert.equal(result.status,'disconnected');assert.equal(result.minutes,null);
      }else if(nearest.status==='over-budget'){
        assert.equal(result.unknown,false);assert.equal(result.status,'over-budget');assert.equal(result.minutes,null);
      }else if(/unresolved|unverified/.test(nearest.status)){
        assert.equal(result.unknown,true);assert.equal(result.minutes,null);
      }else assert.fail(`Unexpected actual nearest status: ${nearest.status}`);
    }
    if(origin.naiveConnectorConflict){
      assert.equal(origin.naiveConnectorPath.length,2);
      assert.deepEqual(origin.naiveConnectorPath[0],origin.originalCoordinates);
    }else assert.equal(origin.naiveConnectorPath,undefined);
  }
  assert.equal(count,atlas.meta.network.sparseOdPairs);assert(disconnected>0);
});

test('every NYC tract/store lazy asset exists and resolves under the production base path',()=>{
  const seen=new Set();
  for(const row of [...atlas.origins,...atlas.stores]){
    assert.match(row.routeUrl,/^data\/nyc\/(tracts|routes)\/\d+\.json$/);
    assert.equal(assetUrl(row.routeUrl,'nyc','/project-20263-team-17/'),`/project-20263-team-17/${row.routeUrl}`);
    seen.add(row.routeUrl);
  }
  for(const tract of atlas.tracts.features)seen.add(`data/nyc/tracts/${tract.properties.id}.json`);
  for(const url of seen)assert(fs.existsSync(path.join(publicRoot,url)),url);
  assert.equal(seen.size,atlas.tracts.features.length+atlas.stores.length);
  for(const borough of atlas.meta.boroughs){
    const metric=analysis.metrics.find(m=>m.feature.properties.borough===borough&&m.rows.some(r=>r.supermarket.best));
    const origin=metric.rows.find(r=>r.supermarket.best).origin;
    const detail=decodeWebDetail(JSON.parse(fs.readFileSync(path.join(publicRoot,origin.routeUrl),'utf8')));
    const selected=selectRouteDetails(detail.routes,atlas.stores,metric.rows,{group:'supermarket',selectedOriginId:origin.id});
    assert.equal(selected.length,1);assert.equal(selected[0].storeIndex,origin.nearest.supermarket.storeIndex);
    assert(selected[0].networkPath.length>=2);
    assert.equal(selectRouteDetails(detail.routes,atlas.stores,metric.rows,{group:'supermarket',selectedOriginId:origin.id,excludedStoreId:atlas.stores[origin.nearest.supermarket.storeIndex].id}).length,0);
  }
});

test('deployed NYC scenario matches complete OD model without shipping OD on first load',()=>{
  assert.equal(overview.origins.length,0);
  const scenario=JSON.parse(fs.readFileSync(path.join(publicRoot,'data/nyc/scenarios/15-0.json'),'utf8'));
  const loaded=buildWebAnalysis(overview,scenario);
  for(let i=0;i<analysis.metrics.length;i++)for(const group of groups)assert.deepEqual(loaded.metrics[i][group],analysis.metrics[i][group]);
  for(const group of groups)assert.deepEqual(summarizeAtlas(loaded,group),summarizeAtlas(analysis,group));
});

test('actual NYC budgets, waits, and one-store closure preserve monotone access and exact route selection',()=>{
  const excluded=analysis.allRows.find(r=>r.supermarket.best)?.supermarket.best.store.id;
  for(const row of analysis.allRows)for(const group of groups){
    const origin=row.origin,base=row[group];
    const longer=getOriginAccess(origin,atlas.stores,group,{threshold:30});
    const wait=getOriginAccess(origin,atlas.stores,group,{threshold:15,waitSeconds:30});
    const closure=getOriginAccess(origin,atlas.stores,group,{threshold:15,excludedStoreId:excluded});
    assert(longer.count>=base.count);assert(wait.count<=base.count);assert(closure.count<=base.count);
    if(wait.minutes!==null&&base.minutes!==null)assert(wait.minutes+.001>=base.minutes);
    if(closure.minutes!==null&&base.minutes!==null)assert(closure.minutes+.001>=base.minutes);
    assert.notEqual(closure.best?.store.id,excluded);
  }
});
