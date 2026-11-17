import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowRight, Check, Footprints, Info, Layers3, Leaf, MapPin, RotateCcw, Search, ShoppingBasket, X } from 'lucide-react';
import TractMap from './components/TractMap';
import TractComparison from './components/TractComparison';
import BoroughComparison from './components/BoroughComparison';
import MethodologyDialog from './components/MethodologyDialog';
import MapConstruction from './components/MapConstruction';
import { assetUrl, buildWebAnalysis, decodeWebDetail, formatMinutes, getOriginAccess, isNumber, originWeight, routeMinutes, selectRouteDetails, summarizeAtlas, summarizeBoroughs } from './lib/cityAnalysis';
import { cityInfo, DEFAULT_CITY_NAME, initialSelection } from './lib/cityConfig';
import {useJSONResource} from './lib/useJSONResource';
import {reportPerformance} from './lib/performanceReport';
import './app.css';
const pct=value=>isNumber(value)?`${(100*value).toFixed(1)}%`:'—';
const number=value=>isNumber(value)?Math.round(value).toLocaleString():'—';
const accessLabel=status=>({'mapped-entrance':'Mapped entrance, not field verified','geometry-cleared-approach':'Building-clear approach; public entry unverified','inferred-building-edge':'Inferred building-edge access, not a verified door','relocated-network-proxy':'Relocated network proxy','unresolved-access':'Unresolved access','unverified-connector':'Unverified access connection','ok':'Mapped network access'}[status]||status?.replaceAll('-',' ')||'Access has not been field verified');
const labelGroup=group=>group==='supermarket'?'Supermarkets & large stores':'Convenience stores';
function MethodDialog({atlas,onClose}) {
  return <MethodologyDialog atlas={atlas} onClose={onClose}/>;
}
export default function App(){
  const overview=useJSONResource(assetUrl('atlas.json')),atlas=overview.data;
  const initialized=useRef(false),overviewMeasured=useRef(false),scenarioTiming=useRef(null);
  const [group,setGroup]=useState('supermarket'),[mode,setMode]=useState('time'),[threshold,setThreshold]=useState(15),[waitSeconds,setWaitSeconds]=useState(0);
  const [selectedTractId,setSelectedTractId]=useState(null),[selectedStoreId,setSelectedStoreId]=useState(null),[selectedOriginId,setSelectedOriginId]=useState(null),[excludedStoreId,setExcludedStoreId]=useState(null);
  const [focusToken,setFocusToken]=useState(0),[query,setQuery]=useState(''),[methodOpen,setMethodOpen]=useState(false);
  const [routeFocusToken,setRouteFocusToken]=useState(0);
  const [buildingMode,setBuildingMode]=useState(false);
  const [buildingPanel,setBuildingPanel]=useState(null);
  const [layers,setLayers]=useState({tracts:true,stores:true,routes:true,catchment:true,buildings:true,origins:true});
  useEffect(()=>{
    if(!atlas||initialized.current)return;
    initialized.current=true;
    const initial=initialSelection(atlas,window.location.search);
    setSelectedTractId(initial.tractId);setSelectedOriginId(initial.originId);setSelectedStoreId(initial.storeId);
    setGroup(initial.group);setMode(initial.mode);setWaitSeconds(initial.waitSeconds);setThreshold(initial.threshold);
    if(initial.focus)setFocusToken(v=>v+1);
  },[atlas]);
  useEffect(()=>{
    if(!atlas||window.location.hash!=='#comparison-title')return;
    const frame=requestAnimationFrame(()=>document.getElementById('comparison-title')?.scrollIntoView({block:'start',behavior:'instant'}));
    return()=>cancelAnimationFrame(frame);
  },[Boolean(atlas)]);
  const city=cityInfo(atlas);
  // Scenario summaries are independent of the much larger selected-place files.
  const scenario=useJSONResource(assetUrl(`scenarios/${threshold}-${waitSeconds}.json`,city.id));
  const tractResource=useJSONResource(atlas&&selectedTractId?assetUrl(`tracts/${selectedTractId}.json`,city.id):null);
  const selectedStore=atlas?.stores.find(s=>s.id===selectedStoreId);
  const storeResource=useJSONResource(selectedStore?assetUrl(selectedStore.routeUrl||`routes/${selectedStore.id}.json`,city.id):null);
  const closureResource=useJSONResource(atlas&&excludedStoreId?assetUrl(`routes/${excludedStoreId}.json`,city.id):null);
  const tractDetail=useMemo(()=>decodeWebDetail(tractResource.data),[tractResource.data]);
  const storeDetail=useMemo(()=>decodeWebDetail(storeResource.data),[storeResource.data]);
  const options=useMemo(()=>({threshold,waitSeconds,excludedStoreId,selectedStoreId,maxBudget:atlas?.meta?.maxBudgetMinutes||30}),[threshold,waitSeconds,excludedStoreId,selectedStoreId,atlas]);
  const analysis=useMemo(()=>buildWebAnalysis(atlas,scenario.data,{...options,selectedTractId,tractDetail,storeDetail,closureDetail:closureResource.data}),[atlas,scenario.data,options,selectedTractId,tractDetail,storeDetail,closureResource.data]);
  const summary=useMemo(()=>summarizeAtlas(analysis,group),[analysis,group]);
  const boroughs=useMemo(()=>summarizeBoroughs(analysis,atlas?.meta?.boroughs||[]),[analysis,atlas]);
  const baseSummary=excludedStoreId&&scenario.data?scenario.data.summary[group]:null;
  const scenarioError=scenario.error||(excludedStoreId&&closureResource.error);
  const scenarioPending=!analysis.ready;
  const retryScenario=()=>{if(scenario.error)scenario.retry();if(closureResource.error)closureResource.retry();};
  const selected=analysis.byId.get(String(selectedTractId));
  const storeAccessUnknown=selectedStore&&/unresolved|unverified|invalid|missing/i.test(`${selectedStore.routingStatus||''} ${selectedStore.connectorStatus||''}`);
  const selectedOrigin=tractDetail?.origins?.find(o=>o.id===selectedOriginId)||selected?.rows.find(row=>row[group].best)?.origin||selected?.rows[0]?.origin;
  const originMetric=selectedOrigin&&atlas?getOriginAccess(selectedOrigin,atlas.stores,group,options):null;
  const detail=selectedStore?{...storeResource,data:storeDetail}:{...tractResource,data:tractDetail};
  // Nearest-retailer fills use the selected tract's nearest paths. A fixed
  // destination's representative routes are shown only with its catchment.
  const mapDetail=selectedStore&&layers.catchment?detail:{...tractResource,data:tractDetail};
  const catchmentReady=analysis.ready&&Boolean(storeDetail);
  const inspectedRoute=selectRouteDetails(tractDetail?.routes,atlas?.stores||[],selected?.rows||[],{group,selectedOriginId:selectedOrigin?.id,excludedStoreId,threshold,waitSeconds})[0];
  useEffect(()=>{
    const key=`${threshold}-${waitSeconds}-${excludedStoreId||'base'}`;
    if(!scenarioTiming.current||scenarioTiming.current.key!==key)scenarioTiming.current={key,start:performance.now()};
    if(!atlas||!analysis.ready)return;
    const frame=requestAnimationFrame(()=>{
      if(!overviewMeasured.current){
        overviewMeasured.current=true;
        performance.mark('foodprint:overview-ready');
        reportPerformance('overview-ready',performance.measure('foodprint:overview',{start:0,end:'foodprint:overview-ready'}));
      }
      reportPerformance('scenario-ready',performance.measure('foodprint:scenario-interaction',{start:scenarioTiming.current.start,end:performance.now()}));
    });
    return()=>cancelAnimationFrame(frame);
  },[atlas,analysis.ready,threshold,waitSeconds,excludedStoreId]);
  const applyScenario=({threshold:nextThreshold=threshold,waitSeconds:nextWait=waitSeconds,excludedStoreId:nextExcluded=excludedStoreId})=>{
    scenarioTiming.current={key:`${nextThreshold}-${nextWait}-${nextExcluded||'base'}`,start:performance.now()};
    setThreshold(nextThreshold);setWaitSeconds(nextWait);setExcludedStoreId(nextExcluded);
  };
  const chooseTract=id=>{setBuildingMode(false);setSelectedTractId(String(id));setSelectedStoreId(null);setRouteFocusToken(0);const rows=analysis.byId.get(String(id))?.rows||[];setSelectedOriginId(rows.find(row=>row[group].best)?.origin.id||rows[0]?.origin.id||null);setFocusToken(v=>v+1);};
  const chooseStore=id=>{setBuildingMode(false);setSelectedStoreId(id);const store=atlas?.stores.find(s=>s.id===id);if(store)setGroup(store.group);setLayers(previous=>({...previous,catchment:true}));setFocusToken(v=>v+1);};
  const chooseOrigin=id=>{setBuildingMode(false);setSelectedOriginId(id);setSelectedStoreId(null);};
  const chooseComparisonTract=id=>{chooseTract(id);setMode('detour');};
  const inspectComparisonTract=id=>{
    setBuildingMode(false);
    if(String(id)!==selectedTractId)chooseComparisonTract(id);
    else{setSelectedStoreId(null);setMode('detour');setFocusToken(previous=>previous+1);}
    setRouteFocusToken(previous=>previous+1);
    setLayers(previous=>({...previous,tracts:true,routes:true,origins:true,buildings:true}));
    document.getElementById('explore')?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
  };
  const beginBuildingSelection=()=>{
    setSelectedStoreId(null);
    setRouteFocusToken(0);
    setBuildingMode(true);
  };
  const selectBuildingTract=useCallback(id=>{
    setSelectedTractId(id);
    setSelectedOriginId(null);
  },[]);
  const searchResults=useMemo(()=>{if(!atlas||query.trim().length<2)return[];const q=query.trim().toLowerCase();return [...analysis.metrics.filter(t=>`${t.id} ${t.name} ${t.feature.properties?.borough||''}`.toLowerCase().includes(q)).slice(0,5).map(t=>({kind:'tract',id:t.id,label:t.name,note:t.id})),...atlas.stores.filter(s=>`${s.name} ${s.address||''} ${s.borough||''}`.toLowerCase().includes(q)).slice(0,5).map(s=>({kind:'store',id:s.id,label:s.name,note:s.address||labelGroup(s.group)}))].slice(0,8);},[atlas,query,analysis]);
  function downloadCSV(){const head=['tract_geoid','tract_name','origin_representatives','represented_population_weight','supermarket_mean_minutes','supermarket_status','supermarket_access_share_lower_bound','supermarket_unknown_weight','convenience_mean_minutes','convenience_status','convenience_access_share_lower_bound','convenience_unknown_weight','threshold_minutes','wait_seconds_per_signal','excluded_store_id'];const rows=analysis.metrics.map(m=>[m.id,m.name,m.originCount,m.totalWeight,m.supermarket.minutes??'',m.supermarket.status,m.supermarket.coverage??'',m.supermarket.unknownWeight,m.convenience.minutes??'',m.convenience.status,m.convenience.coverage??'',m.convenience.unknownWeight,threshold,waitSeconds,excludedStoreId||'']);const quote=v=>`"${String(v).replaceAll('"','""')}"`;const blob=new Blob([[head,...rows].map(row=>row.map(quote).join(',')).join('\n')],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`foodprint-${city.id}-tracts.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  if(!atlas)return <div className="fp-loading"><Leaf size={36}/><h1>Foodprint</h1><p>{overview.error||`Loading the ${DEFAULT_CITY_NAME} tract atlas…`}</p>{overview.error?<button className="fp-primary-button" onClick={overview.retry}>Try again</button>:<div className="fp-loading-line"/>}<small>Citywide summaries load first. Local paths and building details load when selected.</small></div>;
  const current=selected?.[group],hasPopulation=atlas.meta?.weightBasis!=='equal-samples';
  const selectedOriginCount=tractDetail?.origins?.length??(analysis.ready?selected?.originCount:null);
  const selectedWeight=tractDetail?.origins?.reduce((sum,origin)=>sum+originWeight(origin),0)??(analysis.ready?selected?.totalWeight:null);
  const unknownShare=summary.totalWeight?summary.unknownWeight/summary.totalWeight:0;
  return <div className="fp-app">
    <header className="fp-header">
      <a className="fp-brand" href="#top"><span className="fp-brand-mark"><Leaf size={20}/></span><strong>Foodprint</strong><span className="fp-brand-city">{city.name}</span></a>
      <nav aria-label="Main navigation"><a href="#explore">C1 · Map</a><a href="#map-construction">Map method</a><a href="#comparison-title">C2 · Comparison</a><button onClick={()=>setMethodOpen(true)}>Method & sources <Info size={15}/></button></nav>
      <button className="fp-export" onClick={downloadCSV} disabled={scenarioPending} aria-label="Export tract data"><ArrowDownToLine size={16}/><span>Export tract data</span></button>
    </header>
    <main id="top">
      <section className="fp-intro">
        <div><h1>Walking access to food retailers</h1><p>Select a census tract or retailer to inspect modeled routes across {city.name}.</p></div>
        <div className="fp-intro-note"><span>{number(analysis.metrics.length)} tracts · {number(atlas.meta?.originCount??atlas.origins.length)} origin representatives</span><span>{atlas.meta?.generatedAt?`Data build ${new Date(atlas.meta.generatedAt).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})} (UTC)`:'Reproducible public data snapshots'}</span></div>
      </section>
      <section className="fp-stats" aria-label="Current model summary" aria-busy={scenarioPending}>
        <div className="fp-summary-context"><span>Current scenario</span><strong>{labelGroup(group)}</strong><small>{threshold}-minute budget · {waitSeconds}s per mapped signal</small></div>
        <article><div><span>Modeled {threshold}-minute access</span><strong>{unknownShare>0?'≥':''}{pct(summary.coverage)}</strong><small>{hasPopulation?'Represented population weight':'Origin samples'}{unknownShare>0?` · ${unknownShare<0.001?'<0.1%':pct(unknownShare)} unverified (${number(summary.unknownWeight)} weight)`:''}</small></div></article>
        <article><div><span>At least two nearby choices</span><strong>{unknownShare>0?'≥':''}{pct(summary.alternatives)}</strong><small>{labelGroup(group)}</small></div></article>
        <article><div><span>Retailer records</span><strong>{number(atlas.stores.filter(s=>s.group===group&&s.id!==excludedStoreId).length)}</strong><small>City + boundary buffer · unresolved access flagged</small></div></article>
      </section>
    <section className="fp-explorer" id="explore" aria-label="Interactive tract accessibility map">
      <aside className="fp-controls" aria-label="Map filters"><div className="fp-controls-heading"><h2>Map filters</h2><button className="fp-icon-button" aria-label="Reset map controls" title="Reset controls" onClick={()=>{setBuildingMode(false);setGroup('supermarket');setMode('time');applyScenario({threshold:15,waitSeconds:0,excludedStoreId:null});setSelectedStoreId(null);setLayers({tracts:true,stores:true,routes:true,catchment:true,buildings:true,origins:true});}}><RotateCcw size={16}/></button></div>
        <label className="fp-control-label" htmlFor="group">Destination group</label><select id="group" className="form-select form-select-sm" value={group} onChange={e=>{setGroup(e.target.value);setSelectedStoreId(null);}}><option value="supermarket">Supermarkets & large stores</option><option value="convenience">Convenience stores</option></select>
        <label className="fp-control-label fp-budget-label" htmlFor="walking-budget">Walking budget <strong>{threshold}<small>min</small></strong></label><input id="walking-budget" type="range" min="5" max="30" step="5" value={threshold} onChange={e=>applyScenario({threshold:+e.target.value})} aria-label="Walking budget in minutes"/><div className="fp-range-labels"><span>5 minutes</span><span>30 minutes</span></div>
        <label className="fp-control-label" htmlFor="signal-wait">Crossing-wait scenario</label><select id="signal-wait" className="form-select form-select-sm" value={waitSeconds} onChange={e=>applyScenario({waitSeconds:+e.target.value})}><option value="0">0 sec per mapped signal</option><option value="15">15 sec per mapped signal</option><option value="30">30 sec per mapped signal</option></select><p className="fp-control-hint">An explicit sensitivity assumption. Times follow the base shortest-distance route.</p>
        <span className="fp-control-label">Tract map</span><div className="fp-view-options">{[['time',Footprints,'Walking time'],['detour',Layers3,'Direct vs network'],['choices',ShoppingBasket,'Nearby choices']].map(([id,Icon,label])=><button key={id} className={mode===id?'active':''} onClick={()=>{setBuildingMode(false);setMode(id);}}><Icon size={16}/><span>{label}</span>{mode===id&&<Check size={15}/>}</button>)}</div>
        <div className="fp-layer-head"><span className="fp-control-label">Visible layers</span><Layers3 size={14}/></div>{[['tracts','Tract access'],['stores','Food destinations'],['routes','Walking paths'],['catchment','Destination catchment'],['buildings','Local buildings & access points'],['origins','Selected tract origins']].map(([key,label])=><label className="fp-layer-toggle" key={key}><input className="form-check-input" type="checkbox" checked={layers[key]} onChange={e=>setLayers({...layers,[key]:e.target.checked})}/>{label}</label>)}
        {excludedStoreId&&<div className="fp-scenario-note"><strong>One destination excluded</strong><span>{atlas.stores.find(s=>s.id===excludedStoreId)?.name}</span><button onClick={()=>applyScenario({excludedStoreId:null})}>Restore destination</button></div>}
        <div className="fp-scope-note"><MapPin size={16}/><p>{city.scope}.<br/>Local path and building details appear when you select a place.</p></div>
      </aside>
      <div className="fp-map-panel"><div className="fp-map-heading"><div><h2>{selectedStore&&layers.catchment?'Destination catchment':mode==='time'?'Walking time':mode==='detour'?'Network / direct time':'Nearby alternatives'}</h2><p>{selectedStore&&layers.catchment?selectedStore.name:labelGroup(group)} · {waitSeconds?`${waitSeconds}s signal scenario`:'Base walking scenario'}</p></div>{buildingMode?<button type="button" className="fp-clear-building" onClick={()=>setBuildingMode(false)}><X size={14} aria-hidden="true"/>Clear building</button>:<span className="fp-status-tag">{selectedStore&&layers.catchment?'Population share':'Tract choropleth'}</span>}</div>{scenarioPending&&<div className="fp-data-status" role="status">{scenarioError?<>The current scenario could not be loaded. <button onClick={retryScenario}>Try again</button></>:<>Loading {threshold}-minute estimates · {waitSeconds}s per mapped signal…</>}</div>}<TractMap atlas={atlas} analysis={analysis} group={group} mode={mode} threshold={threshold} waitSeconds={waitSeconds} selectedTractId={selectedTractId} selectedStoreId={selectedStoreId} selectedOriginId={selectedOrigin?.id} onSelectTract={chooseTract} onSelectStore={chooseStore} onSelectOrigin={chooseOrigin} layers={layers} routeData={mapDetail.data} routeLoading={mapDetail.loading} routeError={mapDetail.error} scenarioLoading={scenarioPending} scenarioError={scenarioError} catchmentLoading={selectedStore&&!catchmentReady&&!storeResource.error} catchmentError={storeResource.error} focusToken={focusToken} routeFocusToken={routeFocusToken} excludedStoreId={excludedStoreId} buildingMode={buildingMode} buildingPanel={buildingPanel} onBeginBuildingSelection={beginBuildingSelection} onBuildingTract={selectBuildingTract}/><div className="fp-map-footer"><span><i className="fp-key-super"/> Supermarket / large store</span><span><i className="fp-key-convenience"/> Convenience store</span>{!buildingMode&&<span><i className="fp-key-access"/> Access connection</span>}</div></div>
      <aside className="fp-detail"><div className="fp-search"><Search size={16}/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a tract or retailer…" aria-label="Search tracts and food retailers"/></div>{query.length>=2&&<div className="fp-search-results">{searchResults.length?searchResults.map(r=><button key={`${r.kind}-${r.id}`} onClick={()=>{r.kind==='tract'?chooseTract(r.id):chooseStore(r.id);setQuery('');}}><strong>{r.label}</strong><small>{r.kind==='tract'?'Census tract':r.note}</small></button>):<p>No matching tract or retailer.</p>}</div>}
        <div ref={setBuildingPanel}/>
        <span className="fp-eyebrow">{selectedStore?'Selected destination':'Selected census tract'}</span><h2>{selectedStore?selectedStore.name:selected?.name||'Choose a tract'}</h2><p className="fp-detail-sub">{selectedStore?selectedStore.address||labelGroup(selectedStore.group):selected?`${selected.id}${selected.feature.properties?.borough?` · ${selected.feature.properties.borough}`:''}`:'Click the map or comparison plot'}</p>
        {detail.error&&<p className="fp-detail-status" role="status">Local routes and access details could not be loaded. <button onClick={detail.retry}>Try again</button></p>}{selectedStore?<><div className="fp-detail-primary"><span>{threshold}-minute catchment</span><strong>{storeAccessUnknown?'Not assessed':excludedStoreId===selectedStore.id?'Unavailable':!catchmentReady?(scenarioError||storeResource.error?'Not loaded':'Loading…'):analysis.metrics.filter(m=>m.catchmentShare>0).length}{!storeAccessUnknown&&excludedStoreId!==selectedStore.id&&catchmentReady&&<small> tracts with at least one reached representative</small>}</strong><p>{storeAccessUnknown?'This destination has unresolved network access. An empty route record does not establish a zero catchment.':excludedStoreId===selectedStore.id?'This destination is excluded in the current scenario.':layers.catchment?'A tract can be partly reached. Catchment shading shows its reached population-weight share.':'Catchment is hidden. Map fills and paths show access to each origin’s nearest retailer in the selected group.'}</p></div><p className="fp-small">{selectedStore.insideCity?'Inside the city boundary':'Outside-city destination included to reduce edge effects'}</p><p className="fp-small">Access status: {accessLabel(selectedStore.connectorStatus||selectedStore.entranceStatus)}</p>{selectedStore.group==='supermarket'&&<button className="fp-outline-button" onClick={()=>applyScenario({excludedStoreId:excludedStoreId===selectedStore.id?null:selectedStore.id})}>{excludedStoreId===selectedStore.id?'Restore this store':'Model this store as unavailable'} <ArrowRight size={15}/></button>}<button className="fp-text-button" onClick={()=>setSelectedStoreId(null)}>Back to tract details</button></>:selected?<>
          <div className="fp-detail-primary"><span>Mean modeled walk</span><strong>{scenarioPending?(scenarioError?'Not loaded':'Loading…'):formatMinutes(current?.minutes,current?.status)}</strong><p>{number(selectedOriginCount)} origin representatives · {number(selectedWeight)} represented population weight</p>{current?.disconnectedWeight>0&&<p>{number(current.disconnectedWeight)} weight has no mapped connected route to this group.</p>}{current?.censoredWeight>0&&<p>{number(current.censoredWeight)} weight is beyond the current exact scenario budget.</p>}</div>
          <div className="fp-detail-pair"><div><span>Direct baseline</span><strong>{isNumber(current?.directMinutes)?`${current.directMinutes.toFixed(1)} min`:'—'}</strong></div><div><span>Nearby choices</span><strong>{isNumber(current?.choices)?current.choices.toFixed(1):'—'}</strong></div></div>
          <div className="fp-coverage"><div><span>Modeled access within {threshold} min</span><strong>{current?.unknownWeight>0?'≥':''}{pct(current?.coverage)}</strong></div><div className="fp-coverage-track"><i style={{width:`${100*(current?.coverage||0)}%`}}/></div>{current?.unknownWeight>0&&<small>{number(current.unknownWeight)} population weight has unverified access; it remains in the denominator.</small>}</div>
          {buildingMode?<p className="fp-small">These values summarize the tract. The route list shows walking times from the selected building.</p>:<>
          <label className="fp-control-label" htmlFor="origin-select">Inspect an origin representative</label><select className="form-select form-select-sm" id="origin-select" disabled={!selected.rows.length} value={selectedOrigin?.id||''} onChange={e=>chooseOrigin(e.target.value)}>{!selected.rows.length&&<option value="">{tractResource.error?'Origin details not loaded':tractResource.loading?'Loading origin representatives…':'No representative origins'}</option>}{selected.rows.map(({origin},i)=><option key={origin.id} value={origin.id}>Representative {i+1} · weight {number(originWeight(origin))}</option>)}</select>
          {originMetric&&<div className="fp-origin-detail"><div><span>Selected-origin walk</span><strong>{formatMinutes(originMetric.minutes,originMetric.status)}</strong></div>{originMetric.best&&<><button className="fp-destination-link" onClick={()=>chooseStore(originMetric.best.store.id)}>{originMetric.best.store.name}<ArrowRight size={14}/></button><span>{(originMetric.best.distanceM/1000).toFixed(2)} km modeled route · {originMetric.best.signalCount} mapped signals</span><span>{originMetric.count} destinations within budget</span></>}<small>Access: {accessLabel(selectedOrigin?.connectorStatus||selectedOrigin?.status)}{selectedOrigin?.proxyShiftM>0?` · ${selectedOrigin.proxyShiftM.toFixed(1)} m from the census representative`:''}</small>{selectedOrigin?.naiveConnectorConflict&&<small className="fp-access-caution">The original nearest-node connector intersects available obstacle geometry. {selectedOrigin.proxyShiftM>0?'This origin uses a disclosed access proxy.':'Routing uses a geometry-checked approach.'}{selectedOrigin.naiveConnectorPath?.length>1&&<> The red line shows the rejected access shortcut, which routing does not use.</>}</small>}</div>}
          {!inspectedRoute&&!detail.loading&&!detail.error&&originMetric?.best&&<p className="fp-small">A matching path is not stored for this origin and scenario. Select its destination to inspect representative routes.</p>}{inspectedRoute&&<div className="fp-route-evidence"><span className="fp-eyebrow">Route details</span><strong>{formatMinutes(routeMinutes(inspectedRoute,waitSeconds))}</strong><p>{(inspectedRoute.distanceM/1000).toFixed(2)} km along the modeled route{inspectedRoute.directDistanceM>0?` · ${(inspectedRoute.distanceM/inspectedRoute.directDistanceM).toFixed(2)}× the direct distance`:''}</p><small>Destination access: {accessLabel(inspectedRoute.storeAccessStatus)}</small><small>Buildings shown are available local footprints. Orange segments are modeled endpoint connections; access points are not all verified doors.</small></div>}</>}
        </>:<p>Select a tract to inspect its access estimates.</p>}
        {excludedStoreId&&baseSummary&&<p className="fp-scenario-change">Modeled citywide access: {pct(baseSummary.coverage)} baseline → {pct(summary.coverage)} with one store unavailable.</p>}
      </aside>
    </section>
    <MapConstruction atlas={atlas} analysis={analysis} group={group} selectedTractId={selectedTractId} selectedOriginId={selectedOrigin?.id} threshold={threshold} waitSeconds={waitSeconds} scenarioPending={scenarioPending} scenarioError={scenarioError} tractLoading={tractResource.loading} tractError={tractResource.error} onSelectOrigin={chooseOrigin} onOpenMethod={()=>setMethodOpen(true)}/>
    <section className="fp-analysis-row fp-paired-analysis">
      <TractComparison loading={scenarioPending} loadError={scenarioError} metrics={analysis.metrics} group={group} selectedId={selectedTractId} selectionToken={focusToken} scenarioLabel={`${threshold}-minute access budget · ${waitSeconds}s per mapped signal${excludedStoreId?' · one destination unavailable':''}`} onSelect={chooseComparisonTract} onInspect={inspectComparisonTract} onGroupChange={next=>{setGroup(next);setSelectedStoreId(null);}}/>
      <aside className="fp-paired-evidence" aria-labelledby="paired-evidence-title">
        <span className="fp-eyebrow">Linked evidence</span><h2 id="paired-evidence-title">From a tract to a route</h2>
        <p>Select a comparison row, then inspect one of its population-cluster origins. The map and both detail panels follow the same selection.</p>
        {scenarioPending?<p role="status">{scenarioError?'Current estimates could not be loaded.':'Updating the current scenario…'}</p>:selected?<>
          <div className="fp-paired-evidence-tract"><strong>{selected.name}</strong><span>{selected.feature.properties?.borough} · {labelGroup(group)}</span>
            <div className="fp-paired-evidence-pair"><div><span>Direct baseline</span><strong>{isNumber(current?.directMinutes)?`${current.directMinutes.toFixed(1)} min`:'—'}</strong></div><ArrowRight size={18}/><div><span>Network walk</span><strong>{formatMinutes(current?.minutes,current?.status)}</strong></div></div>
            <small>Tract-level population-weighted means. The route below represents one origin, rather than this average.</small>
          </div>
          {selectedStore?<p>A destination is currently selected on the map. Select this tract again to inspect its nearest-destination routes.</p>:<>
            <label htmlFor="comparison-origin">Inspect an origin representative</label><select id="comparison-origin" disabled={!selected.rows.length} value={selectedOrigin?.id||''} onChange={event=>chooseOrigin(event.target.value)}>
              {!selected.rows.length&&<option value="">{tractResource.error?'Origin details not loaded':tractResource.loading?'Loading origin representatives…':'No representative origins'}</option>}
              {selected.rows.map(({origin},index)=><option key={origin.id} value={origin.id}>Representative {index+1} · weight {number(originWeight(origin))}</option>)}
            </select>
            {tractResource.loading?<p role="status">Loading the selected tract’s routes and building details…</p>:tractResource.error?<p role="status">Local route details could not be loaded. <button className="fp-text-button" onClick={tractResource.retry}>Try again</button></p>:originMetric&&<div className="fp-route-evidence">
              <span className="fp-eyebrow">Selected origin · {formatMinutes(originMetric.minutes,originMetric.status)}</span>
              {originMetric.best?<><strong>{originMetric.best.store.name}</strong><p>{(originMetric.best.distanceM/1000).toFixed(2)} km modeled route{isNumber(originMetric.directMinutes)?` · ${originMetric.directMinutes.toFixed(1)} min direct baseline`:''}</p></>:<p>No assessed nearest route for this origin in the current scenario.</p>}
              <small>Origin access: {accessLabel(selectedOrigin?.connectorStatus||selectedOrigin?.status)}</small>
              {originMetric.best&&!inspectedRoute&&<small>A matching path is not stored for this origin and scenario. The estimated time is not a substitute for route geometry.</small>}
              {selectedOrigin?.naiveConnectorConflict&&<small>A nearest-node access shortcut was rejected because it intersects available obstacle geometry.</small>}
            </div>}
          </>}
          <button className="fp-paired-inspect" onClick={()=>inspectComparisonTract(selected.id)}>Inspect tract & route on map <ArrowRight size={15}/></button>
        </>:<p>Select any ranked tract to see its paired estimates and local evidence here.</p>}
        <p className="fp-paired-caution">The time gap alone does not identify its cause. Inspect the available route, buildings and access connections; these are modeled estimates, not observed trips.</p>
      </aside>
    </section>
    <BoroughComparison boroughs={boroughs} threshold={threshold} waitSeconds={waitSeconds} hasClosure={Boolean(excludedStoreId)}/>
    <section className="fp-reading-note"><Info size={19}/><p><strong>Read this as a geographic model.</strong> Population weights describe represented census locations, not individually observed walks. SNAP retailers are a subset of food shops. A short walk does not establish affordability, nutrition, available stock or step-free access.</p><button onClick={()=>setMethodOpen(true)}>Read the method <ArrowRight size={15}/></button></section>
    </main><footer className="fp-footer"><a className="fp-brand" href="#top"><span className="fp-brand-mark"><Leaf size={20}/></span><strong>Foodprint</strong></a><span>{city.name} · Computed walking access</span><a href="https://github.com/DSCI-554/project-20263-team-17" target="_blank" rel="noreferrer">Project repository ↗</a></footer>{methodOpen&&<MethodDialog atlas={atlas} onClose={()=>setMethodOpen(false)}/>}
  </div>;
}
