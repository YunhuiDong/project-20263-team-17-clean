import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildWebAnalysis,decodeWebDetail,getOriginAccess,routeLayerSelection,routeMinutes,selectRouteDetails} from '../src/lib/cityAnalysis.js';

const json=path=>JSON.parse(fs.readFileSync(new URL(`../public/data/nyc/${path}`,import.meta.url),'utf8'));
const atlas=json('atlas.json');
const tractId='36047019100';
const detail=decodeWebDetail(json(`tracts/${tractId}.json`));
const rowsFor=(waitSeconds=0,excludedStoreId=null)=>detail.origins.map(origin=>({origin,supermarket:getOriginAccess(origin,atlas.stores,'supermarket',{threshold:15,waitSeconds,excludedStoreId,maxBudget:30})}));
const options={group:'supermarket',threshold:15,waitSeconds:0};

test('the tract time layer retains all five nearest-origin paths and reproduces its weighted fill',()=>{
  const rows=rowsFor();
  const scope=routeLayerSelection({mode:'time',selectedOriginId:`${tractId}-1`,selectedStoreId:'1547044',catchmentEnabled:false});
  assert.deepEqual(scope,{selectedStoreId:null,selectedOriginId:null});
  const paths=selectRouteDetails(detail.routes,atlas.stores,rows,{...options,...scope});
  assert.equal(paths.length,5);
  assert.equal(new Set(paths.map(path=>path.storeId)).size,2);
  const byOrigin=new Map(paths.map(path=>[path.originId,path]));
  for(const row of rows){
    const path=byOrigin.get(row.origin.id);
    assert.equal(path.storeId,row.supermarket.best.store.id);
    assert.equal(routeMinutes(path),row.supermarket.minutes);
  }
  const mean=rows.reduce((sum,row)=>sum+row.origin.weight*routeMinutes(byOrigin.get(row.origin.id)),0)/rows.reduce((sum,row)=>sum+row.origin.weight,0);
  const analysis=buildWebAnalysis(atlas,json('scenarios/15-0.json'),{threshold:15,waitSeconds:0,selectedTractId:tractId,tractDetail:detail,maxBudget:30});
  assert.ok(Math.abs(mean-analysis.byId.get(tractId).supermarket.minutes)<1e-9);
  assert.equal(selectRouteDetails(detail.routes,atlas.stores,rows,{...options,threshold:5,...scope}).length,5,'nearest times above the budget still contribute to the mean');
});

test('C2 can focus one nearest path while a visible catchment keeps its fixed destination',()=>{
  const scope=routeLayerSelection({mode:'detour',selectedOriginId:`${tractId}-3`});
  const focused=selectRouteDetails(detail.routes,atlas.stores,rowsFor(),{...options,...scope});
  assert.deepEqual(focused.map(path=>path.originId),[`${tractId}-3`]);
  const storeDetail=decodeWebDetail(json('routes/1547044.json'));
  const catchment=routeLayerSelection({mode:'time',selectedOriginId:`${tractId}-1`,selectedStoreId:'1547044',catchmentEnabled:true});
  assert.deepEqual(catchment,{selectedStoreId:'1547044',selectedOriginId:null});
  const fixed=selectRouteDetails(storeDetail.routes,atlas.stores,rowsFor(),{...options,...catchment});
  assert.equal(fixed.length,6);
  assert.ok(fixed.every(path=>path.storeId==='1547044'&&routeMinutes(path)<=15));
  assert.equal(selectRouteDetails(storeDetail.routes,atlas.stores,rowsFor(),{...options,...catchment,excludedStoreId:'1547044'}).length,0);
});

test('current waiting times still match each retained nearest path and its weighted mean',()=>{
  const rows=rowsFor(30);
  const paths=selectRouteDetails(detail.routes,atlas.stores,rows,{...options,waitSeconds:30});
  assert.equal(paths.length,5);
  for(const path of paths){const row=rows.find(row=>row.origin.id===path.originId);assert.equal(routeMinutes(path,30),row.supermarket.minutes);}
  const total=rows.reduce((sum,row)=>sum+row.origin.weight,0);
  const mean=paths.reduce((sum,path)=>sum+routeMinutes(path,30)*rows.find(row=>row.origin.id===path.originId).origin.weight,0)/total;
  const analysis=buildWebAnalysis(atlas,json('scenarios/15-30.json'),{threshold:15,waitSeconds:30,selectedTractId:tractId,tractDetail:detail,maxBudget:30});
  assert.ok(Math.abs(mean-analysis.byId.get(tractId).supermarket.minutes)<1e-9);
});

test('a missing current nearest after closure is omitted rather than using old destination geometry',()=>{
  const rows=rowsFor(0,'1209362');
  const paths=selectRouteDetails(detail.routes,atlas.stores,rows,{...options,excludedStoreId:'1209362'});
  assert.deepEqual(paths.map(path=>path.originId),[`${tractId}-1`]);
  assert.ok(rows.filter(row=>row.origin.id!==`${tractId}-1`).every(row=>row.supermarket.best&&row.supermarket.best.store.id!=='1209362'));
});

test('identity, exact current path time and unique origins prevent stale routes from passing',()=>{
  const stores=[{id:'s1',group:'supermarket'},{id:'s2',group:'supermarket'}];
  const row=(id,storeIndex,minutes)=>({origin:{id},supermarket:{minutes,best:{store:stores[storeIndex],storeIndex,minutes}}});
  const rows=[row('o1',1,4),row('o2',0,3)];
  const routes=[
    {originId:'o1',storeId:'s1',minutes:4},
    {originId:'o1',storeId:'s2',storeIndex:0,minutes:4},
    {originId:'o1',storeId:'s2',storeIndex:1,minutes:5},
    {originId:'o1',storeId:'s2',storeIndex:1,minutes:4},
    {originId:'o1',storeId:'s2',storeIndex:1,minutes:4},
    {originId:'o2',storeId:'s1',storeIndex:0,minutes:3},
  ];
  assert.deepEqual(selectRouteDetails(routes,stores,rows,{group:'supermarket'}),[routes[3],routes[5]]);
  const changed=[row('o1',1,4)];
  assert.deepEqual(selectRouteDetails([{originId:'o1',storeId:'s2',storeIndex:1,minutes:4,signalCount:2}],stores,changed,{group:'supermarket',waitSeconds:30}),[]);
  changed[0].supermarket.minutes=null;
  assert.deepEqual(selectRouteDetails([routes[3]],stores,changed,{group:'supermarket'}),[],'a censored nearest has no exact time color');
});
