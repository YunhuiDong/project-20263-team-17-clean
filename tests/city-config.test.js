import test from 'node:test';
import assert from 'node:assert/strict';
import {assetUrl,buildTractMetrics,summarizeBoroughs} from '../src/lib/cityAnalysis.js';
import {cityInfo, geometryBounds, initialMapView, initialSelection, mapFocus,originAccessFocus,viewportPadding} from '../src/lib/cityConfig.js';

const polygon=(id,coordinates)=>({type:'Feature',properties:{id,name:`Tract ${id}`},geometry:{type:'Polygon',coordinates:[coordinates]}});
const tract=polygon('36061000100',[[-74.02,40.69],[-74,40.69],[-74,40.71],[-74.02,40.71],[-74.02,40.69]]);
const atlas={meta:{cityId:'nyc',cityName:'New York City'},
  boundary:{type:'FeatureCollection',features:[tract,polygon('island',[[-74.26,40.5],[-74.24,40.5],[-74.24,40.52],[-74.26,40.5]]),polygon('east',[[-73.72,40.9],[-73.7,40.9],[-73.7,40.92],[-73.72,40.9]])]},
  tracts:{type:'FeatureCollection',features:[tract]},
  stores:[{id:'s1',group:'convenience',coordinates:[-74.01,40.7]}],
  origins:[{id:'o1',tractId:'36061000100',coordinates:[-74.01,40.7]}]};
const analysis={byId:new Map([['36061000100',{feature:tract}]])};

test('city assets preserve explicit dataset paths under local and GitHub Pages bases',()=>{
  assert.equal(assetUrl('atlas.json'),'/data/nyc/atlas.json');
  assert.equal(assetUrl('tracts/36061000100.json','nyc','/project-20263-team-17/'),'/project-20263-team-17/data/nyc/tracts/36061000100.json');
  assert.equal(assetUrl('/data/nyc/routes/123.json','nyc','/project-20263-team-17/'),'/project-20263-team-17/data/nyc/routes/123.json');
  assert.equal(assetUrl('data/reference/tracts/example.json','nyc','/project-20263-team-17/'),'/project-20263-team-17/data/reference/tracts/example.json');
  assert.equal(assetUrl('/project-20263-team-17/data/nyc/atlas.json','nyc','/project-20263-team-17/'),'/project-20263-team-17/data/nyc/atlas.json');
  assert.equal(assetUrl('https://example.org/source.json'),'https://example.org/source.json');
  assert.equal(assetUrl(null),null);
});

test('city bounds include all disconnected polygon features and determine the initial center',()=>{
  assert.deepEqual(geometryBounds(atlas.boundary),[[-74.26,40.5],[-73.7,40.92]]);
  const view=initialMapView(atlas);
  assert(Math.abs(view.longitude+73.98)<1e-8);assert(Math.abs(view.latitude-40.71)<1e-8);
  assert.deepEqual(geometryBounds({type:'GeometryCollection',geometries:[tract.geometry]}),geometryBounds(tract));
  assert.equal(geometryBounds(null),null);
  assert.deepEqual(cityInfo(atlas),{id:'nyc',name:'New York City',scope:'All five boroughs'});
});

test('default and invalid deep links keep the city overview while valid origin and store links focus their actual city',()=>{
  const defaultSelection=initialSelection(atlas);
  assert.equal(defaultSelection.tractId,'36061000100');assert.equal(defaultSelection.focus,false);
  const invalid=initialSelection(atlas,'?tract=36061999999&origin=unknown&store=unknown&group=wrong&mode=wrong&wait=31&threshold=99');
  assert.equal(invalid.focus,false);assert.equal(invalid.group,'supermarket');assert.equal(invalid.mode,'time');assert.equal(invalid.threshold,15);assert.equal(invalid.waitSeconds,0);
  const origin=initialSelection(atlas,'?origin=o1&group=convenience&mode=detour&wait=30&threshold=20');
  assert.equal(origin.focus,true);assert.equal(origin.originId,'o1');assert.equal(origin.threshold,20);assert.equal(origin.waitSeconds,30);
  const store=initialSelection(atlas,'?store=s1&group=supermarket');
  assert.equal(store.group,'convenience');assert.equal(store.storeId,'s1');assert.equal(store.focus,true);
  assert.equal(mapFocus(atlas,analysis,{selectedTractId:'36061000100'}).geometry,atlas.boundary);
  assert.equal(mapFocus(atlas,analysis,{selectedTractId:'36061000100',focused:true}).geometry,tract);
  const destinationBounds=geometryBounds(mapFocus(atlas,analysis,{selectedStoreId:'s1',focused:true}).geometry);
  assert(destinationBounds[0][0]<-74.01&&destinationBounds[1][0]>-74.01);
  assert.equal(mapFocus(atlas,analysis,{selectedTractId:'missing',focused:true}).whole,true);
});

