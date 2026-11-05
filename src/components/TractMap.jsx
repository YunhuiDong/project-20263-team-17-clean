import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeckGL } from '@deck.gl/react';
import { WebMercatorViewport } from '@deck.gl/core';
import { GeoJsonLayer, PathLayer, ScatterplotLayer } from '@deck.gl/layers';
import Map from 'react-map-gl/maplibre';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { formatMinutes, selectRouteDetails } from '../lib/laAnalysis';
import { mapLegend, tractColor } from '../lib/mapEncoding';
maplibregl.setWorkerUrl(maplibreWorkerUrl);
const GROUP_COLORS = { supermarket: [21,105,82], convenience: [203,104,71] };
const INITIAL = {longitude:-118.33,latitude:34.055,zoom:9.25,pitch:0,bearing:0};
const STYLE = {version:8,sources:{osm:{type:'raster',tiles:['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],tileSize:256,attribution:'© OpenStreetMap contributors'}},layers:[{id:'osm',type:'raster',source:'osm',paint:{'raster-saturation':-0.8,'raster-opacity':0.68}}]};
function coordinates(geometry) {
  if (!geometry) return [];
  return geometry.type === 'Polygon' ? geometry.coordinates.flat() : geometry.type === 'MultiPolygon' ? geometry.coordinates.flat(2) : [];
}
export default function TractMap({atlas,analysis,group,mode,threshold,waitSeconds,selectedTractId,selectedStoreId,selectedOriginId,onSelectTract,onSelectStore,onSelectOrigin,layers,routeData,routeLoading,routeError,focusToken,excludedStoreId}) {
  const ref=useRef(null), [view,setView]=useState(INITIAL),[hover,setHover]=useState(null),[tileError,setTileError]=useState(false),[renderError,setRenderError]=useState(false);
  const fitted=useRef(false);
  const fit=useCallback((geometry,whole=false)=>{
    const points=coordinates(geometry); if(!points.length) return;
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const width=ref.current?.clientWidth||800,height=ref.current?.clientHeight||650;
    const next=new WebMercatorViewport({width,height}).fitBounds([[Math.min(...xs),Math.min(...ys)],[Math.max(...xs),Math.max(...ys)]],{padding:Math.min(whole?40:70,width/6,height/6),maxZoom:16});
    setView({...INITIAL,longitude:next.longitude,latitude:next.latitude,zoom:next.zoom,transitionDuration:700});
  },[]);
  useEffect(()=>{if(atlas?.boundary&&!fitted.current){fit(atlas.boundary.geometry||atlas.boundary,true);fitted.current=true;}},[atlas,fit]);
  useEffect(()=>{if(!focusToken)return;const store=atlas.stores.find(s=>s.id===selectedStoreId);if(store){const [x,y]=store.coordinates;fit({type:'Polygon',coordinates:[[[x-.018,y-.014],[x+.018,y-.014],[x+.018,y+.014],[x-.018,y+.014],[x-.018,y-.014]]]});return;}const feature=analysis.byId.get(selectedTractId)?.feature;fit(feature?.geometry||atlas.boundary?.geometry,!feature);},[focusToken]);
  const features=atlas.tracts?.features||[], stores=atlas.stores||[], selectedMetric=analysis.byId.get(selectedTractId);
  const selectedStoreRecord=stores.find(s=>s.id===selectedStoreId);
  const storeAccessUnknown=selectedStoreRecord&&/unresolved|unverified|invalid|missing/i.test(`${selectedStoreRecord.routingStatus||''} ${selectedStoreRecord.connectorStatus||''}`);
  const activeRoutes=useMemo(()=>selectRouteDetails(routeData?.routes,stores,selectedMetric?.rows||[],{group,selectedStoreId,selectedOriginId,excludedStoreId,threshold,waitSeconds}),[routeData,stores,selectedMetric,group,selectedStoreId,selectedOriginId,excludedStoreId,threshold,waitSeconds]);
  const connectors=activeRoutes.flatMap((route)=>['originConnector','storeConnector'].map(key=>({path:route[key],group:route.group||group})).filter(item=>item.path?.length>1));
  const origins=selectedMetric?.rows.map(row=>row.origin)||[];
  const footprints=routeData?.buildings||{type:'FeatureCollection',features:[]};
  const entrances=routeData?.entrances||{type:'FeatureCollection',features:[]};
  const deckLayers=useMemo(()=>[
    new GeoJsonLayer({id:'tract-travel-time',data:atlas.tracts,visible:layers.tracts,filled:true,stroked:true,getFillColor:f=>tractColor(analysis.byId.get(String(f.properties.id??f.properties.geoid??f.id)),group,mode,threshold),getLineColor:[255,255,245,140],getLineWidth:0.6,lineWidthUnits:'pixels',lineWidthMinPixels:0.35,pickable:true,onHover:info=>setHover(info.object?{...info,kind:'tract'}:null),onClick:({object})=>object&&onSelectTract(String(object.properties.id??object.properties.geoid??object.id)),updateTriggers:{getFillColor:[analysis,group,mode,threshold]}}),
    new GeoJsonLayer({id:'city-boundary',data:atlas.boundary,filled:false,getLineColor:[52,77,60,210],getLineWidth:1.4,lineWidthUnits:'pixels',pickable:false}),
    new GeoJsonLayer({id:'store-catchment',data:atlas.tracts,visible:layers.catchment&&Boolean(selectedStoreId),filled:true,getFillColor:f=>{const share=analysis.byId.get(String(f.properties.id??f.properties.geoid??f.id))?.catchmentShare||0;return [...GROUP_COLORS[stores.find(s=>s.id===selectedStoreId)?.group||group],Math.round(130*share)];},getLineColor:f=>(analysis.byId.get(String(f.properties.id??f.properties.geoid??f.id))?.catchmentShare||0)>0?[18,91,72,160]:[0,0,0,0],getLineWidth:0.5,lineWidthUnits:'pixels',updateTriggers:{getFillColor:[analysis,selectedStoreId,group]}}),
    new GeoJsonLayer({id:'selected-tract',data:selectedMetric?.feature||{type:'FeatureCollection',features:[]},filled:false,getLineColor:[31,58,42,255],getLineWidth:3,lineWidthUnits:'pixels',pickable:false}),
    new GeoJsonLayer({id:'building-footprints',data:footprints,visible:layers.buildings,filled:true,getFillColor:[112,105,93,145],getLineColor:[92,82,69,210],getLineWidth:0.7,lineWidthUnits:'pixels',pickable:false}),
    new PathLayer({id:'network-route-halo',data:activeRoutes,visible:layers.routes,getPath:r=>r.networkPath||r.coordinates||[],getColor:[255,255,245,245],getWidth:selectedStoreId?4:7,widthUnits:'pixels',capRounded:true,jointRounded:true}),
    new PathLayer({id:'network-routes',data:activeRoutes,visible:layers.routes,getPath:r=>r.networkPath||r.coordinates||[],getColor:r=>[...GROUP_COLORS[r.group||group],selectedStoreId?155:245],getWidth:selectedStoreId?1.8:3.5,widthUnits:'pixels',capRounded:true,jointRounded:true,pickable:true,onHover:info=>setHover(info.object?{...info,kind:'route'}:null)}),
    new PathLayer({id:'verified-access-connectors',data:connectors,visible:layers.routes,getPath:r=>r.path,getColor:[193,109,49,235],getWidth:2,widthUnits:'pixels',pickable:false}),
    new GeoJsonLayer({id:'mapped-entrances',data:entrances,visible:layers.buildings,pointRadiusUnits:'pixels',getPointRadius:5,getFillColor:[245,185,65,245],getLineColor:[103,72,22],lineWidthMinPixels:1,pickable:false}),
    new ScatterplotLayer({id:'origin-samples',data:origins,visible:layers.origins,getPosition:o=>o.coordinates,getRadius:o=>o.id===selectedOriginId?6:3.5,radiusUnits:'pixels',getFillColor:o=>o.id===selectedOriginId?[255,233,150,255]:[255,255,247,220],getLineColor:[40,72,53],stroked:true,lineWidthMinPixels:1.2,pickable:true,onClick:({object})=>object&&onSelectOrigin(object.id),updateTriggers:{getRadius:[selectedOriginId],getFillColor:[selectedOriginId]}}),
    new ScatterplotLayer({id:'retailers',data:stores,visible:layers.stores,getPosition:s=>s.coordinates,getRadius:s=>s.id===selectedStoreId?8:3.7,radiusUnits:'pixels',radiusMinPixels:2,getFillColor:s=>[...GROUP_COLORS[s.group],s.id===selectedStoreId?255:205],getLineColor:[255,255,249],stroked:true,lineWidthMinPixels:1,pickable:true,onHover:info=>setHover(info.object?{...info,kind:'store'}:null),onClick:({object})=>object&&onSelectStore(object.id),updateTriggers:{getRadius:[selectedStoreId],getFillColor:[selectedStoreId]}}),
  ],[atlas,analysis,group,mode,threshold,layers,selectedMetric,selectedStoreId,selectedOriginId,activeRoutes,connectors,footprints,entrances,origins,stores]);
  let tooltip=null;
  if(hover?.kind==='tract'){const m=analysis.byId.get(String(hover.object.properties.id??hover.object.properties.geoid??hover.object.id));tooltip=<><strong>{m?.name}</strong><span>{formatMinutes(m?.[group]?.minutes,m?.[group]?.status)}</span><small>{m?.originCount} weighted origin representatives</small></>;}
  if(hover?.kind==='store')tooltip=<><strong>{hover.object.name}</strong><span>{hover.object.group==='supermarket'?'Supermarket / large store':'Convenience store'}</span><small>Click to view modeled catchment</small></>;
  if(hover?.kind==='route')tooltip=<><strong>Mapped walking route</strong><span>{hover.object.minutes?.toFixed(1)} base minutes</span><small>{hover.object.signalCount||0} mapped traffic signals</small></>;
  return <div className="la-map-canvas" ref={ref}>
    {!renderError?<DeckGL viewState={view} onViewStateChange={({viewState})=>setView(viewState)} controller={{touchRotate:false}} layers={deckLayers} getCursor={({isDragging,isHovering})=>isDragging?'grabbing':isHovering?'pointer':'grab'} onError={()=>setRenderError(true)}><Map mapStyle={STYLE} reuseMaps onError={()=>setTileError(true)} attributionControl={{compact:true}}/></DeckGL>:<div className="la-map-fallback"><strong>Map rendering is unavailable.</strong><p>The tract list, access statistics and CSV export remain available. Try Chrome with WebGL enabled.</p></div>}
    <div className="la-map-top"><span>LOS ANGELES CITY</span><span>{features.length.toLocaleString()} census tracts</span></div>
    <div className="la-map-buttons"><button onClick={()=>fit(atlas.boundary.geometry||atlas.boundary,true)} title="Show the entire city" aria-label="Show the entire city">⌖</button><button onClick={()=>setView(v=>({...v,zoom:Math.min(19,v.zoom+1)}))} aria-label="Zoom in">+</button><button onClick={()=>setView(v=>({...v,zoom:Math.max(7,v.zoom-1)}))} aria-label="Zoom out">−</button></div>
    <div className="la-map-legend"><strong>{mode==='choices'?'Mean nearby choices':mode==='detour'?'Modeled / direct walking time':'Mean modeled walking time'}</strong><div className="la-map-swatches">{mapLegend(mode).map(({label,color,darkText})=><span key={label} style={{background:`rgb(${color.join(',')})`,color:darkText?'#3c4c36':'#fff',textShadow:darkText?'none':'0 1px 2px #0006'}}>{label}</span>)}</div><small>{mode==='detour'?'Same destination and baseline walking speed':mode==='choices'?`Stores within ${threshold} minutes`:'Minutes · population-weighted origin representatives'}</small><small className="la-missing-key"><i/> Mixed / no representative origins</small></div>
    {(routeLoading||routeError||selectedStoreId||selectedTractId)&&<div className="la-route-note">{routeLoading?'Loading local route and building details…':routeError?'Local detail could not be loaded. Tract results remain available.':selectedStoreId?storeAccessUnknown?'Destination access unresolved. Catchment has not been assessed.':excludedStoreId===selectedStoreId?'This destination is unavailable in the current scenario.':activeRoutes.length?`${activeRoutes.length} representative paths within budget · catchment uses all computed origin samples`:'No stored representative paths within this budget. Catchment still uses all computed origins.':selectedTractId?activeRoutes.length?`${activeRoutes.length} selected-sample paths · click a sample to inspect another`:'No stored path for this selection. Choose a remaining destination for representative routes.':null}</div>}
    {tileError&&<div className="la-tile-error">Basemap unavailable. Computed layers remain interactive.</div>}
    {tooltip&&<div className="la-map-tooltip" style={{left:Math.min((hover.x||0)+14,(ref.current?.clientWidth||800)-235),top:Math.max(50,(hover.y||0)-75)}}>{tooltip}</div>}
  </div>;
}
