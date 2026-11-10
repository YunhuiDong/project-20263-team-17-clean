#!/usr/bin/env node
/** Export only browser-consumed, progressively loaded data from frozen routing results. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {buildTractMetrics,summarizeAtlas,summarizeBoroughs,originWeight,GROUPS,GROUP_METRIC_FIELDS,NEAREST_PATCH_FIELDS,WEB_THRESHOLDS,WEB_WAITS} from '../src/lib/cityAnalysis.js';
import {summarizeMethods} from '../src/lib/methodSummary.js';
import {initialSelection} from '../src/lib/cityConfig.js';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2);
const argument=(key,fallback)=>args.includes(key)?path.resolve(args[args.indexOf(key)+1]):fallback;
const input=argument('--input',path.join(ROOT,'data-cache/nyc/full-export'));
const output=argument('--output',path.join(ROOT,'public/data/nyc'));
const reports=argument('--reports',path.join(ROOT,'docs/nyc/validation'));
const read=name=>JSON.parse(fs.readFileSync(path.join(input,name),'utf8'));
const write=(name,value)=>{const target=path.join(output,name);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,JSON.stringify(value));};
const atlas=read('atlas.json');
if(atlas.meta.schemaVersion>=3)throw new Error('Expected full routing analysis input, not a progressive web overview.');
if(input===output)throw new Error('The complete routing input and browser output must be separate directories.');
// This directory is generated: obsolete chunks and old full-analysis reports
// must not survive a rebuild and accidentally enter the deployment again.
fs.rmSync(output,{recursive:true,force:true});
fs.mkdirSync(output,{recursive:true});
const features=atlas.tracts.features,tractIndex=new Map(features.map((f,i)=>[String(f.properties.id),i]));
const originsByTract=new Map(),originIndex=new Map(atlas.origins.map((o,i)=>[o.id,i]));
atlas.origins.forEach(o=>{const key=String(o.tractId);if(!originsByTract.has(key))originsByTract.set(key,[]);originsByTract.get(key).push(o);});
const counts=[],unknowns=[],baselineByWait=new Map();
console.log('Precomputing 18 population-weighted accessibility scenarios...');
for(const waitSeconds of WEB_WAITS)for(const threshold of WEB_THRESHOLDS){
  const analysis=buildTractMetrics(atlas,{threshold,waitSeconds});
  const count=new Uint16Array(atlas.origins.length*2),unknown=new Uint8Array(count.length);
  analysis.allRows.forEach((row,i)=>GROUPS.forEach((g,j)=>{count[i*2+j]=row[g].count;unknown[i*2+j]=row[g].unknown?1:0;}));
  counts.push(count);unknowns.push(unknown);
  if(threshold===15)baselineByWait.set(waitSeconds,analysis);
  write(`scenarios/${threshold}-${waitSeconds}.json`,{threshold,waitSeconds,
    rows:analysis.metrics.map(m=>[m.originCount,m.totalWeight,...GROUPS.map(g=>GROUP_METRIC_FIELDS.map(k=>m[g][k]))]),
    summary:Object.fromEntries(GROUPS.map(g=>[g,summarizeAtlas(analysis,g)])),boroughs:summarizeBoroughs(analysis,atlas.meta.boroughs||[])});
}

const contributions=atlas.stores.map(()=>[]),nearestPatches=atlas.stores.map(()=>({}));
console.log('Indexing sparse catchments and exact store-removal changes...');
for(const origin of atlas.origins){
  const oi=originIndex.get(origin.id),ti=tractIndex.get(String(origin.tractId)),weight=originWeight(origin);
  for(const raw of origin.times||[]){
    const [si,minutes,,signals]=raw,group=atlas.stores[si].group,gi=GROUPS.indexOf(group),nearest=origin.nearest?.[group];
    let coverageMask=0,alternativeMask=0,choiceMask=0;
    WEB_WAITS.forEach((wait,wi)=>WEB_THRESHOLDS.forEach((budget,bi)=>{
      const scenario=wi*WEB_THRESHOLDS.length+bi,bit=1<<scenario;
      // getOriginAccess deduplicates sparse and exact nearest candidates by the smaller scenario time.
      let effective=minutes+signals*wait/60;
      if(nearest?.storeIndex===si)effective=Math.min(effective,nearest.minutes+(nearest.signalCount||0)*wait/60);
      if(!unknowns[scenario][oi*2+gi]&&effective<=budget){
        choiceMask|=bit;
        if(counts[scenario][oi*2+gi]===1)coverageMask|=bit;
        if(counts[scenario][oi*2+gi]===2)alternativeMask|=bit;
      }
    }));
    contributions[si].push([ti,weight,minutes,signals,coverageMask,alternativeMask,choiceMask]);
  }
}
for(const waitSeconds of WEB_WAITS){
  const baseline=baselineByWait.get(waitSeconds),affected=atlas.stores.map(()=>new Set());
  baseline.allRows.forEach(row=>GROUPS.forEach(group=>{const si=row[group].best?.storeIndex;if(si!==undefined)affected[si].add(String(row.origin.tractId));}));
  for(let si=0;si<atlas.stores.length;si++){
    const ids=affected[si];if(!ids.size)continue;
    const subset={...atlas,tracts:{...atlas.tracts,features:[...ids].map(id=>features[tractIndex.get(id)])},origins:[...ids].flatMap(id=>originsByTract.get(id)||[])};
    const group=atlas.stores[si].group;
    const changed=buildTractMetrics(subset,{threshold:15,waitSeconds,excludedStoreId:atlas.stores[si].id});
    const patches=[];
    for(const metric of changed.metrics){
      const index=tractIndex.get(metric.id),before=baseline.metrics[index][group],after=metric[group];
      if(NEAREST_PATCH_FIELDS.some(key=>before[key]!==after[key]))patches.push([index,...NEAREST_PATCH_FIELDS.map(key=>after[key])]);
    }
    if(patches.length)nearestPatches[si][String(waitSeconds)]=patches;
  }
}

const round=value=>Array.isArray(value)?value.map(round):typeof value==='number'?Math.round(value*1e6)/1e6:value;
const geo=value=>{
  if(!value)return value;
  if(value.type==='FeatureCollection')return {...value,features:value.features.map(geo)};
  if(value.type==='Feature')return {...value,geometry:geo(value.geometry)};
  if(value.type==='GeometryCollection')return {...value,geometries:value.geometries.map(geo)};
  return {...value,coordinates:round(value.coordinates)};
};
function encodeLine(points){
  let result='~6',x=0,y=0;
  const value=number=>{let v=number<0?~(number<<1):number<<1;while(v>=32){result+=String.fromCharCode((32|(v&31))+63);v>>>=5;}result+=String.fromCharCode(v+63);};
  for(const point of points||[]){const nx=Math.round(point[0]*1e6),ny=Math.round(point[1]*1e6);value(nx-x);value(ny-y);x=nx;y=ny;}
  return result;
}
function detail(name){
  const d=read(name);
  d.routes=d.routes.map(r=>({...r,networkPath:encodeLine(r.networkPath),originConnector:encodeLine(r.originConnector),storeConnector:encodeLine(r.storeConnector)}));
  const rings=value=>Array.isArray(value)&&Array.isArray(value[0])&&typeof value[0][0]==='number'?encodeLine(value):value.map(rings);
  d.buildings=geo(d.buildings);d.entrances=geo(d.entrances);
  d.buildings.features=d.buildings.features.map(f=>({...f,properties:{intersectsRejectedApproach:Boolean(f.properties?.intersectsRejectedApproach)}}));
  d.buildings.features.forEach(f=>{f.geometry.coordinates=rings(f.geometry.coordinates);});
  d.entrances.features.forEach(f=>{f.properties={};});
  d.routeColumns=['originId','tractId','storeId','storeIndex','group','networkPath','originConnector','storeConnector','minutes','distanceM','directDistanceM','signalCount','originAccessStatus','storeAccessStatus','originShiftM'];
  d.routes=d.routes.map(r=>d.routeColumns.map(k=>r[k]??null));
  d.meta={...d.meta,displayEncoding:'delta-varint-6',coordinatePrecisionDegrees:1e-6};
  return d;
}
console.log('Encoding route display geometry and writing lazy tract/store chunks...');
for(const f of features){const id=String(f.properties.id),d=detail(`tracts/${id}.json`);d.origins=originsByTract.get(id)||[];write(`tracts/${id}.json`,d);}
for(let si=0;si<atlas.stores.length;si++){const id=atlas.stores[si].id,d=detail(`routes/${id}.json`);d.contributions=contributions[si];d.nearestPatches=nearestPatches[si];write(`routes/${id}.json`,d);}
const benchmark=fs.existsSync(path.join(input,'benchmark.json'))?read('benchmark.json'):null;
const overview={...atlas,meta:{...atlas.meta,schemaVersion:3,defaultSelection:initialSelection(atlas),methodSummary:summarizeMethods(atlas,benchmark),
  defaultScenarioUrl:'scenarios/15-0.json',runtimeData:{scenarioCount:18,coordinatePrecisionDegrees:1e-6,displayEncoding:'delta-varint-6',
    detailPolicy:'Tract origin/OD records and destination catchment/removal contributions load only on selection. Routing distances and times are unchanged.'}},
  boundary:geo(atlas.boundary),tracts:geo(atlas.tracts),origins:[],
  stores:atlas.stores.map(s=>Object.fromEntries(['id','name','address','type','group','coordinates','insideCity','borough','routingStatus','connectorStatus','routeUrl'].map(k=>[k,s[k]])))};
// Keep endpoint and connector evidence needed by the UI and independent export validation.
// Exact model endpoint coordinates stay unchanged; only rendered polygon/path geometry is rounded.
write('atlas.json',overview);
fs.mkdirSync(reports,{recursive:true});
for(const name of fs.readdirSync(input).filter(n=>n.endsWith('.json')&&!['atlas.json','base.json'].includes(n))){
  if(['benchmark.json','validation.json'].includes(name))write(name,read(name));
  else fs.copyFileSync(path.join(input,name),path.join(reports,name));
}
const walk=directory=>fs.readdirSync(directory,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(directory,e.name)):[path.join(directory,e.name)]);
const files=walk(output),bytes=files.reduce((sum,f)=>sum+fs.statSync(f).size,0);
const totalGzipBytes=files.reduce((sum,f)=>sum+gzipSync(fs.readFileSync(f),{level:6}).length,0);
const initial=['atlas.json','scenarios/15-0.json'].map(n=>({path:n,bytes:fs.statSync(path.join(output,n)).size,gzipBytes:gzipSync(fs.readFileSync(path.join(output,n)),{level:6}).length}));
const report={schemaVersion:3,files:files.length,totalBytes:bytes,totalGzipBytes,initialRequests:initial,
  displayPrecisionDegrees:1e-6,maximumCoordinateRoundingMetres:0.08,modelValuesChanged:false,
  notes:'Only display coordinates are rounded. All frozen route times, distances, populations, OD tuples, thresholds and waits are retained. Scenario summaries and store-removal changes use the shared authoritative analysis functions.'};
fs.writeFileSync(path.join(reports,'web-export.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
