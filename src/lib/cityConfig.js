export const DEFAULT_CITY_ID = 'nyc';
export const DEFAULT_CITY_NAME = 'New York City';

export function cityInfo(atlas) {
  const meta = atlas?.meta || {};
  return {
    id: meta.cityId || DEFAULT_CITY_ID,
    name: meta.cityName || DEFAULT_CITY_NAME,
    scope: meta.scopeLabel || (meta.cityId === 'nyc' || !meta.cityId ? 'All five boroughs' : 'Citywide study area'),
  };
}

/** Bounds of actual GeoJSON, without relying on a particular city or polygon count. */
export function geometryBounds(value) {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  function coordinates(items) {
    if (!Array.isArray(items)) return;
    if (typeof items[0] === 'number' && typeof items[1] === 'number') {
      const [x, y] = items;
      if (Number.isFinite(x) && Number.isFinite(y)) {
        west = Math.min(west, x); east = Math.max(east, x);
        south = Math.min(south, y); north = Math.max(north, y);
      }
    } else items.forEach(coordinates);
  }
  function visit(item) {
    if (!item) return;
    if (item.type === 'Feature') visit(item.geometry);
    else if (item.type === 'FeatureCollection') item.features.forEach(visit);
    else if (item.type === 'GeometryCollection') item.geometries.forEach(visit);
    else coordinates(item.coordinates);
  }
  visit(value);
  return Number.isFinite(west) ? [[west, south], [east, north]] : null;
}

export function initialMapView(atlas) {
  const bounds = geometryBounds(atlas.boundary);
  return {longitude: bounds ? (bounds[0][0] + bounds[1][0]) / 2 : 0,
    latitude: bounds ? (bounds[0][1] + bounds[1][1]) / 2 : 0, zoom: 10, pitch: 0, bearing: 0};
}

/** Parse only selections supported by the loaded city, preserving a city overview by default. */
export function initialSelection(atlas, search = '') {
  const params = new URLSearchParams(search);
  const origins = atlas.origins || [], stores = atlas.stores || [], features = atlas.tracts?.features || [];
  const bounds = geometryBounds(atlas.boundary);
  const center = bounds ? [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2] : null;
  const candidates = origins.filter(o => Array.isArray(o.coordinates) && o.coordinates.every(Number.isFinite));
  const distance = o => center ? ((o.coordinates[0] - center[0]) * Math.cos(center[1] * Math.PI / 180)) ** 2 + (o.coordinates[1] - center[1]) ** 2 : 0;
  const defaultOrigin = candidates.reduce((best, item) => !best || distance(item) < distance(best) ? item : best, null);
  const storedDefault = atlas.meta?.defaultSelection;
  const originId = params.get('origin');
  // Progressive overviews omit origin records; NYC origin IDs retain their
  // tract GEOID. Validate that tract here, then validate the origin in its chunk.
  const linkedTractId = atlas.meta?.schemaVersion >= 3 && /^\d{11}-\d+$/.test(originId || '') ? originId.split('-')[0] : null;
  const linkedTract = features.find(f => String(f.properties.id ?? f.properties.geoid ?? f.id) === linkedTractId);
  const origin = origins.find(o => o.id === originId) || (linkedTract ? {id: originId, tractId: linkedTractId} : null);
  const tract = features.find(f => String(f.properties.id ?? f.properties.geoid ?? f.id) === params.get('tract'));
  const store = stores.find(s => s.id === params.get('store'));
  const tractId = String(origin?.tractId ?? tract?.properties?.id ?? tract?.properties?.geoid ?? tract?.id ?? storedDefault?.tractId ?? defaultOrigin?.tractId ?? features[0]?.properties?.id ?? '');
  const selectedOrigin = origin || origins.find(o => String(o.tractId) === tractId) || null;
  return {tractId: tractId || null, originId: selectedOrigin?.id || (String(storedDefault?.tractId) === tractId ? storedDefault?.originId : null) || null, storeId: store?.id || null,
    group: store?.group || (['supermarket', 'convenience'].includes(params.get('group')) ? params.get('group') : 'supermarket'),
    mode: ['time', 'detour', 'choices'].includes(params.get('mode')) ? params.get('mode') : 'time',
    waitSeconds: [0, 15, 30].includes(Number(params.get('wait'))) ? Number(params.get('wait')) : 0,
    threshold: [5, 10, 15, 20, 25, 30].includes(Number(params.get('threshold'))) ? Number(params.get('threshold')) : 15,
    focus: Boolean(origin || tract || store)};
}

export function mapFocus(atlas, analysis, {selectedTractId, selectedStoreId, focused = false} = {}) {
  if (focused) {
    const store = atlas.stores.find(s => s.id === selectedStoreId);
    if (store?.coordinates) {
      const [x, y] = store.coordinates;
      return {geometry: {type: 'Polygon', coordinates: [[[x - .018, y - .014], [x + .018, y - .014], [x + .018, y + .014], [x - .018, y + .014], [x - .018, y - .014]]]}, whole: false};
    }
    const feature = analysis.byId.get(String(selectedTractId))?.feature;
    if (feature) return {geometry: feature, whole: false};
  }
  return {geometry: atlas.boundary, whole: true};
}

/** Local framing uses only supplied evidence coordinates; the rectangle is a viewport, not a route. */
export function originAccessFocus(origin, acceptedConnector = []) {
  if (!origin) return null;
  const points=[origin.originalCoordinates,origin.routingCoordinates,origin.coordinates,...(origin.naiveConnectorPath||[]),...acceptedConnector].filter(point=>Array.isArray(point)&&point.length>=2&&point.slice(0,2).every(Number.isFinite));
  if (!points.length) return null;
  const bounds=geometryBounds({type:'MultiPoint',coordinates:points});
  const x=(bounds[0][0]+bounds[1][0])/2,y=(bounds[0][1]+bounds[1][1])/2;
  const latitudeMetres=111320,longitudeMetres=latitudeMetres*Math.max(.1,Math.cos(y*Math.PI/180));
  const halfWidth=Math.max((bounds[1][0]-bounds[0][0])/2,50/longitudeMetres)+10/longitudeMetres;
  const halfHeight=Math.max((bounds[1][1]-bounds[0][1])/2,50/latitudeMetres)+10/latitudeMetres;
  return {geometry:{type:'Polygon',coordinates:[[[x-halfWidth,y-halfHeight],[x+halfWidth,y-halfHeight],[x+halfWidth,y+halfHeight],[x-halfWidth,y+halfHeight],[x-halfWidth,y-halfHeight]]]},whole:false,maxZoom:19};
}

export function viewportPadding(width, height, {whole = false, legendHeight = 0} = {}) {
  const side=Math.min(whole?40:70,width/6,height/6);
  if(!whole)return side;
  // Reserve the measured legend, keeping a usable map area on short canvases.
  const minimumMapHeight=Math.min(64,height/3);
  const bottom=Math.min(Math.max(side,legendHeight+85),height-side-minimumMapHeight);
  return {left:side,right:side,top:side,bottom};
}
