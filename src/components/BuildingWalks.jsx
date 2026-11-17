import { useEffect, useState } from 'react';
import { WebMercatorViewport } from '@deck.gl/core';
import { useJSONResource } from '../lib/useJSONResource';
import { BUILDING_ROUTE_COLORS } from '../lib/routeEncoding';

const BUILDING_ZOOM = 15.5;

export function useBuildingWalks(enabled, showFootprints, view, size, group, waitSeconds, excludedStoreId) {
  const [clickedLocation, setClickedLocation] = useState(null);
  const [footprintsUrl, setFootprintsUrl] = useState(null);
  const closeEnough = view.zoom >= BUILDING_ZOOM;
  useEffect(() => {
    if (!enabled) setClickedLocation(null);
  }, [enabled]);
  useEffect(() => {
    if (!showFootprints || !closeEnough || !size.width || !size.height) {
      setFootprintsUrl(null);
      return;
    }
    const timer = setTimeout(() => {
      const bounds = new WebMercatorViewport({...view, ...size}).getBounds();
      setFootprintsUrl('/api/buildings/footprints?bounds=' + bounds.map(value => value.toFixed(6)).join(','));
    }, 220);
    return () => clearTimeout(timer);
  }, [showFootprints, closeEnough, view, size]);
  const footprints = useJSONResource(showFootprints && closeEnough ? footprintsUrl : null);
  const locationUrl = enabled && clickedLocation ? '/api/buildings/locate?' + new URLSearchParams({
    lng: clickedLocation[0].toFixed(7), lat: clickedLocation[1].toFixed(7),
  }) : null;
  const location = useJSONResource(locationUrl);
  const building = location.data?.building;
  const routesUrl = enabled && building ? '/api/buildings/routes?' + new URLSearchParams({
    building: String(building.id), group, wait: String(waitSeconds), excluded: excludedStoreId || '',
  }) : null;
  const result = useJSONResource(routesUrl);
  return {building, clickedLocation, setClickedLocation, closeEnough, footprints, location, result};
}

export default function BuildingWalks({walks, focusedRank, onFocusRoute, onFit}) {
  const {building, location, result} = walks;
  const routes = result.data?.routes || [];
  const access = result.data?.status === 'mapped-entrance' ? 'Starts at a mapped entrance.' :
    'Starts at an inferred building-edge access point.';
  return <section className="fp-building-walks" aria-label="Building walking routes">
    <div className="fp-building-walk-heading">
      <strong>Nearest stores</strong>
      {routes.length > 0 && <button type="button" onClick={onFit}>Fit all routes</button>}
    </div>
    <div aria-live="polite">
      {location.loading && <small>Finding the building at this location…</small>}
      {location.error && <small>Could not look up this location. <button onClick={location.retry}>Retry</button></small>}
      {location.data && !building && <small>No mapped building within 40 m of this point. Click another location.</small>}
      {location.data?.nearby && <small>Routes start from the nearest mapped building.</small>}
      {building && result.loading && <small>Calculating walking routes…</small>}
      {building && result.error && <small>Routes could not load. <button onClick={result.retry}>Retry</button></small>}
      {building && result.data && (routes.length > 0 ? <>
        <ol>{routes.map((route, index) => <li key={route.storeId}>
          <button type="button" className="fp-building-route-row" aria-pressed={focusedRank === index + 1}
            onClick={() => onFocusRoute(index + 1)}
            style={{'--route-color': 'rgb(' + BUILDING_ROUTE_COLORS[index].slice(0,3).join(',') + ')'}}>
            <span className="fp-building-route-number">{index + 1}</span>
            <span>{route.name}</span><b>{route.minutes.toFixed(1)} min</b>
          </button>
        </li>)}</ol>
        <small>{focusedRank ? 'Select again to show all routes.' : 'Select a store to show one route.'}</small>
        <details><summary>Building access</summary><small>{access} Public entry is unverified.</small></details>
      </> : <small>{result.data.origin ? 'No included stores connect to this building on the walking network.' :
        'No usable walking access point was found for this building.'}</small>)}
    </div>
  </section>;
}