test('progressive overview defaults and origin deep links identify a local tract without a citywide origin table',()=>{
  const overview={...atlas,origins:[],meta:{...atlas.meta,schemaVersion:3,
    defaultSelection:{tractId:'36061000100',originId:'36061000100-2'}}};
  const defaults=initialSelection(overview);
  assert.equal(defaults.tractId,'36061000100');assert.equal(defaults.originId,'36061000100-2');assert.equal(defaults.focus,false);
  const linked=initialSelection(overview,'?origin=36061000100-1&threshold=20&wait=15');
  assert.equal(linked.tractId,'36061000100');assert.equal(linked.originId,'36061000100-1');assert.equal(linked.focus,true);
  assert.equal(linked.threshold,20);assert.equal(linked.waitSeconds,15);
  const invalid=initialSelection(overview,'?origin=36061999999-1');
  assert.equal(invalid.originId,'36061000100-2');assert.equal(invalid.focus,false);
});

test('paired borough summaries retain unknown weights in each group denominator and keep empty tracts',()=>{
  const boroughAtlas={stores:[{id:'super',group:'supermarket',coordinates:[-74,40.7]},{id:'convenience',group:'convenience',coordinates:[-74,40.7]}],
    tracts:{features:[{...tract,properties:{id:'a',borough:'Brooklyn'}},{...tract,properties:{id:'b',borough:'Queens'}},{...tract,properties:{id:'empty',borough:'Queens'}}]},
    origins:[{id:'known',tractId:'a',weight:100,coordinates:[-74,40.7],times:[[0,10,800,0,600],[1,20,1600,0,1200]],nearest:{supermarket:{storeIndex:0,minutes:10},convenience:{storeIndex:1,minutes:20}}},
      {id:'unknown',tractId:'a',weight:50,coordinates:[-74,40.7],routingStatus:'unresolved-access',times:[],nearest:{supermarket:{status:'unresolved-access'},convenience:{status:'unresolved-access'}}},
      {id:'queens',tractId:'b',weight:20,coordinates:[-74,40.7],times:[[0,25,2000,0,1500],[1,5,400,0,300]],nearest:{supermarket:{storeIndex:0,minutes:25},convenience:{storeIndex:1,minutes:5}}}]};
  const boroughs=summarizeBoroughs(buildTractMetrics(boroughAtlas,{threshold:15}),['Queens','Brooklyn']);
  assert.deepEqual(boroughs.map(b=>b.borough),['Queens','Brooklyn']);
  const brooklyn=boroughs[1];assert.equal(brooklyn.totalWeight,150);
  assert.equal(brooklyn.supermarket.coverage,2/3);assert.equal(brooklyn.convenience.coverage,0);
  assert.equal(brooklyn.supermarket.unknownWeight,50);assert.equal(brooklyn.convenience.unknownWeight,50);
  assert.equal(boroughs[0].tractCount,2);assert.equal(boroughs[0].supermarket.coverage,0);assert.equal(boroughs[0].convenience.coverage,1);
});

test('origin access focus contains actual source and routing evidence at a useful minimum building scale',()=>{
  const source=[-74.01,40.7],routing=[-74.0098,40.7001],candidate=[-74.0102,40.7003];
  const target=originAccessFocus({originalCoordinates:source,coordinates:routing,naiveConnectorPath:[source,candidate]});
  assert.equal(target.maxZoom,19);assert.equal(target.whole,false);
  const bounds=geometryBounds(target.geometry);
  for(const point of [source,routing,candidate])assert(point[0]>bounds[0][0]&&point[0]<bounds[1][0]&&point[1]>bounds[0][1]&&point[1]<bounds[1][1]);
  assert((bounds[1][1]-bounds[0][1])*111320>=100);
  assert((bounds[1][1]-bounds[0][1])*111320<160);
  assert.equal(originAccessFocus({coordinates:[null,NaN]}),null);
  const acceptedEnd=[-74.012,40.7];
  const withAccepted=geometryBounds(originAccessFocus({coordinates:source},[source,acceptedEnd]).geometry);
  assert(withAccepted[0][0]<acceptedEnd[0]);assert(withAccepted[1][0]>source[0]);
});

test('whole-city fitting reserves measured legend space without changing local fit padding',()=>{
  const whole=viewportPadding(700,804,{whole:true,legendHeight:140});
  assert.equal(whole.bottom,225);assert.equal(whole.top,40);assert.equal(whole.left,40);
  assert(whole.bottom>140+45);
  assert.equal(viewportPadding(700,804,{whole:false,legendHeight:140}),70);
  for(const {width,height,legendHeight} of [
    {width:700,height:516,legendHeight:221},
    {width:358,height:528,legendHeight:240},
  ]){
    const padding=viewportPadding(width,height,{whole:true,legendHeight});
    assert(padding.bottom>=legendHeight+85,'whole-city bounds should clear the expanded legend');
    assert(height-padding.top-padding.bottom>=64,'the fitted map should retain usable height');
  }
  const short=viewportPadding(300,200,{whole:true,legendHeight:140});
  assert(Number.isFinite(short.bottom));
  assert(200-short.top-short.bottom>=64-1e-9);
  assert.equal(viewportPadding(300,200,{whole:false,legendHeight:140}),200/6);
  const tiny=viewportPadding(180,120,{whole:true,legendHeight:240});
  assert(Number.isFinite(tiny.bottom));assert(120-tiny.top-tiny.bottom>=40);
});
