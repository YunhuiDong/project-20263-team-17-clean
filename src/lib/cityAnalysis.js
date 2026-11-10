/** Shared, explicit treatment of sparse citywide OD data and population-weighted tract aggregation. */
import { DEFAULT_CITY_ID } from './cityConfig.js';
export const GROUPS = ['supermarket', 'convenience'];
export const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
export function haversine(a, b) {
  if (!a || !b) return null;
  const rad = Math.PI / 180;
  const dlat = (b[1] - a[1]) * rad, dlon = (b[0] - a[0]) * rad;
  const z = Math.sin(dlat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dlon / 2) ** 2;
  return 6371008.8 * 2 * Math.asin(Math.min(1, Math.sqrt(z)));
}
export function originWeight(origin) {
  return isNumber(origin.weight) && origin.weight >= 0 ? origin.weight : 1;
}
export function tripFromRaw(raw, stores, origin) {
  if (!raw) return null;
  const index = Array.isArray(raw) ? raw[0] : (raw.storeIndex ?? raw.index);
  const store = stores[index];
  const minutes = Array.isArray(raw) ? raw[1] : (raw.minutes ?? raw.timeMinutes ?? raw.time);
  if (!store || !isNumber(minutes) || minutes < 0) return null;
  const distanceM = Array.isArray(raw) ? raw[2] : (raw.distanceM ?? raw.networkDistanceM);
  const signalCount = Array.isArray(raw) ? raw[3] : raw.signalCount;
  return {
    ...(Array.isArray(raw) ? {} : raw), storeIndex: index, store,
    minutes, baseMinutes: minutes, distanceM: isNumber(distanceM) ? distanceM : minutes * 80,
    signalCount: isNumber(signalCount) ? signalCount : 0,
    directDistanceM: Array.isArray(raw) && isNumber(raw[4]) ? raw[4] : !Array.isArray(raw) && isNumber(raw.directDistanceM)
      ? raw.directDistanceM : haversine(origin.coordinates, store.coordinates),
  };
}
export function getOriginAccess(origin, stores, group, options = {}) {
  const { threshold = 15, excludedStoreId = null, waitSeconds = 0, maxBudget = 30 } = options;
  const candidates = new Map();
  const add = (raw) => {
    const trip = tripFromRaw(raw, stores, origin);
    if (trip && trip.store.group === group && trip.store.id !== excludedStoreId) {
      trip.minutes = trip.baseMinutes + trip.signalCount * waitSeconds / 60;
      const previous = candidates.get(trip.storeIndex);
      if (!previous || previous.minutes > trip.minutes || (!Array.isArray(raw) && previous.minutes === trip.minutes)) candidates.set(trip.storeIndex, trip);
    }
  };
  (origin.times || []).forEach(add);
  const precomputed = origin.nearest?.[group];
  if (precomputed) add(precomputed);
  const ordered = [...candidates.values()].sort((a, b) => a.minutes - b.minutes || a.storeIndex - b.storeIndex);
  const best = ordered[0] || null;
  const count = ordered.filter(t => t.minutes <= threshold).length;
  let status = best ? 'ok' : (precomputed?.status || origin.status || 'over-budget');
  const connectorState = [origin.status, origin.routingStatus, origin.connectorStatus, precomputed?.status].filter(value => typeof value === 'string').join(' ');
  if ((!best && !precomputed && !origin.routingStatus && !origin.status) || /unverified|unresolved|invalid|missing/i.test(connectorState)) return { status: 'unverified-connector', minutes: null, count: 0, best: null, reaches: false, unknown: true };
  // Sparse candidates are complete only to maxBudget. With waits or a removed nearest store,
  // a larger value is a lower-bound classification, not an exact new nearest time.
  const changed = waitSeconds > 0 || (precomputed && stores[precomputed.storeIndex]?.id === excludedStoreId);
  if (best && changed && best.minutes > maxBudget) status = 'over-budget';
  if (!best && !/disconnect|unreach|no.route/i.test(status)) status = 'over-budget';
  return {
    status, minutes: status === 'over-budget' ? null : best?.minutes ?? null,
    count, best, reaches: count > 0, unknown: false,
    directMinutes: best && isNumber(best.directDistanceM) ? best.directDistanceM / 80 : null,
    detourRatio: best && best.directDistanceM > 1 ? best.distanceM / best.directDistanceM : null,
  };
}
function weightedMean(rows, getValue) {
  let sum = 0, weight = 0, missingWeight = 0;
  for (const row of rows) {
    const w = originWeight(row.origin), value = getValue(row);
    if (isNumber(value)) { sum += value * w; weight += w; } else missingWeight += w;
  }
  return { value: missingWeight === 0 && weight > 0 ? sum / weight : null, knownValue: weight > 0 ? sum / weight : null, weight, missingWeight };
}
export function buildTractMetrics(atlas, options = {}) {
  const stores = atlas.stores || [], origins = atlas.origins || [];
  const rowsByTract = new Map();
  const allRows = origins.map(origin => {
    const row = { origin, supermarket: getOriginAccess(origin, stores, 'supermarket', options), convenience: getOriginAccess(origin, stores, 'convenience', options) };
    const id = String(origin.tractId);
    if (!rowsByTract.has(id)) rowsByTract.set(id, []);
    rowsByTract.get(id).push(row);
    return row;
  });
  const features = atlas.tracts?.features || atlas.tracts || [];
  const metrics = features.map(feature => {
    const props = feature.properties || feature, id = String(props.id ?? props.geoid ?? feature.id);
    const rows = rowsByTract.get(id) || [];
    const totalWeight = rows.reduce((sum, row) => sum + originWeight(row.origin), 0);
    const result = { id, name: props.name || `Tract ${id.slice(-6)}`, population: props.population2020, feature, rows, originCount: rows.length, totalWeight };
    for (const group of GROUPS) {
      const mean = weightedMean(rows, row => row[group].minutes);
      const direct = weightedMean(rows, row => row[group].directMinutes);
      const reachableWeight = rows.reduce((sum, row) => sum + (row[group].reaches ? originWeight(row.origin) : 0), 0);
      const choices = weightedMean(rows, row => row[group].unknown ? null : row[group].count);
      const allOver = rows.length > 0 && rows.every(row => row[group].status === 'over-budget');
      result[group] = {
        minutes: mean.value, directMinutes: direct.value, knownMinutes: mean.knownValue,
        status: !rows.length ? 'no-origins' : allOver ? 'over-budget' : mean.missingWeight ? 'partial' : 'ok',
        coverage: totalWeight > 0 ? reachableWeight / totalWeight : null,
        reachableWeight, unknownWeight: rows.reduce((sum, row) => sum + (row[group].unknown ? originWeight(row.origin) : 0), 0), disconnectedWeight: rows.reduce((sum, row) => sum + (/disconnect|unreach|no.route/i.test(row[group].status) ? originWeight(row.origin) : 0), 0), censoredWeight: rows.reduce((sum, row) => sum + (row[group].status === 'over-budget' ? originWeight(row.origin) : 0), 0), choices: choices.value,
        detourRatio: mean.value !== null && direct.value > 0 ? mean.value / direct.value : null,
      };
    }
    if (options.selectedStoreId) {
      const index = stores.findIndex(store => store.id === options.selectedStoreId);
      result.catchmentShare = totalWeight && options.selectedStoreId !== options.excludedStoreId ? rows.reduce((sum, row) => {
        const raw = (row.origin.times || []).find(raw => (Array.isArray(raw) ? raw[0] : raw.storeIndex) === index);
        const trip = tripFromRaw(raw, stores, row.origin);
        return sum + (trip && trip.minutes + trip.signalCount * (options.waitSeconds || 0) / 60 <= (options.threshold || 15) ? originWeight(row.origin) : 0);
      }, 0) / totalWeight : 0;
    }
    return result;
  });
  return { metrics, byId: new Map(metrics.map(m => [m.id, m])), allRows };
}
export function summarizeAtlas(analysis, group = 'supermarket') {
  if (analysis.summary) return analysis.summary[group];
  const rows = analysis.allRows;
  const totalWeight = rows.reduce((sum, row) => sum + originWeight(row.origin), 0);
  const accessible = rows.reduce((sum, row) => sum + (row[group].reaches ? originWeight(row.origin) : 0), 0);
  const alternatives = rows.reduce((sum, row) => sum + (row[group].count >= 2 ? originWeight(row.origin) : 0), 0);
  const unknownWeight = rows.reduce((sum, row) => sum + (row[group].unknown ? originWeight(row.origin) : 0), 0);
  return { totalWeight, unknownWeight, assessedWeight: totalWeight - unknownWeight, coverage: totalWeight ? accessible / totalWeight : null, alternatives: totalWeight ? alternatives / totalWeight : null };
}
/** Paired category comparisons use each borough's full represented-population denominator. */
export function summarizeBoroughs(analysis, boroughOrder = []) {
  if (analysis.boroughs) return analysis.boroughs;
  const byBorough = new Map();
  for (const metric of analysis.metrics) {
    const borough = metric.feature.properties?.borough;
    if (!borough) continue;
    if (!byBorough.has(borough)) byBorough.set(borough, {borough, allRows: [], tractCount: 0});
    const item = byBorough.get(borough);item.allRows.push(...metric.rows);item.tractCount++;
  }
  return [...byBorough.values()].map(item => ({borough:item.borough, tractCount:item.tractCount,
    originCount:item.allRows.length,totalWeight:item.allRows.reduce((sum,row)=>sum+originWeight(row.origin),0),
    supermarket:summarizeAtlas(item,'supermarket'),convenience:summarizeAtlas(item,'convenience')}))
    .sort((a,b)=>{
      const left=boroughOrder.indexOf(a.borough),right=boroughOrder.indexOf(b.borough);
      return (left<0?Infinity:left)-(right<0?Infinity:right)||a.borough.localeCompare(b.borough);
    });
}
export function formatMinutes(value, status = 'ok') {
  if (isNumber(value)) return `${value.toFixed(1)} min`;
  if (status === 'over-budget') return '>30 min';
  if (status === 'no-origins') return 'No residential sample';
  if (status === 'partial') return 'Mixed / incomplete routes';
  if (/disconnect|unreach|no.route/i.test(status)) return 'No connected route';
  return 'Incomplete access data';
}
export function assetUrl(path, cityId = DEFAULT_CITY_ID, baseUrl = import.meta.env?.BASE_URL || '/') {
  if (!path) return null;
  if (/^https?:/.test(path)) return path;
  const basePath = baseUrl.replace(/^\/+|\/+$/g, '');
  const base = basePath ? `/${basePath}/` : '/';
  let clean = path.replace(/^\/+/, '');
  const basePrefix = base.replace(/^\//, '');
  if (basePrefix && clean.startsWith(basePrefix)) clean = clean.slice(basePrefix.length);
  return `${base}${clean.startsWith('data/') ? clean : `data/${cityId}/${clean}`}`;
}
export function routeMinutes(route, waitSeconds = 0) {
  const base = route?.minutes ?? route?.timeMinutes;
  return isNumber(base) ? base + (route.signalCount || 0) * waitSeconds / 60 : null;
}
/** Keep nearest-store geometry and a selected destination's catchment as distinct views. */
export function routeLayerSelection({mode = 'time', selectedStoreId = null, selectedOriginId = null, catchmentEnabled = false} = {}) {
  const destination = catchmentEnabled ? selectedStoreId : null;
  return {selectedStoreId: destination, selectedOriginId: !destination && mode === 'detour' ? selectedOriginId : null};
}
/** Only draw nearest geometry when both its destination and time match the current model. */
export function selectRouteDetails(routes, stores, rows, { group, selectedStoreId = null, selectedOriginId = null, excludedStoreId = null, threshold = 30, waitSeconds = 0 } = {}) {
  const selected = (routes || []).filter(route => {
    const indexed = route.storeIndex == null ? null : stores[route.storeIndex];
    if (indexed && route.storeId != null && indexed.id !== route.storeId) return false;
    const store = indexed || stores.find(s => s.id === route.storeId);
    if (!store || store.id === excludedStoreId) return false;
    if (selectedStoreId) {
      const minutes = routeMinutes(route, waitSeconds);
      return store.id === selectedStoreId && isNumber(minutes) && minutes <= threshold;
    }
    const routeGroup = route.group || store.group;
    if (routeGroup !== group || (selectedOriginId && route.originId !== selectedOriginId)) return false;
    const access = rows.find(row => row.origin.id === route.originId)?.[routeGroup];
    const best = access?.best;
    const minutes = routeMinutes(route, waitSeconds);
    const matchesStore = best?.store?.id != null ? store.id === best.store.id
      : best?.storeIndex != null && stores[best.storeIndex]?.id === store.id;
    return best && isNumber(access.minutes) && isNumber(minutes)
      && matchesStore
      && Math.abs(minutes - access.minutes) <= .0011;
  });
  // One retained route per represented origin: duplicate cache entries must not
  // crowd another contributing origin out of the five-origin tract display.
  const seen = new Set();
  return selected.filter(route => {
    if (seen.has(route.originId)) return false;
    seen.add(route.originId); return true;
  }).slice(0, selectedStoreId ? 20 : 5);
}


/** Columnar runtime summaries. Arrays avoid repeating 11 property names 83,772 times. */
export const GROUP_METRIC_FIELDS = ['minutes','directMinutes','knownMinutes','status','coverage','reachableWeight','unknownWeight','disconnectedWeight','censoredWeight','choices','detourRatio'];
export const NEAREST_PATCH_FIELDS = ['minutes','directMinutes','knownMinutes','status','unknownWeight','disconnectedWeight','censoredWeight','detourRatio'];
export const WEB_THRESHOLDS = [5,10,15,20,25,30];
export const WEB_WAITS = [0,15,30];

/** Rehydrate only the current scenario and selected tract, never the citywide OD table. */
export function buildWebAnalysis(atlas, scenario, options = {}) {
  const { threshold=15, waitSeconds=0, selectedTractId=null, selectedStoreId=null, excludedStoreId=null, tractDetail=null, storeDetail=null, closureDetail=null } = options;
  const features=atlas?.tracts?.features||[], stores=atlas?.stores||[];
  const origins=tractDetail?.origins||[];
  const selectedRows=origins.map(origin=>({origin,supermarket:getOriginAccess(origin,stores,'supermarket',options),convenience:getOriginAccess(origin,stores,'convenience',options)}));
  const ready=Boolean(scenario&&(!excludedStoreId||closureDetail));
  const empty=()=>({minutes:null,directMinutes:null,knownMinutes:null,status:'loading',coverage:null,reachableWeight:0,unknownWeight:0,disconnectedWeight:0,censoredWeight:0,choices:null,detourRatio:null});
  const metrics=features.map((feature,index)=>{
    const p=feature.properties||{},id=String(p.id??p.geoid??feature.id),raw=ready?scenario.rows[index]:null;
    return {id,name:p.name||`Tract ${id.slice(-6)}`,population:p.population2020,feature,
      rows:id===String(selectedTractId)?selectedRows:[],originCount:raw?.[0]??0,totalWeight:raw?.[1]??0,
      ...Object.fromEntries(GROUPS.map((group,g)=>[group,raw?Object.fromEntries(GROUP_METRIC_FIELDS.map((key,i)=>[key,raw[g+2][i]])):empty()])),
      ...(selectedStoreId?{catchmentShare:null}:{})};
  });
  const summary=ready?structuredClone(scenario.summary):Object.fromEntries(GROUPS.map(group=>[group,{totalWeight:atlas?.meta?.representedPopulation2020||0,unknownWeight:0,assessedWeight:0,coverage:null,alternatives:null}]));
  const boroughs=ready?structuredClone(scenario.boroughs):[];
  if(ready&&excludedStoreId&&closureDetail){
    const store=stores.find(s=>s.id===excludedStoreId),group=store?.group;
    if(group){
      for(const patch of closureDetail.nearestPatches?.[String(waitSeconds)]||[]){
        const metric=metrics[patch[0]];if(metric)NEAREST_PATCH_FIELDS.forEach((key,i)=>{metric[group][key]=patch[i+1];});
      }
      const bit=1<<(WEB_WAITS.indexOf(waitSeconds)*WEB_THRESHOLDS.length+WEB_THRESHOLDS.indexOf(threshold));
      const lostChoices=new Map(),lostCoverage=new Map(),lostAlternatives=new Map();
      for(const row of closureDetail.contributions||[]){
        const [index,weight,minutes,signals,coverageMask=0,alternativeMask=0,choiceMask=0]=row;
        if(choiceMask&bit)lostChoices.set(index,(lostChoices.get(index)||0)+weight);
        if(coverageMask&bit)lostCoverage.set(index,(lostCoverage.get(index)||0)+weight);
        if(alternativeMask&bit)lostAlternatives.set(index,(lostAlternatives.get(index)||0)+weight);
      }
      let coverageLoss=0,alternativesLoss=0;
      const boroughLoss=new Map();
      for(let i=0;i<metrics.length;i++){
        const m=metrics[i],cover=lostCoverage.get(i)||0,alternatives=lostAlternatives.get(i)||0,choices=lostChoices.get(i)||0;
        m[group].reachableWeight-=cover;m[group].coverage=m.totalWeight?m[group].reachableWeight/m.totalWeight:null;
        if(isNumber(m[group].choices)&&m.totalWeight)m[group].choices-=choices/m.totalWeight;
        coverageLoss+=cover;alternativesLoss+=alternatives;
        const borough=m.feature.properties?.borough;
        const loss=boroughLoss.get(borough)||[0,0];loss[0]+=cover;loss[1]+=alternatives;boroughLoss.set(borough,loss);
      }
      const all=summary[group];all.coverage=all.totalWeight?(all.coverage*all.totalWeight-coverageLoss)/all.totalWeight:null;
      all.alternatives=all.totalWeight?(all.alternatives*all.totalWeight-alternativesLoss)/all.totalWeight:null;
      for(const borough of boroughs){const loss=boroughLoss.get(borough.borough)||[0,0],b=borough[group];
        b.coverage=b.totalWeight?(b.coverage*b.totalWeight-loss[0])/b.totalWeight:null;
        b.alternatives=b.totalWeight?(b.alternatives*b.totalWeight-loss[1])/b.totalWeight:null;
      }
    }
  }
  if(selectedStoreId&&ready&&storeDetail){
    const reached=new Map();
    if(selectedStoreId!==excludedStoreId)for(const [index,weight,minutes,signals]of storeDetail.contributions||[]){
      if(minutes+signals*waitSeconds/60<=threshold)reached.set(index,(reached.get(index)||0)+weight);
    }
    metrics.forEach((m,i)=>{m.catchmentShare=m.totalWeight?(reached.get(i)||0)/m.totalWeight:0;});
  }
  return {ready,metrics,byId:new Map(metrics.map(m=>[m.id,m])),allRows:selectedRows,summary,boroughs};
}

/** Signed delta-varint display coordinates, rounded to one microdegree (~0.11 m). */
export function decodeDisplayLine(encoded) {
  if(Array.isArray(encoded))return encoded;
  if(typeof encoded!=='string'||!encoded.startsWith('~6'))return [];
  const points=[];let cursor=2,x=0,y=0;
  const value=()=>{let n=0,shift=0,byte;do{if(cursor>=encoded.length)throw new Error('Truncated display geometry');byte=encoded.charCodeAt(cursor++)-63;n|=(byte&31)<<shift;shift+=5;}while(byte>=32);return(n&1)?~(n>>>1):(n>>>1);};
  while(cursor<encoded.length){x+=value();y+=value();points.push([x/1e6,y/1e6]);}
  return points;
}
export function decodeWebDetail(detail) {
  if(!detail||detail.meta?.displayEncoding!=='delta-varint-6')return detail;
  const coordinates=value=>typeof value==='string'?decodeDisplayLine(value):Array.isArray(value)?value.map(coordinates):value;
  const geometry=value=>value?.type==='FeatureCollection'?{...value,features:value.features.map(geometry)}:value?.type==='Feature'?{...value,geometry:geometry(value.geometry)}:value?{...value,coordinates:coordinates(value.coordinates)}:value;
  return {...detail,buildings:geometry(detail.buildings),routes:(detail.routes||[]).map(value=>{
    const route=Array.isArray(value)?Object.fromEntries(detail.routeColumns.map((key,i)=>[key,value[i]])):value;
    return {...route,networkPath:decodeDisplayLine(route.networkPath),originConnector:decodeDisplayLine(route.originConnector),storeConnector:decodeDisplayLine(route.storeConnector)};
  })};
}
