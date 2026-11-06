import test from 'node:test';
import assert from 'node:assert/strict';
import { getOriginAccess, buildTractMetrics, summarizeAtlas, haversine, originWeight } from '../src/lib/cityAnalysis.js';
const stores = [
  { id:'s1', group:'supermarket', coordinates:[-74.00,40.70] },
  { id:'s2', group:'supermarket', coordinates:[-74.01,40.70] },
  { id:'c1', group:'convenience', coordinates:[-74.02,40.70] },
];
function origin(values={}) { return { id:'o1', tractId:'t1', coordinates:[-74.005,40.705], weight:10, times:[[0,10,800,2],[1,15,1200,1],[2,7,560,0]], nearest:{supermarket:{storeIndex:0,minutes:10,distanceM:800,signalCount:2,status:'ok'},convenience:{storeIndex:2,minutes:7,distanceM:560,signalCount:0,status:'ok'}}, ...values }; }
function atlas(origins) { return {stores,origins,tracts:{type:'FeatureCollection',features:[{type:'Feature',properties:{id:'t1',name:'Tract1',population2020:110},geometry:{type:'Polygon',coordinates:[]}}, {type:'Feature',properties:{id:'empty'},geometry:{type:'Polygon',coordinates:[]}}]}}; }
test('sparse nearest summaries do not double count a store already present in OD entries',()=>{
  const m=getOriginAccess(origin(),stores,'supermarket',{threshold:15});
  assert.equal(m.count,2); assert.equal(m.minutes,10); assert.equal(m.best.store.id,'s1');
});
test('an exact precomputed nearest time beyond the sparse budget remains an exact base value',()=>{
  const o=origin({times:[],nearest:{supermarket:{storeIndex:0,minutes:46,distanceM:3680,status:'ok'}}});
  const m=getOriginAccess(o,stores,'supermarket',{threshold:30});
  assert.equal(m.minutes,46);assert.equal(m.count,0);assert.equal(m.status,'ok');
});
test('a crossing-wait scenario has complete threshold counts and censors an unsupported new nearest beyond30',()=>{
  const o=origin({times:[[0,29.5,2360,3]],nearest:{supermarket:{storeIndex:0,minutes:29.5,distanceM:2360,signalCount:3,status:'ok'}}});
  const m=getOriginAccess(o,stores,'supermarket',{threshold:30,waitSeconds:30});
  assert.equal(m.count,0);assert.equal(m.minutes,null);assert.equal(m.status,'over-budget');
});
test('closing the nearest destination chooses the next available sparse destination',()=>{
  const m=getOriginAccess(origin(),stores,'supermarket',{threshold:15,excludedStoreId:'s1'});
  assert.equal(m.best.store.id,'s2');assert.equal(m.minutes,15);assert.equal(m.count,1);
  const only=origin({times:[[0,10,800,0]],nearest:{supermarket:{storeIndex:0,minutes:10,status:'ok'}}});
  const censored=getOriginAccess(only,stores,'supermarket',{excludedStoreId:'s1'});
  assert.equal(censored.minutes,null);assert.equal(censored.status,'over-budget');
});
test('unverified access is retained in the coverage denominator and exposed separately',()=>{
  const valid=origin({weight:100});
  const unknown=origin({id:'o2',weight:50,connectorStatus:'unverified-connector'});
  const analysis=buildTractMetrics(atlas([valid,unknown]),{threshold:15});
  const summary=summarizeAtlas(analysis);
  assert.equal(summary.totalWeight,150);assert.equal(summary.unknownWeight,50);assert.equal(summary.assessedWeight,100);
  assert.equal(summary.coverage,2/3);assert.equal(analysis.byId.get('t1').supermarket.minutes,null);assert.equal(analysis.byId.get('t1').supermarket.choices,null);
});
test('tract means aggregate origin-level nearest times with population weights rather than averaging destinations',()=>{
  const a=origin({weight:100,times:[[0,5,400,0]],nearest:{supermarket:{storeIndex:0,minutes:5,distanceM:400}}});
  const b=origin({id:'o2',weight:10,times:[[1,25,2000,0]],nearest:{supermarket:{storeIndex:1,minutes:25,distanceM:2000}}});
  const m=buildTractMetrics(atlas([a,b]),{threshold:15}).byId.get('t1');
  assert.equal(m.supermarket.minutes,750/110);assert.equal(m.supermarket.coverage,100/110);assert.equal(m.totalWeight,110);
});
test('direct baseline refers to the same destination selected by network access',()=>{
  const o=origin({times:[[1,5,400,0]],nearest:{supermarket:{storeIndex:1,minutes:5,distanceM:400}}});
  const m=getOriginAccess(o,stores,'supermarket');
  assert.equal(m.directMinutes,haversine(o.coordinates,stores[1].coordinates)/80);
});
test('zero weights and tracts without origins are not silently converted to populated units',()=>{
  assert.equal(originWeight({weight:0}),0);
  const analysis=buildTractMetrics(atlas([origin({weight:0})]));
  assert.equal(analysis.byId.get('empty').supermarket.status,'no-origins');
  assert.equal(summarizeAtlas(analysis).coverage,null);
});
test('actual routing unresolved-access status is unknown rather than over-budget or disconnected',()=>{
  const o=origin({weight:75,routingStatus:'unresolved-access',connectorStatus:'unresolved-access',times:[],nearest:{supermarket:{status:'unresolved-access',minutes:null},convenience:{status:'unresolved-access',minutes:null}}});
  const analysis=buildTractMetrics(atlas([o]),{threshold:15});
  const m=getOriginAccess(o,stores,'supermarket');
  assert.equal(m.unknown,true);assert.equal(m.status,'unverified-connector');
  assert.equal(summarizeAtlas(analysis).unknownWeight,75);assert.equal(summarizeAtlas(analysis).totalWeight,75);
});
test('missing routing data is not mistaken for a completed search beyond the time budget',()=>{
  const o={id:'unbuilt',tractId:'t1',coordinates:[-74.0,40.70],weight:25};
  const m=getOriginAccess(o,stores,'supermarket');
  assert.equal(m.unknown,true);assert.equal(m.minutes,null);assert.notEqual(m.status,'over-budget');
});

