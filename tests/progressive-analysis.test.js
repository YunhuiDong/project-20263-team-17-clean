import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTractMetrics,buildWebAnalysis,getOriginAccess,summarizeAtlas,summarizeBoroughs,GROUP_METRIC_FIELDS,NEAREST_PATCH_FIELDS,WEB_THRESHOLDS,WEB_WAITS} from '../src/lib/cityAnalysis.js';

const stores=[{id:'closed',group:'supermarket',coordinates:[-74,40.7]},
  {id:'remaining',group:'supermarket',coordinates:[-74,40.7]},
  {id:'other-group',group:'convenience',coordinates:[-74,40.7]}];
const origin=(id,tractId,weight,times,nearest)=>({id,tractId,weight,times,nearest,coordinates:[-74,40.7],routingStatus:'ok'});
const atlas={meta:{maxBudgetMinutes:30},stores,tracts:{features:['affected','unchanged','censored','empty'].map(id=>({type:'Feature',properties:{id,name:id,borough:'Brooklyn'},geometry:null}))},origins:[
  origin('first','affected',100,[[0,5,400,2,300],[1,12,960,0,800],[2,6,480,1,400]],{supermarket:{storeIndex:0,minutes:5,distanceM:400,signalCount:2,directDistanceM:300},convenience:{storeIndex:2,minutes:6,distanceM:480,signalCount:1,directDistanceM:400}}),
  origin('second','unchanged',40,[[1,7,560,0,400],[2,20,1600,2,1200]],{supermarket:{storeIndex:1,minutes:7,distanceM:560,signalCount:0,directDistanceM:400},convenience:{storeIndex:2,minutes:20,distanceM:1600,signalCount:2,directDistanceM:1200}}),
  origin('third','censored',60,[[2,2,160,0,100]],{supermarket:{storeIndex:0,minutes:35,distanceM:2800,signalCount:4,directDistanceM:2400},convenience:{storeIndex:2,minutes:2,distanceM:160,signalCount:0,directDistanceM:100}}),
]};
const overview={...atlas,origins:[]};
function scenario(threshold,waitSeconds){
  const full=buildTractMetrics(atlas,{threshold,waitSeconds,maxBudget:30});
  return{threshold,waitSeconds,rows:full.metrics.map(m=>[m.originCount,m.totalWeight,...['supermarket','convenience'].map(group=>GROUP_METRIC_FIELDS.map(field=>m[group][field]))]),
    summary:Object.fromEntries(['supermarket','convenience'].map(group=>[group,summarizeAtlas(full,group)])),boroughs:summarizeBoroughs(full,['Brooklyn'])};
}
// A compact closure fixture is derived from the independent legacy model. The
// browser implementation must compose it correctly for every scenario/filter.
function storeDetail(storeId){
  const index=stores.findIndex(s=>s.id===storeId),group=stores[index].group;
  const contributions=atlas.origins.flatMap(o=>{
    const raw=o.times.find(row=>row[0]===index);if(!raw)return[];
    let coverageMask=0,alternativesMask=0,choiceMask=0;
    WEB_WAITS.forEach((waitSeconds,w)=>WEB_THRESHOLDS.forEach((threshold,t)=>{
      const before=getOriginAccess(o,stores,group,{threshold,waitSeconds,maxBudget:30});
      const after=getOriginAccess(o,stores,group,{threshold,waitSeconds,maxBudget:30,excludedStoreId:storeId});
      const bit=1<<(w*WEB_THRESHOLDS.length+t);
      if(before.reaches&&!after.reaches)coverageMask|=bit;
      if(before.count>=2&&after.count<2)alternativesMask|=bit;
      if(before.count>after.count)choiceMask|=bit;
    }));
    return[[atlas.tracts.features.findIndex(f=>f.properties.id===o.tractId),o.weight,raw[1],raw[3],coverageMask,alternativesMask,choiceMask]];
  });
  return{contributions,nearestPatches:Object.fromEntries(WEB_WAITS.map(waitSeconds=>[String(waitSeconds),
    buildTractMetrics(atlas,{threshold:30,waitSeconds,maxBudget:30,excludedStoreId:storeId}).metrics.map((m,index)=>[index,...NEAREST_PATCH_FIELDS.map(field=>m[group][field])])]))};
}
function compareMetric(actual,expected){
  for(const group of ['supermarket','convenience'])for(const field of GROUP_METRIC_FIELDS){
    const a=actual[group][field],b=expected[group][field];
    if(typeof a==='number'&&typeof b==='number')assert(Math.abs(a-b)<1e-10,`${actual.id} ${group}.${field}: ${a} != ${b}`);
    else assert.equal(a,b,`${actual.id} ${group}.${field}`);
  }
}

