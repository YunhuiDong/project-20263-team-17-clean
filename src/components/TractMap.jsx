import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeckGL } from '@deck.gl/react';
import { WebMercatorViewport } from '@deck.gl/core';
import { GeoJsonLayer, PathLayer, ScatterplotLayer } from '@deck.gl/layers';
import Map from 'react-map-gl/maplibre';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import {Focus} from 'lucide-react';
import { selectRouteDetails } from '../lib/cityAnalysis';
import { cityInfo, geometryBounds, initialMapView, mapFocus, originAccessFocus, viewportPadding } from '../lib/cityConfig';
import { mapLegend, tractColor, catchmentLegend, catchmentColor, catchmentState, CATCHMENT_NO_ORIGINS, CATCHMENT_NOT_ASSESSED } from '../lib/mapEncoding';
import './CatchmentLegend.css';
import {tractTooltipValue} from '../lib/tractTooltip';
maplibregl.setWorkerUrl(maplibreWorkerUrl);
const GROUP_COLORS = { supermarket: [21,105,82], convenience: [203,104,71] };
const STYLE = {version:8,sources:{osm:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,attribution:'© OpenStreetMap contributors'}},layers:[{id:'osm',type:'raster',source:'osm',paint:{'raster-saturation':-0.8,'raster-opacity':0.68}}]};
export default function TractMap({atlas,analysis,group,mode,threshold,waitSeconds,selectedTractId,selectedStoreId,selectedOriginId,onSelectTract,onSelectStore,onSelectOrigin,layers,routeData,routeLoading,routeError,scenarioLoading,scenarioError,catchmentLoading,catchmentError,focusToken,excludedStoreId}) {
  const ref=useRef(null),legendRef=useRef(null), [view,setView]=useState(()=>initialMapView(atlas)),[hover,setHover]=useState(null),[tileError,setTileError]=useState(false),[renderError,setRenderError]=useState(false);
  const [size,setSize]=useState({width:0,height:0});
  const focusIntent=useRef({token:null,atlas:null,geometry:null,whole:true});
  const city=cityInfo(atlas);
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
    const padding=viewportPadding(width,height,{whole,legendHeight:legendRef.current?.clientHeight||0});
    const next=new WebMercatorViewport({width,height}).fitBounds(bounds,{padding,maxZoom});
    setView({longitude:next.longitude,latitude:next.latitude,zoom:next.zoom,pitch:0,bearing:0,transitionDuration:window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:700});
  },[size.width,size.height]);
  useEffect(()=>{
    if(focusIntent.current.token!==focusToken||focusIntent.current.atlas!==atlas){
      focusIntent.current={token:focusToken,atlas,...mapFocus(atlas,analysis,{selectedTractId,selectedStoreId,focused:focusToken>0})};
    }
    fit(focusIntent.current.geometry,focusIntent.current.whole,focusIntent.current.maxZoom);
  },[atlas,focusToken,fit]);
  const showWholeCity=()=>{focusIntent.current={token:focusToken,atlas,geometry:atlas.boundary,whole:true};fit(atlas.boundary,true);};
  const features=atlas.tracts?.features||[], stores=atlas.stores||[], selectedMetric=analysis.byId.get(selectedTractId);
  const selectedStoreRecord=stores.find(s=>s.id===selectedStoreId);
  const assessedDestinationState=catchmentState(selectedStoreRecord,layers.catchment,excludedStoreId);
  const destinationState=assessedDestinationState==='active'?(scenarioError||catchmentError?'error':scenarioLoading||catchmentLoading?'loading':'active'):assessedDestinationState;
  const catchmentVisible=destinationState!=='hidden';
  const catchmentGroup=selectedStoreRecord?.group||group;
  const storeAccessUnknown=catchmentState(selectedStoreRecord,true)==='unassessed';
  const activeRoutes=useMemo(()=>selectRouteDetails(routeData?.routes,stores,selectedMetric?.rows||[],{group,selectedStoreId,selectedOriginId,excludedStoreId,threshold,waitSeconds}),[routeData,stores,selectedMetric,group,selectedStoreId,selectedOriginId,excludedStoreId,threshold,waitSeconds]);
  const connectors=activeRoutes.flatMap((route)=>['originConnector','storeConnector'].map(key=>({path:route[key],group:route.group||group})).filter(item=>item.path?.length>1));
  const origins=selectedMetric?.rows.map(row=>row.origin)||[];
  const selectedOrigin=origins.find(origin=>origin.id===selectedOriginId);
  const inspectOriginAccess=()=>{const target=originAccessFocus(selectedOrigin,activeRoutes.find(route=>route.originId===selectedOriginId)?.originConnector||[]);if(!target)return;focusIntent.current={token:focusToken,atlas,...target};fit(target.geometry,target.whole,target.maxZoom);};
  const rejectedShortcut=!selectedStoreId&&selectedOrigin?.naiveConnectorConflict&&selectedOrigin.naiveConnectorPath?.length>1?[{path:selectedOrigin.naiveConnectorPath}]:[];
  const footprints=routeData?.buildings||{type:'FeatureCollection',features:[]};
  const entrances=routeData?.entrances||{type:'FeatureCollection',features:[]};
  const deckLayers=useMemo(()=>[
    new GeoJsonLayer({id:'tract-travel-time',data:atlas.tracts,visible:layers.tracts&&!catchmentVisible,filled:true,stroked:true,getFillColor:f=>tractColor(analysis.byId.get(String(f.properties.id??f.properties.geoid??f.id)),group,mode,threshold),getLineColor:[255,255,245,140],getLineWidth:0.6,lineWidthUnits:'pixels',lineWidthMinPixels:0.35,pickable:true,onHover:info=>setHover(info.object?{...info,kind:'tract'}:null),onClick:({object})=>object&&onSelectTract(String(object.properties.id??object.properties.geoid??object.id)),updateTriggers:{getFillColor:[analysis,group,mode,threshold]}}),
    new GeoJsonLayer({id:'store-catchment',data:atlas.tracts,visible:catchmentVisible,filled:true,stroked:true,getFillColor:f=>destinationState==='loading'||destinationState==='error'?CATCHMENT_NOT_ASSESSED:catchmentColor(analysis.byId.get(String(f.properties.id??f.properties.geoid??f.id)),catchmentGroup,destinationState),getLineColor:[255,255,245,175],getLineWidth:0.6,lineWidthUnits:'pixels',lineWidthMinPixels:0.35,pickable:true,onHover:info=>setHover(info.object?{...info,kind:'tract'}:null),onClick:({object})=>object&&onSelectTract(String(object.properties.id??object.properties.geoid??object.id)),updateTriggers:{getFillColor:[analysis,catchmentGroup,destinationState]}}),
    new GeoJsonLayer({id:'city-boundary',data:atlas.boundary,filled:false,getLineColor:[52,77,60,210],getLineWidth:1.4,lineWidthUnits:'pixels',pickable:false}),
    new GeoJsonLayer({id:'selected-tract',data:selectedMetric?.feature||{type:'FeatureCollection',features:[]},filled:false,getLineColor:[31,58,42,255],getLineWidth:3,lineWidthUnits:'pixels',pickable:false}),
    new GeoJsonLayer({id:'building-footprints',data:footprints,visible:layers.buildings,filled:true,getFillColor:f=>f.properties?.intersectsRejectedApproach?[145,88,61,185]:[112,105,93,145],getLineColor:f=>f.properties?.intersectsRejectedApproach?[113,61,38,245]:[92,82,69,210],getLineWidth:0.7,lineWidthUnits:'pixels',pickable:false}),
    new PathLayer({id:'rejected-access-shortcut',data:rejectedShortcut,visible:layers.buildings,getPath:item=>item.path,getColor:[184,58,48,240],getWidth:2,widthUnits:'pixels',capRounded:true,pickable:false}),
    new PathLayer({id:'network-route-halo',data:activeRoutes,visible:layers.routes,getPath:r=>r.networkPath||r.coordinates||[],getColor:[255,255,245,245],getWidth:selectedStoreId?4:7,widthUnits:'pixels',capRounded:true,jointRounded:true}),
    new PathLayer({id:'network-routes',data:activeRoutes,visible:layers.routes,getPath:r=>r.networkPath||r.coordinates||[],getColor:r=>[...GROUP_COLORS[r.group||group],selectedStoreId?155:245],getWidth:selectedStoreId?1.8:3.5,widthUnits:'pixels',capRounded:true,jointRounded:true,pickable:true,onHover:info=>setHover(info.object?{...info,kind:'route'}:null)}),
    new PathLayer({id:'modeled-access-connectors',data:connectors,visible:layers.routes,getPath:r=>r.path,getColor:[193,109,49,235],getWidth:2,widthUnits:'pixels',pickable:false}),
    new GeoJsonLayer({id:'mapped-entrances',data:entrances,visible:layers.buildings,pointRadiusUnits:'pixels',getPointRadius:5,getFillColor:[245,185,65,245],getLineColor:[103,72,22],lineWidthMinPixels:1,pickable:false}),
    new ScatterplotLayer({id:'origin-samples',data:origins,visible:layers.origins,getPosition:o=>o.coordinates,getRadius:o=>o.id===selectedOriginId?6:3.5,radiusUnits:'pixels',getFillColor:o=>o.id===selectedOriginId?[255,233,150,255]:[255,255,247,220],getLineColor:[40,72,53],stroked:true,lineWidthMinPixels:1.2,pickable:true,onClick:({object})=>object&&onSelectOrigin(object.id),updateTriggers:{getRadius:[selectedOriginId],getFillColor:[selectedOriginId]}}),
    new ScatterplotLayer({id:'retailers',data:stores,visible:layers.stores,getPosition:s=>s.coordinates,getRadius:s=>s.id===selectedStoreId?8:view.zoom<11.5?1.7:3.7,radiusUnits:'pixels',radiusMinPixels:1.2,getFillColor:s=>[...GROUP_COLORS[s.group],s.id===selectedStoreId?255:view.zoom<11.5?120:205],getLineColor:s=>[255,255,249,s.id===selectedStoreId||view.zoom>=11.5?255:100],stroked:true,lineWidthMinPixels:view.zoom<11.5?.5:1,pickable:true,onHover:info=>setHover(info.object?{...info,kind:'store'}:null),onClick:({object})=>object&&onSelectStore(object.id),updateTriggers:{getRadius:[selectedStoreId,view.zoom],getFillColor:[selectedStoreId,view.zoom],getLineColor:[selectedStoreId,view.zoom]}}),
  ],[atlas,analysis,group,mode,threshold,layers,selectedMetric,selectedStoreId,selectedOriginId,activeRoutes,connectors,footprints,entrances,origins,stores,rejectedShortcut,view.zoom,catchmentVisible,catchmentGroup,destinationState]);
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
  if(hover?.kind==='route')tooltip=<><strong>Mapped walking route</strong><span>{hover.object.minutes?.toFixed(1)} base minutes</span><small>{hover.object.signalCount||0} mapped traffic signals</small></>;
  return <div className="fp-map-canvas" ref={ref}>
    {!renderError?<DeckGL viewState={view} onViewStateChange={({viewState})=>setView(viewState)} controller={{touchRotate:false}} layers={deckLayers} getCursor={({isDragging,isHovering})=>isDragging?'grabbing':isHovering?'pointer':'grab'} onError={()=>setRenderError(true)}><Map mapStyle={STYLE} reuseMaps onError={()=>setTileError(true)} attributionControl={{compact:true}}/></DeckGL>:<div className="fp-map-fallback"><strong>Map rendering is unavailable.</strong><p>The tract list, access statistics and CSV export remain available. Try Chrome with WebGL enabled.</p></div>}
    <div className="fp-map-top"><span>{city.name.toUpperCase()}</span><span>{features.length.toLocaleString()} census tracts</span></div>
    <div className="fp-map-buttons"><button onClick={showWholeCity} title="Show the entire city" aria-label="Show the entire city">⌖</button>{selectedOrigin&&!selectedStoreId&&<button onClick={inspectOriginAccess} title="Inspect selected origin access" aria-label="Inspect selected origin access"><Focus size={15}/></button>}<button onClick={()=>setView(v=>({...v,zoom:Math.min(19,v.zoom+1)}))} aria-label="Zoom in">+</button><button onClick={()=>setView(v=>({...v,zoom:Math.max(7,v.zoom-1)}))} aria-label="Zoom out">−</button></div>
    <div className={`fp-map-legend${catchmentVisible?' fp-catchment-legend':''}`} ref={legendRef} aria-label={catchmentVisible?'Destination catchment legend':'Tract map legend'}>
      {catchmentVisible?<>
        <strong>Population weight reaching this store</strong>
        <small>{catchmentGroup==='supermarket'?'Supermarket / large store':'Convenience store'} · {selectedStoreRecord.name}</small>
        <small className="fp-catchment-scenario">{threshold}-minute budget · {waitSeconds}s per mapped signal</small>
        {destinationState==='active'?<>
          <div className="fp-map-swatches">{catchmentLegend(catchmentGroup).map(({label,color,darkText})=><span key={label} style={{background:`rgb(${color.join(',')})`,color:darkText?'#182a20':'#fff'}}>{label}</span>)}</div>
          <small>Share of each tract’s represented 2020 population weight, within this time budget.</small>
          <small>Unresolved origin weight stays in the denominator; affected shares are lower bounds.</small>
        </>:<>
          <small className="fp-catchment-status">{destinationState==='loading'?'Loading catchment for the selected budget and signal scenario…':destinationState==='error'?'Catchment data could not be loaded. Use Try again to reload.':destinationState==='unavailable'?'This store is excluded in the current scenario. Catchment is unavailable.':'Destination access is unresolved. Catchment has not been assessed.'}</small>
          <small className="fp-catchment-key"><i style={{background:`rgb(${CATCHMENT_NOT_ASSESSED.slice(0,3).join(',')})`}}/> Not assessed · not 0% coverage</small>
        </>}
        {destinationState!=='loading'&&destinationState!=='error'&&<small className="fp-catchment-key"><i style={{background:`rgb(${CATCHMENT_NO_ORIGINS.slice(0,3).join(',')})`}}/> No represented population</small>}
      </>:<>
        <strong>{mode==='choices'?'Mean nearby choices':mode==='detour'?'Modeled / direct walking time':'Mean modeled walking time'}</strong>
        <div className="fp-map-swatches">{mapLegend(mode).map(({label,color,darkText})=><span key={label} style={{background:`rgb(${color.join(',')})`,color:darkText?'#3c4c36':'#fff',textShadow:darkText?'none':'0 1px 2px #0006'}}>{label}</span>)}</div>
        <small>{mode==='detour'?'Same destination and baseline walking speed':mode==='choices'?`Stores within ${threshold} minutes`:'Minutes · population-weighted origin representatives'}</small>
        <small className="fp-missing-key"><i/> Mixed / no representative origins</small>
        {layers.buildings&&rejectedShortcut.length>0&&<><small className="fp-rejected-key"><i/> Rejected access shortcut · not used by routing</small>{footprints.features?.some(f=>f.properties?.intersectsRejectedApproach)&&<small className="fp-obstacle-key"><i/> Footprint intersecting a rejected approach</small>}</>}
      </>}
    </div>
    {(routeLoading||routeError||selectedStoreId||selectedTractId)&&<div className="fp-route-note">{scenarioError?'Current scenario data could not be loaded. Tract outlines remain available.':scenarioLoading?'Loading current scenario estimates…':routeLoading?'Loading local route and building details…':routeError?'Local detail could not be loaded. Tract results remain available.':selectedStoreId?excludedStoreId===selectedStoreId?'This destination is unavailable in the current scenario.':storeAccessUnknown?'Destination access unresolved. Catchment has not been assessed.':activeRoutes.length?`${activeRoutes.length} representative paths within budget · catchment uses all computed origin samples`:'No stored representative paths within this budget. Catchment still uses all computed origins.':selectedTractId?activeRoutes.length?`${activeRoutes.length} selected-sample paths · click a sample to inspect another`:'No stored path for this selection. Choose a remaining destination for representative routes.':null}</div>}
    {tileError&&<div className="fp-tile-error">Basemap unavailable. Computed layers remain interactive.</div>}
    {tooltip&&<div className="fp-map-tooltip" style={{left:Math.min((hover.x||0)+14,(ref.current?.clientWidth||800)-235),top:Math.max(50,(hover.y||0)-75)}}>{tooltip}</div>}
  </div>;
}