test('tract fill and legend share the same discrete encoding for all three map views',async()=>{
  const { tractColor, mapLegend, encodingBin }=await import('../src/lib/mapEncoding.js');
  for(const [mode,values]of [['time',[0,4.99,5,10,14.99,15,20,25,60]],['choices',[0,.9,1,2,4.99,5,20]],['detour',[1,1.3999,1.4,1.8,2.2,2.6,3,5]]]){
    for(const value of values){
      const entry={status:'ok',minutes:mode==='time'?value:10,choices:mode==='choices'?value:2,detourRatio:mode==='detour'?value:1.2};
      assert.deepEqual(tractColor({supermarket:entry},'supermarket',mode,15).slice(0,3),mapLegend(mode)[encodingBin(value,mode)].color,`${mode} ${value}`);
    }
  }
  assert.equal(encodingBin(1.4,'detour'),1);assert.equal(encodingBin(3,'detour'),5);
  assert.equal(encodingBin(null,'detour'),null);
  assert.equal(mapLegend('choices')[encodingBin(0.8,'choices')].label,'0–<1');
});
test('scenario route selection rejects stale destinations and never substitutes another origin path',async()=>{
  const {selectRouteDetails}=await import('../src/lib/cityAnalysis.js');
  const rows=[{origin:{id:'o1'},supermarket:{best:{store:stores[1],storeIndex:1}}},{origin:{id:'o2'},supermarket:{best:{store:stores[0],storeIndex:0}}}];
  const routes=[{originId:'o1',storeIndex:0,storeId:'s1',group:'supermarket',minutes:10},{originId:'o2',storeIndex:0,storeId:'s1',group:'supermarket',minutes:12}];
  assert.deepEqual(selectRouteDetails(routes,stores,rows,{group:'supermarket',selectedOriginId:'o1'}),[]);
  assert.deepEqual(selectRouteDetails(routes,stores,rows,{group:'supermarket',selectedOriginId:'o1',excludedStoreId:'s1'}),[]);
  assert.equal(selectRouteDetails(routes,stores,rows,{group:'supermarket',selectedStoreId:'s1'}).length,2);
});
test('sparse direct distance metadata preserves the backend projection for scenario alternatives',()=>{
  const o=origin({times:[[0,10,800,2,500],[1,15,1200,1,700]],nearest:{supermarket:{storeIndex:0,minutes:10,distanceM:800,directDistanceM:500,signalCount:2,status:'ok'}}});
  const base=getOriginAccess(o,stores,'supermarket');
  const changed=getOriginAccess(o,stores,'supermarket',{excludedStoreId:'s1'});
  assert.equal(base.directMinutes,500/80);assert.equal(changed.directMinutes,700/80);
});

test('destination representative paths respect the current budget and crossing wait',async()=>{
  const {selectRouteDetails}=await import('../src/lib/cityAnalysis.js');
  const routes=[{originId:'near',storeIndex:0,minutes:5,signalCount:2},{originId:'far',storeIndex:0,minutes:16,signalCount:0}];
  const selected={group:'supermarket',selectedStoreId:'s1',threshold:5,waitSeconds:0};
  assert.deepEqual(selectRouteDetails(routes,stores,[],selected).map(r=>r.originId),['near']);
  assert.deepEqual(selectRouteDetails(routes,stores,[],{...selected,waitSeconds:30}),[]);
  assert.deepEqual(selectRouteDetails(routes,stores,[],{...selected,threshold:6,waitSeconds:30}).map(r=>r.originId),['near']);
  assert.equal(selectRouteDetails(routes,stores,[],{...selected,excludedStoreId:'s1',threshold:30}).length,0);
});