test('progressive closure retains a selected unaffected tract and both group metrics',()=>{
  for(const threshold of [5,15,30])for(const waitSeconds of [0,15,30]){
    const options={threshold,waitSeconds,maxBudget:30,excludedStoreId:'closed',selectedTractId:'unchanged',tractDetail:{origins:[atlas.origins[1]]},closureDetail:storeDetail('closed')};
    const actual=buildWebAnalysis(overview,scenario(threshold,waitSeconds),options);
    const expected=buildTractMetrics(atlas,options);
    assert.equal(actual.ready,true);assert.equal(actual.byId.get('unchanged').rows.length,1);
    assert.equal(actual.byId.get('unchanged').rows[0].supermarket.best.store.id,'remaining');
    actual.metrics.forEach((m,i)=>compareMetric(m,expected.metrics[i]));
    assert.equal(summarizeAtlas(actual,'convenience').coverage,summarizeAtlas(expected,'convenience').coverage);
  }
});

test('selecting a different destination while a store is excluded preserves exact catchment shares',()=>{
  for(const threshold of [5,15,30]){
    const options={threshold,waitSeconds:30,maxBudget:30,excludedStoreId:'closed',selectedStoreId:'other-group',selectedTractId:'affected',
      tractDetail:{origins:[atlas.origins[0]]},storeDetail:storeDetail('other-group'),closureDetail:storeDetail('closed')};
    const actual=buildWebAnalysis(overview,scenario(threshold,30),options),expected=buildTractMetrics(atlas,options);
    actual.metrics.forEach((m,i)=>assert.equal(m.catchmentShare,expected.metrics[i].catchmentShare,m.id));
    assert.equal(actual.byId.get('affected').rows[0].supermarket.best.store.id,'remaining');
    assert.equal(actual.byId.get('affected').rows[0].convenience.best.store.id,'other-group');
  }
});

test('nearest paths beyond the sparse budget remain censored under waits and closure',()=>{
  for(const excludedStoreId of [null,'closed']){
    const options={threshold:30,waitSeconds:30,maxBudget:30,excludedStoreId,selectedTractId:'censored',tractDetail:{origins:[atlas.origins[2]]},closureDetail:excludedStoreId?storeDetail(excludedStoreId):null};
    const actual=buildWebAnalysis(overview,scenario(30,30),options);
    const m=actual.byId.get('censored');
    assert.equal(m.supermarket.status,'over-budget');assert.equal(m.supermarket.minutes,null);assert.equal(m.supermarket.censoredWeight,60);
    assert.equal(m.rows[0].supermarket.status,'over-budget');assert.equal(m.rows[0].supermarket.minutes,null);
  }
});

test('missing scenario or closure data exposes loading estimates without stale catchments or losing tract outlines',()=>{
  for(const [data,closureDetail] of [[null,null],[scenario(15,0),null]]){
    const actual=buildWebAnalysis(overview,data,{threshold:15,waitSeconds:0,selectedTractId:'affected',excludedStoreId:'closed',selectedStoreId:'remaining',tractDetail:{origins:[atlas.origins[0]]},closureDetail});
    assert.equal(actual.ready,false);assert.equal(actual.metrics.length,4);assert.equal(actual.byId.get('affected').feature,atlas.tracts.features[0]);
    assert.equal(actual.byId.get('affected').supermarket.minutes,null);assert.equal(actual.byId.get('affected').catchmentShare,null);
    assert.equal(summarizeAtlas(actual,'supermarket').coverage,null);assert.equal(actual.byId.get('affected').rows.length,1);
  }
});
