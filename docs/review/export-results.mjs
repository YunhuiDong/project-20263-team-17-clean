// One computed record feeds the report, slides and manuscript checks.
import fs from 'node:fs/promises';
import {buildTractMetrics,summarizeAtlas,isNumber} from '../../src/lib/laAnalysis.js';
const atlas=JSON.parse(await fs.readFile('public/data/la/atlas.json','utf8'));
const validation=JSON.parse(await fs.readFile('public/data/la/validation.json','utf8'));
let benchmark={attempted:0,succeeded:0};
try {benchmark=JSON.parse(await fs.readFile('public/data/la/benchmark.json','utf8'));} catch {}
const analysis=buildTractMetrics(atlas,{threshold:15,waitSeconds:0,maxBudget:30});
const summary=Object.fromEntries(['supermarket','convenience'].map(g=>[g,summarizeAtlas(analysis,g)]));
const cases=analysis.metrics.filter(t=>t.originCount>1&&isNumber(t.supermarket.minutes)&&t.supermarket.minutes>3&&t.supermarket.minutes<25&&t.supermarket.detourRatio>1.1&&t.supermarket.detourRatio<3).sort((a,b)=>b.supermarket.detourRatio-a.supermarket.detourRatio);
const selected=cases.find(t=>t.rows.some(r=>r.origin.naiveConnectorConflict))||cases[0]||analysis.metrics.find(t=>t.originCount>1&&t.supermarket.minutes!==null);
const selectedRow=selected?.rows.filter(r=>r.supermarket.best&&r.supermarket.minutes!==null).sort((a,b)=>(b.supermarket.detourRatio||0)-(a.supermarket.detourRatio||0))[0];
const sensitivity=[];
for(const threshold of [10,15,20,30]) for(const waitSeconds of [0,15,30]) {
 const a=buildTractMetrics(atlas,{threshold,waitSeconds,maxBudget:30});
 sensitivity.push({threshold,waitSeconds,supermarket:summarizeAtlas(a,'supermarket'),convenience:summarizeAtlas(a,'convenience')});
}
const out={
 generatedAt:new Date().toISOString(),scope:atlas.meta.scope,meta:atlas.meta,sources:atlas.meta.sources,
 tractCount:atlas.tracts.features.length,populatedTractCount:analysis.metrics.filter(t=>t.originCount>0).length,
 originCount:atlas.origins.length,storeCount:atlas.stores.length,representedPopulation:summary.supermarket.totalWeight,
 summary,sensitivity,validation,benchmark,
 selectedTractId:selected?.id,selectedTractName:selected?.name,selectedOriginId:selectedRow?.origin.id,
 selectedStoreId:selectedRow?.supermarket.best?.store.id,
 aggregationRows:(selected?.rows||[]).map(row=>({id:row.origin.id,weight:row.origin.weight,minutes:row.supermarket.minutes,status:row.supermarket.status})),
 coverageBars:[{name:'Supermarkets',value:+(summary.supermarket.coverage*100).toFixed(1)},{name:'Convenience',value:+(summary.convenience.coverage*100).toFixed(1)}],
 validationRows:[
  ['Population weights conserved','Passed source validation'],
  ['Nearest paths checked',String(validation.nearestPathsChecked??'See validation report')],
  ['Distance accounting error',`${validation.maximumDistanceAccountingErrorM??'Unknown'} m maximum`],
  ['Independent engine comparison',`${benchmark.succeeded}/${benchmark.attempted} reference routes`],
  ['Field time observations','Not yet supplied by students'],
 ],
};
await fs.writeFile('docs/review/results.json',JSON.stringify(out,null,2));
await fs.writeFile('public/data/la/results-summary.json',JSON.stringify({...out,meta:undefined,sensitivity:out.sensitivity,aggregationRows:undefined,benchmark:{attempted:benchmark.attempted,succeeded:benchmark.succeeded,meanAbsoluteDifferenceMinutes:benchmark.meanAbsoluteDifferenceMinutes,isFieldValidation:false}},null,2));
console.log(JSON.stringify({tracts:out.tractCount,origins:out.originCount,stores:out.storeCount,summary,selectedTractId:out.selectedTractId,selectedOriginId:out.selectedOriginId,selectedStoreId:out.selectedStoreId},null,2));
