import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeckGL } from '@deck.gl/react';
import { WebMercatorViewport } from '@deck.gl/core';
import { GeoJsonLayer, PathLayer, ScatterplotLayer } from '@deck.gl/layers';
import Map from 'react-map-gl/maplibre';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import {Focus} from 'lucide-react';
import { routeLayerSelection, selectRouteDetails } from '../lib/cityAnalysis';
import { cityInfo, geometryBounds, initialMapView, mapFocus, originAccessFocus, viewportPadding } from '../lib/cityConfig';
import { mapLegend, tractColor, catchmentLegend, catchmentColor, catchmentState, CATCHMENT_NO_ORIGINS, CATCHMENT_NOT_ASSESSED } from '../lib/mapEncoding';
import './CatchmentLegend.css';
import {routeTimeColor, routeTimeLegend, routeTimeMinutes} from '../lib/routeEncoding';
import './RouteLegend.css';
import {tractTooltipValue} from '../lib/tractTooltip';
maplibregl.setWorkerUrl(maplibreWorkerUrl);
const GROUP_COLORS = { supermarket: [21,105,82], convenience: [203,104,71] };
const STYLE = {version:8,sources:{osm:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,attribution:'© OpenStreetMap contributors'}},layers:[{id:'osm',type:'raster',source:'osm',paint:{'raster-saturation':-0.8,'raster-opacity':0.68}}]};
export default function TractMap({atlas,analysis,group,mode,threshold,waitSeconds,selectedTractId,selectedStoreId,selectedOriginId,onSelectTract,onSelectStore,onSelectOrigin,layers,routeData,routeLoading,routeError,scenarioLoading,scenarioError,catchmentLoading,catchmentError,focusToken,routeFocusToken=0,excludedStoreId}) {
  const ref=useRef(null), [view,setView]=useState(()=>initialMapView(atlas)),[hover,setHover]=useState(null),[tileError,setTileError]=useState(false),[renderError,setRenderError]=useState(false);
  const [size,setSize]=useState({width:0,height:0});
  const focusIntent=useRef({token:null,atlas:null,geometry:null,whole:true});
  const fittedRoute=useRef(null);
  const city=cityInfo(atlas);
  const routeSelection=routeLayerSelection({mode,selectedStoreId,selectedOriginId,catchmentEnabled:layers.catchment});
  const routeStoreId=routeSelection.selectedStoreId;
  useEffect(()=>setHover(null),[selectedTractId,selectedStoreId,selectedOriginId,group,threshold,waitSeconds]);
  useEffect(()=>{
    const element=ref.current;if(!element)return;
    const resize=()=>{const width=element.clientWidth,height=element.clientHeight;setSize(previous=>previous.width===width&&previous.height===height?previous:{width,height});};
    resize();const observer=new ResizeObserver(resize);observer.observe(element);
    return()=>observer.disconnect();
  },[]);
  const fit=useCallback((geometry,whole=false,maxZoom=16)=>{
    const bounds=geometryBounds(geometry);if(!bounds||!size.width||!size.height)return;
    const {width,height}=size;
    // The legends occupy a separate dock, so fit only inside the actual canvas.
    // Leave a small bottom margin for the route-status strip and map attribution.
    const basePadding=viewportPadding(width,height,{whole,legendHeight:0});
    const padding=whole?{...basePadding,bottom:basePadding.top+30}:basePadding;
    const next=new WebMercatorViewport({width,height}).fitBounds(bounds,{padding,maxZoom});
    setView({longitude:next.longitude,latitude:next.latitude,zoom:next.zoom,pitch:0,bearing:0,transitionDuration:window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:700});
  },[size.width,size.height]);
  useEffect(()=>{
    if(focusIntent.current.token!==focusToken||focusIntent.current.atlas!==atlas||focusIntent.current.routeStoreId!==routeStoreId){
      focusIntent.current={token:focusToken,atlas,routeStoreId,...mapFocus(atlas,analysis,{selectedTractId,selectedStoreId:routeStoreId,focused:focusToken>0})};
    }
    fit(focusIntent.current.geometry,focusIntent.current.whole,focusIntent.current.maxZoom);
  },[atlas,focusToken,routeStoreId,fit]);
  const showWholeCity=()=>{focusIntent.current={token:focusToken,atlas,routeStoreId,geometry:atlas.boundary,whole:true};fit(atlas.boundary,true);};
  const features=atlas.tracts?.features||[], stores=atlas.stores||[], selectedMetric=analysis.byId.get(selectedTractId);
  const selectedStoreRecord=stores.find(s=>s.id===selectedStoreId);
  const assessedDestinationState=catchmentState(selectedStoreRecord,layers.catchment,excludedStoreId);
  const destinationState=assessedDestinationState==='active'?(scenarioError||catchmentError?'error':scenarioLoading||catchmentLoading?'loading':'active'):assessedDestinationState;
  const catchmentVisible=destinationState!=='hidden';
  const catchmentGroup=selectedStoreRecord?.group||group;
  const storeAccessUnknown=catchmentState(selectedStoreRecord,true)==='unassessed';
  const activeRoutes=useMemo(()=>scenarioLoading||scenarioError||routeLoading||routeError?[]:selectRouteDetails(routeData?.routes,stores,selectedMetric?.rows||[],{group,selectedStoreId:routeStoreId,selectedOriginId:routeSelection.selectedOriginId,excludedStoreId,threshold,waitSeconds}),[routeData,stores,selectedMetric,group,routeStoreId,routeSelection.selectedOriginId,excludedStoreId,threshold,waitSeconds,scenarioLoading,scenarioError,routeLoading,routeError]);
  const drawnRoutes=useMemo(()=>[...activeRoutes].sort((a,b)=>Number(a.originId===selectedOriginId)-Number(b.originId===selectedOriginId)),[activeRoutes,selectedOriginId]);
  const connectors=activeRoutes.flatMap((route)=>['originConnector','storeConnector'].map(key=>({path:route[key],group:route.group||group})).filter(item=>item.path?.length>1));
  const origins=selectedMetric?.rows.map(row=>row.origin)||[];
  const selectedOrigin=origins.find(origin=>origin.id===selectedOriginId);
  const directReferences=!routeStoreId&&selectedOrigin?activeRoutes.filter(route=>route.originId===selectedOriginId).map(route=>({path:[selectedOrigin.coordinates,(stores[route.storeIndex]||stores.find(store=>store.id===route.storeId))?.coordinates]})).filter(reference=>reference.path.every(point=>Array.isArray(point)&&point.length>=2)):[];
  const fitSelectedRoute=()=>{
    const coordinates=[...activeRoutes.flatMap(route=>[...(route.networkPath||route.coordinates||[]),...(route.originConnector||[]),...(route.storeConnector||[])]),...directReferences.flatMap(reference=>reference.path)].filter(point=>Array.isArray(point)&&point.length>=2&&point.slice(0,2).every(Number.isFinite));
    if(!coordinates.length)return false;
    const target={geometry:{type:'MultiPoint',coordinates},whole:false,maxZoom:16};
    focusIntent.current={token:focusToken,atlas,routeStoreId,...target};fit(target.geometry,target.whole,target.maxZoom);
    return true;
  };
  useEffect(()=>{
    if(!routeFocusToken||routeStoreId||routeLoading||routeError||scenarioLoading||scenarioError)return;
    const key=`${routeFocusToken}:${selectedTractId}:${selectedOriginId}:${group}:${waitSeconds}:${excludedStoreId}`;
    if(fittedRoute.current===key)return;
    if(fitSelectedRoute())fittedRoute.current=key;
  },[routeFocusToken,selectedTractId,selectedOriginId,routeStoreId,group,waitSeconds,excludedStoreId,routeLoading,routeError,scenarioLoading,scenarioError,activeRoutes,fit]);
  const inspectOriginAccess=()=>{const target=originAccessFocus(selectedOrigin,activeRoutes.find(route=>route.originId===selectedOriginId)?.originConnector||[]);if(!target)return;focusIntent.current={token:focusToken,atlas,routeStoreId,...target};fit(target.geometry,target.whole,target.maxZoom);};
  const rejectedShortcut=!routeStoreId&&selectedOrigin?.naiveConnectorConflict&&selectedOrigin.naiveConnectorPath?.length>1?[{path:selectedOrigin.naiveConnectorPath}]:[];
  const footprints=routeData?.buildings||{type:'FeatureCollection',features:[]};
  const entrances=routeData?.entrances||{type:'FeatureCollection',features:[]};
  const deckLayers=useMemo(()=>[
    new GeoJsonLayer({id:'tract-travel-time',data:atlas.tracts,visible:layers.tracts&&!catchmentVisible,filled:true,stroked:true,getFillColor:f=>tractColor(analysis.byId.get(String(f.properties.id??f.properties.geoid??f.id)),group,mode,threshold),getLineColor:[255,255,245,140],getLineWidth:0.6,lineWidthUnits:'pixels',lineWidthMinPixels:0.35,pickable:true,onHover:info=>setHover(info.object?{...info,kind:'tract'}:null),onClick:({object})=>object&&onSelectTract(String(object.properties.id??object.properties.geoid??object.id)),updateTriggers:{getFillColor:[analysis,group,mode,threshold]}}),
    new GeoJsonLayer({id:'store-catchment',data:atlas.tracts,visible:catchmentVisible,filled:true,stroked:true,getFillColor:f=>destinationState==='loading'||destinationState==='error'?CATCHMENT_NOT_ASSESSED:catchmentColor(analysis.byId.get(String(f.properties.id??f.properties.geoid??f.id)),catchmentGroup,destinationState),getLineColor:[255,255,245,175],getLineWidth:0.6,lineWidthUnits:'pixels',lineWidthMinPixels:0.35,pickable:true,onHover:info=>setHover(info.object?{...info,kind:'tract'}:null),onClick:({object})=>object&&onSelectTract(String(object.properties.id??object.properties.geoid??object.id)),updateTriggers:{getFillColor:[analysis,catchmentGroup,destinationState]}}),
    new GeoJsonLayer({id:'city-boundary',data:atlas.boundary,filled:false,getLineColor:[52,77,60,210],getLineWidth:1.4,lineWidthUnits:'pixels',pickable:false}),
    new GeoJsonLayer({id:'selected-tract',data:selectedMetric?.feature||{type:'FeatureCollection',features:[]},filled:false,getLineColor:[31,58,42,255],getLineWidth:3,lineWidthUnits:'pixels',pickable:false}),
    new GeoJsonLayer({id:'building-footprints',data:footprints,visible:layers.buildings,filled:true,getFillColor:f=>f.properties?.intersectsRejectedApproach?[145,88,61,185]:[112,105,93,145],getLineColor:f=>f.properties?.intersectsRejectedApproach?[113,61,38,245]:[92,82,69,210],getLineWidth:0.7,lineWidthUnits:'pixels',pickable:false}),
    new PathLayer({id:'rejected-access-shortcut',data:rejectedShortcut,visible:layers.buildings,getPath:item=>item.path,getColor:[184,58,48,240],getWidth:2,widthUnits:'pixels',capRounded:true,pickable:false}),
    new PathLayer({id:'selected-direct-reference',data:directReferences,visible:layers.routes&&mode==='detour',getPath:reference=>reference.path,getColor:[99,112,124,220],getWidth:1.5,widthUnits:'pixels',pickable:false}),
    new PathLayer({id:'network-route-halo',data:drawnRoutes,visible:layers.routes,getPath:r=>r.networkPath||r.coordinates||[],getColor:[255,255,245,245],getWidth:r=>!routeStoreId&&r.originId===selectedOriginId?7:4.6,widthUnits:'pixels',capRounded:true,jointRounded:true,updateTriggers:{getWidth:[routeStoreId,selectedOriginId]}}),
    new PathLayer({id:'network-routes',data:drawnRoutes,visible:layers.routes,getPath:r=>r.networkPath||r.coordinates||[],getColor:r=>routeTimeColor(r,waitSeconds),getWidth:r=>!routeStoreId&&r.originId===selectedOriginId?3.5:2.2,widthUnits:'pixels',capRounded:true,jointRounded:true,pickable:true,onHover:info=>setHover(info.object?{...info,kind:'route'}:null),onClick:({object})=>{if(!routeStoreId&&object&&origins.some(origin=>origin.id===object.originId))onSelectOrigin(object.originId);},updateTriggers:{getColor:[waitSeconds],getWidth:[routeStoreId,selectedOriginId]}}),
    new PathLayer({id:'modeled-access-connectors',data:connectors,visible:layers.routes,getPath:r=>r.path,getColor:[193,109,49,235],getWidth:2,widthUnits:'pixels',pickable:false}),
    new GeoJsonLayer({id:'mapped-entrances',data:entrances,visible:layers.buildings,pointRadiusUnits:'pixels',getPointRadius:5,getFillColor:[245,185,65,245],getLineColor:[103,72,22],lineWidthMinPixels:1,pickable:false}),
    new ScatterplotLayer({id:'origin-samples',data:origins,visible:layers.origins,getPosition:o=>o.coordinates,getRadius:o=>o.id===selectedOriginId?6.5:3.5,radiusUnits:'pixels',getFillColor:o=>o.id===selectedOriginId?[255,210,107,255]:[255,255,247,220],getLineColor:o=>o.id===selectedOriginId?[142,74,11,255]:[40,72,53,255],stroked:true,lineWidthMinPixels:1.5,pickable:true,onClick:({object})=>object&&onSelectOrigin(object.id),updateTriggers:{getRadius:[selectedOriginId],getFillColor:[selectedOriginId],getLineColor:[selectedOriginId]}}),
    new ScatterplotLayer({id:'retailers',data:stores,visible:layers.stores,getPosition:s=>s.coordinates,getRadius:s=>s.id===selectedStoreId?8:view.zoom<11.5?1.7:3.7,radiusUnits:'pixels',radiusMinPixels:1.2,getFillColor:s=>[...GROUP_COLORS[s.group],s.id===selectedStoreId?255:view.zoom<11.5?120:205],getLineColor:s=>[255,255,249,s.id===selectedStoreId||view.zoom>=11.5?255:100],stroked:true,lineWidthMinPixels:view.zoom<11.5?.5:1,pickable:true,onHover:info=>setHover(info.object?{...info,kind:'store'}:null),onClick:({object})=>object&&onSelectStore(object.id),updateTriggers:{getRadius:[selectedStoreId,view.zoom],getFillColor:[selectedStoreId,view.zoom],getLineColor:[selectedStoreId,view.zoom]}}),
  ],[atlas,analysis,group,mode,threshold,waitSeconds,layers,selectedMetric,selectedStoreId,routeStoreId,selectedOriginId,drawnRoutes,directReferences,connectors,footprints,entrances,origins,stores,rejectedShortcut,view.zoom,catchmentVisible,catchmentGroup,destinationState]);
  let tooltip=null;
  if(hover?.kind==='tract'){
    const m=analysis.byId.get(String(hover.object.properties.id??hover.object.properties.geoid??hover.object.id));
    const hasPopulation=m?.originCount>0&&m.totalWeight>0;
    const unknownWeight=m?.[catchmentGroup]?.unknownWeight||0;
    const share=m?.catchmentShare;
    const catchmentText=destinationState==='loading'?'Loading catchment for this scenario…':destinationState==='error'?'Catchment data could not be loaded':destinationState==='unavailable'?'Destination unavailable; catchment not assessed':destinationState==='unassessed'?'Destination access unresolved; catchment not assessed':!hasPopulation?'No represented population':typeof share==='number'&&Number.isFinite(share)?`${unknownWeight>0?'≥':''}${(share*100).toFixed(1)}% of represented weight reaches this store`:'Catchment not assessed';
    tooltip=<><strong>{m?.name}</strong><span>{catchmentVisible?catchmentText:scenarioError?'Current scenario data could not be loaded':scenarioLoading?'Loading current scenario…':tractTooltipValue(m?.[group],mode)}</span><small>{catchmentVisible?`${threshold}-minute budget · ${waitSeconds}s per mapped signal`:`${m?.originCount} weighted origin representatives`}</small>{catchmentVisible&&destinationState==='active'&&hasPopulation&&<small>{m.totalWeight.toLocaleString()} represented 2020 population weight{unknownWeight>0?` · ${unknownWeight.toLocaleString()} unresolved weight retained in denominator`:''}</small>}</>;
  }
  if(hover?.kind==='store')tooltip=<><strong>{hover.object.name}</strong><span>{hover.object.group==='supermarket'?'Supermarket / large store':'Convenience store'}</span><small>Click to view modeled catchment</small></>;
  if(hover?.kind==='route'){
    const minutes=routeTimeMinutes(hover.object,waitSeconds);
    const destination=stores[hover.object.storeIndex]||stores.find(store=>store.id===hover.object.storeId);
    tooltip=<><strong>{routeStoreId?'Selected-store path':'Nearest-store path'}</strong><span>{minutes===null?'Travel time unavailable':`${minutes.toFixed(1)} minutes · current scenario`}</span><small>{destination?.name}</small><small>Whole trip, including accepted access links</small><small>{hover.object.signalCount||0} mapped signals · {waitSeconds}s assumed wait each</small></>;
  }
  const shownTimes=activeRoutes.map(route=>routeTimeMinutes(route,waitSeconds)).filter(value=>value!==null);
  const expectedNearestCount=(selectedMetric?.rows||[]).filter(row=>Number.isFinite(row[group]?.minutes)&&(!routeSelection.selectedOriginId||row.origin.id===routeSelection.selectedOriginId)).length;
  const selectedPathTime=routeTimeMinutes(activeRoutes.find(route=>route.originId===selectedOriginId),waitSeconds);
  const pathRange=shownTimes.length?`${Math.min(...shownTimes).toFixed(1)}–${Math.max(...shownTimes).toFixed(1)} min`:null;
  const routeTimeStatus=!layers.routes?'Walking paths are hidden':scenarioError?'Current scenario unavailable':scenarioLoading?'Loading current scenario…':routeLoading?'Loading stored path geometry…':routeError?'Stored path geometry unavailable':routeStoreId?(shownTimes.length?`${shownTimes.length} shown paths: ${pathRange}`:'No stored representative paths within budget'):expectedNearestCount?`${activeRoutes.length} / ${expectedNearestCount} finite nearest paths available${pathRange?` · ${pathRange}`:''}`:'No finite nearest paths for this selection';
  const routeScope=routeStoreId?'Selected-store paths · catchment':mode==='detour'?'Nearest-store path · selected origin':'Nearest-store routes · selected tract';
  const routeNote=scenarioError?'Current scenario data could not be loaded. Tract outlines remain available.':scenarioLoading?'Loading current scenario estimates…':routeLoading?'Loading local route and building details…':routeError?'Local detail could not be loaded. Tract results remain available.':routeStoreId?excludedStoreId===routeStoreId?'This destination is unavailable in the current scenario.':storeAccessUnknown?'Destination access unresolved. Catchment has not been assessed.':activeRoutes.length?`${activeRoutes.length} selected-store paths within budget · catchment uses all computed origins`:'No stored representative paths within this budget. Catchment still uses all computed origins.':selectedTractId?activeRoutes.length?`${activeRoutes.length} current nearest-store ${activeRoutes.length===1?'path':'paths'} · ${mode==='detour'?'selected origin':'selected tract; click a path to inspect'}`:'Current nearest geometry is unavailable; no other destination is substituted.':null;
  return <div className="fp-map-stage"><div className="fp-map-canvas" ref={ref}>
    {!renderError?<DeckGL viewState={view} onViewStateChange={({viewState})=>setView(viewState)} controller={{touchRotate:false}} layers={deckLayers} getCursor={({isDragging,isHovering})=>isDragging?'grabbing':isHovering?'pointer':'grab'} onError={()=>setRenderError(true)}><Map mapStyle={STYLE} reuseMaps onError={()=>setTileError(true)} attributionControl={{compact:true}}/></DeckGL>:<div className="fp-map-fallback"><strong>Map rendering is unavailable.</strong><p>The tract list, access statistics and CSV export remain available. Try Chrome with WebGL enabled.</p></div>}
    <div className="fp-map-top"><span>{city.name.toUpperCase()}</span><span>{features.length.toLocaleString()} census tracts</span></div>
    <div className="fp-map-buttons"><button onClick={showWholeCity} title="Show the entire city" aria-label="Show the entire city">⌖</button>{activeRoutes.length>0&&<button onClick={fitSelectedRoute} title="Fit the complete selected route" aria-label="Fit the complete selected route">↔</button>}{selectedOrigin&&!routeStoreId&&<button onClick={inspectOriginAccess} title="Inspect selected origin access" aria-label="Inspect selected origin access"><Focus size={15}/></button>}<button onClick={()=>setView(v=>({...v,zoom:Math.min(19,v.zoom+1)}))} aria-label="Zoom in">+</button><button onClick={()=>setView(v=>({...v,zoom:Math.max(7,v.zoom-1)}))} aria-label="Zoom out">−</button></div>
    {routeNote&&<div className="fp-route-note">{routeNote}</div>}
    {tileError&&<div className="fp-tile-error">Basemap unavailable. Computed layers remain interactive.</div>}
    {tooltip&&<div className="fp-map-tooltip" style={{left:Math.min((hover.x||0)+14,(ref.current?.clientWidth||800)-235),top:Math.max(50,(hover.y||0)-75)}}>{tooltip}</div>}
    </div>
    <div className="fp-map-legend-dock" aria-label="Independent map encodings">
    <div className={`fp-map-legend${catchmentVisible?' fp-catchment-legend':''}`} aria-label={catchmentVisible?'Destination catchment legend':'Tract map legend'}>
      {catchmentVisible?<>
        <strong>Population weight reaching this store</strong>
        <small>{catchmentGroup==='supermarket'?'Supermarket / large store':'Convenience store'} · {selectedStoreRecord.name}</small>
        <small className="fp-catchment-scenario">{threshold}-minute budget · {waitSeconds}s per mapped signal</small>
        {destinationState==='active'?<>
          <div className="fp-map-swatches">{catchmentLegend(catchmentGroup).map(({label,color,darkText})=><span key={label} style={{background:`rgb(${color.join(',')})`,color:darkText?'#182a20':'#fff'}}>{label}</span>)}</div>
          <details className="fp-encoding-notes"><summary>How the share is calculated</summary><p>Share of each tract’s represented 2020 population weight within this time budget. Unresolved origin weight stays in the denominator; affected shares are lower bounds.</p></details>
        </>:<>
          <small className="fp-catchment-status">{destinationState==='loading'?'Loading catchment for the selected budget and signal scenario…':destinationState==='error'?'Catchment data could not be loaded. Use Try again to reload.':destinationState==='unavailable'?'This store is excluded in the current scenario. Catchment is unavailable.':'Destination access is unresolved. Catchment has not been assessed.'}</small>
          <small className="fp-catchment-key"><i style={{background:`rgb(${CATCHMENT_NOT_ASSESSED.slice(0,3).join(',')})`}}/> Not assessed · not 0% coverage</small>
        </>}
        {destinationState!=='loading'&&destinationState!=='error'&&<small className="fp-catchment-key"><i style={{background:`rgb(${CATCHMENT_NO_ORIGINS.slice(0,3).join(',')})`}}/> No represented population</small>}
      </>:<>
        <strong>{mode==='choices'?'Mean nearby choices':mode==='detour'?'Modeled / direct walking time':'Mean modeled walking time'}</strong>
        <div className="fp-map-swatches">{mapLegend(mode).map(({label,color,darkText})=><span key={label} style={{background:`rgb(${color.join(',')})`,color:darkText?'#3c4c36':'#fff',textShadow:darkText?'none':'0 1px 2px #0006'}}>{label}</span>)}</div>
        <small>{mode==='detour'?'Same destination and baseline walking speed':mode==='choices'?`Stores within ${threshold} minutes`:'Minutes · population-weighted origin representatives'}</small>
        {mode==='detour'&&layers.routes&&directReferences.length>0&&<small className="fp-direct-reference-key"><i style={{display:'inline-block',width:18,height:2,background:'#63707c',marginRight:6,verticalAlign:'middle'}}/> Direct reference · not a walkable path</small>}
        <small className="fp-missing-key"><i/> Mixed / no representative origins</small>
        {layers.buildings&&rejectedShortcut.length>0&&<><small className="fp-rejected-key"><i/> Rejected access shortcut · not used by routing</small>{footprints.features?.some(f=>f.properties?.intersectsRejectedApproach)&&<small className="fp-obstacle-key"><i/> Footprint intersecting a rejected approach</small>}</>}
      </>}
    </div>
    <section className="fp-route-time-legend" aria-label="Whole-route travel time legend, minutes">
      <strong>{routeScope}</strong>
      <div className="fp-route-time-swatches" role="list" aria-label="Purple paths, darker means longer whole-trip time">
        {routeTimeLegend().map(({label,color},index)=><span role="listitem" key={label} aria-label={index===6?'30 minutes or more':`${index*5} to less than ${(index+1)*5} minutes`}><i aria-hidden="true" style={{background:`rgb(${color.join(',')})`}}/>{label}</span>)}
      </div>
      <small className="fp-route-time-status" aria-live="polite">{routeTimeStatus}</small>
      {!routeStoreId&&selectedPathTime!==null&&<small>Highlighted origin · {selectedPathTime.toFixed(1)} min</small>}
      <small>Whole trip · {waitSeconds}s per mapped signal</small>
      <details className="fp-encoding-notes"><summary>How route colors work</summary><p>{routeStoreId?'These paths go to the selected store; that store may not be an origin’s nearest destination. Tract fills show its reached population share.':mode==='time'?'Each shown path matches one representative origin’s current nearest-store time, an input to the tract mean. The calculation panel retains all origin weights and times, including those without available geometry.':'These are current nearest-store paths. The paired comparison inspects one origin; nearby-choice counts include other destinations as well.'} {!routeStoreId&&'A missing matching path is omitted; another destination’s geometry is never substituted.'}</p><p>Each path has one color for its whole-trip time, including accepted approaches and the current hypothetical signal wait. Color does not accumulate along the path. {mode!=='detour'&&!routeStoreId&&'All available representative paths remain visible; the selected origin is highlighted.'}</p><p>Route time, tract means and catchment shares have independent legends. Nearest-store paths are not trimmed to the walking budget because their times contribute to the mean. Paths are modeled examples, not observed travel volumes; basemap roads provide context.</p><p>Orange links connect origins and destinations to the walking network. A gold point is the selected origin. Gray lines are direct references; red shortcuts were rejected.</p></details>
    </section>
    </div>
  </div>;
}
