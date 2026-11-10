#!/usr/bin/env python3
"""Build local NYC Census/SNAP inputs without publishing them.

Run .venv-data/bin/python scripts/build_nyc_data.py. All five boroughs use one
2020 Census geography vintage. Routing is a separate step; proxy points are not
surveyed homes or doors, and population weights are not current residents.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import math
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import requests
from pyproj import Transformer
from shapely import make_valid
from shapely.geometry import Point, mapping, shape
from shapely.ops import transform, unary_union
from shapely.prepared import prep
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/nyc'
OUT = ROOT / 'data-cache/nyc/full-export'
SERVICE = 'https://tigerweb.geo.census.gov/arcgis/rest/services/Census2020/tigerWMS_Census2020/MapServer'
CITY_URL, TRACT_URL, BLOCK_URL = (SERVICE + '/' + str(i) for i in (26, 6, 10))
USDA_URL = 'https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0'
COUNTIES = {'005': 'Bronx', '047': 'Brooklyn', '061': 'Manhattan', '081': 'Queens', '085': 'Staten Island'}
COUNTY_WHERE = "STATE='36' AND COUNTY IN ('005','047','061','081','085')"
BUFFER_M = 3000
FWD = Transformer.from_crs(4326, 32618, always_xy=True).transform
INV = Transformer.from_crs(32618, 4326, always_xy=True).transform
GROUPS = {'Supermarket': 'supermarket', 'Super Store': 'supermarket', 'Convenience Store': 'convenience'}


def request_json(url, params):
    for attempt in range(4):
        try:
            response = requests.get(url, params=params, timeout=180)
            response.raise_for_status()
            data = response.json()
            if 'error' in data:
                raise RuntimeError(data['error'])
            return data
        except (requests.RequestException, ValueError):
            if attempt == 3:
                raise
            time.sleep(1 + attempt)


def cached(name, loader, source_url, query, refresh=False):
    path = RAW / name
    provenance_path = RAW / (name + '.source.json')
    if path.exists() and not refresh:
        data = json.loads(path.read_text())
        if not provenance_path.exists():
            provenance_path.write_text(json.dumps({
                'sourceUrl': source_url, 'query': query,
                'retrievedAt': dt.datetime.fromtimestamp(path.stat().st_mtime, dt.timezone.utc).isoformat(),
                'timestampBasis': 'existing cache filesystem modification time',
                'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}, indent=2))
        return data
    data = loader()
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    provenance_path.write_text(json.dumps({
        'sourceUrl': source_url, 'query': query,
        'retrievedAt': dt.datetime.now(dt.timezone.utc).isoformat(),
        'timestampBasis': 'completed HTTP retrieval UTC',
        'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}, indent=2))
    return data


def fetch_all(url, params, page_size=1000, geojson=True):
    """Compare fetched rows with the server count; never trust an omitted flag."""
    count_params = {k: v for k, v in params.items() if k not in ('outFields', 'outSR', 'orderByFields', 'returnGeometry')}
    expected = int(request_json(url + '/query', {**count_params, 'f': 'json', 'returnCountOnly': 'true'})['count'])
    features = []
    for offset in range(0, 300000, page_size):
        data = request_json(url + '/query', {**params, 'f': 'geojson' if geojson else 'json',
                                             'resultOffset': offset, 'resultRecordCount': page_size})
        page = data.get('features', [])
        features.extend(page)
        print(f'{url.rsplit("/", 1)[-1]}: {len(features)}/{expected} records', flush=True)
        if len(features) >= expected or not page:
            break
    if len(features) != expected:
        raise RuntimeError(f'Incomplete source download {url}: {len(features)} != {expected}')
    return {'type': 'FeatureCollection', 'features': features, 'sourceCount': expected}


def cluster_representatives(blocks, maximum):
    """Assign every positive-population block to an actual block-point proxy."""
    blocks = sorted(blocks, key=lambda b: b['id'])
    if not blocks:
        return []
    xy = np.asarray([FWD(*b['coordinates']) for b in blocks], dtype=float)
    weights = np.asarray([b['population'] for b in blocks], dtype=float)
    k = min(maximum, len(blocks))
    mean = np.average(xy, axis=0, weights=weights)
    chosen = [int(np.argmin(np.sum((xy - mean) ** 2, axis=1)))]
    while len(chosen) < k:
        squared = np.min(np.sum((xy[:, None, :] - xy[chosen][None, :, :]) ** 2, axis=2), axis=1)
        score = squared * np.sqrt(weights)
        score[chosen] = -1
        chosen.append(int(np.argmax(score)))
    centers = xy[chosen].copy()
    previous = None
    for _ in range(40):
        assignment = np.argmin(np.sum((xy[:, None, :] - centers[None, :, :]) ** 2, axis=2), axis=1)
        if previous is not None and np.array_equal(previous, assignment):
            break
        previous = assignment.copy()
        for i in range(k):
            mask = assignment == i
            if np.any(mask):
                centers[i] = np.average(xy[mask], axis=0, weights=weights[mask])
    output = []
    for i in range(k):
        indices = np.flatnonzero(assignment == i)
        if not len(indices):
            continue
        representative_index = int(indices[np.argmin(np.sum((xy[indices] - centers[i]) ** 2, axis=1))])
        block = blocks[representative_index]
        radius = np.average(np.linalg.norm(xy[indices] - xy[representative_index], axis=1), weights=weights[indices])
        output.append({'coordinates': block['coordinates'], 'weight': int(weights[indices].sum()),
                       'blockCount': len(indices), 'representativeBlock': block['id'],
                       'populationWeightedRadiusM': round(float(radius), 1)})
    assert sum(x['weight'] for x in output) == sum(b['population'] for b in blocks)
    return sorted(output, key=lambda row: row['representativeBlock'])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--refresh', action='store_true')
    parser.add_argument('--origins-per-tract', type=int, default=5)
    args = parser.parse_args()
    if not 1 <= args.origins_per_tract <= 30:
        parser.error('--origins-per-tract must be between 1 and 30')
    RAW.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    city_params = {'where': "STATE='36' AND PLACE='51000'", 'outFields': '*', 'outSR': 4326, 'orderByFields': 'GEOID'}
    tract_params = {'where': COUNTY_WHERE, 'outFields': 'GEOID,STATE,COUNTY,TRACT,NAME,POP100,HU100', 'outSR': 4326, 'orderByFields': 'GEOID'}
    block_params = {'where': COUNTY_WHERE + ' AND POP100>0', 'outFields': 'GEOID,COUNTY,TRACT,POP100,HU100,INTPTLON,INTPTLAT',
                    'returnGeometry': 'false', 'orderByFields': 'GEOID'}
    city_raw = cached('city.geojson', lambda: fetch_all(CITY_URL, city_params), CITY_URL, city_params, args.refresh)
    assert len(city_raw['features']) == 1 and city_raw['features'][0]['properties']['GEOID'] == '3651000'
    city_ll = make_valid(shape(city_raw['features'][0]['geometry']))
    city_projected = transform(FWD, city_ll)
    city_prepared = prep(city_ll)
    buffered_projected = city_projected.buffer(BUFFER_M)
    buffered_ll = transform(INV, buffered_projected)
    tract_raw = cached('census_tracts.geojson', lambda: fetch_all(TRACT_URL, tract_params, 5000), TRACT_URL, tract_params, args.refresh)
    block_raw = cached('populated_blocks.json', lambda: fetch_all(BLOCK_URL, block_params, 10000, False), BLOCK_URL, block_params, args.refresh)
    retailer_params = {'where': '1=1', 'geometry': ','.join(str(v) for v in buffered_ll.bounds),
                       'geometryType': 'esriGeometryEnvelope', 'inSR': 4326, 'spatialRel': 'esriSpatialRelIntersects',
                       'outFields': '*', 'outSR': 4326, 'orderByFields': 'Record_ID'}
    # Include all categories to audit excluded Grocery Store/bodega-like records.
    retailer_raw = cached('snap_retailers_all_categories.geojson', lambda: fetch_all(USDA_URL, retailer_params), USDA_URL, retailer_params, args.refresh)
    source_meta = {}
    for key, url in [('city', CITY_URL), ('census_tract', TRACT_URL), ('census_block', BLOCK_URL), ('snap', USDA_URL)]:
        source_meta[key] = cached(key+'_metadata.json', lambda u=url: request_json(u, {'f': 'json'}), url, {'f': 'json'}, args.refresh)

    tract_geometries, tract_attributes = {}, {}
    for feature in tract_raw['features']:
        p = feature['properties']
        tid = str(p['GEOID'])
        if tid in tract_attributes:
            raise RuntimeError('Duplicate tract ' + tid)
        if p['COUNTY'] not in COUNTIES:
            raise RuntimeError('Unexpected county ' + str(p['COUNTY']))
        tract_attributes[tid] = p
        g = make_valid(shape(feature['geometry'])).intersection(city_ll)
        if g.is_empty:
            raise RuntimeError('Canonical NYC tract missing from matching city geometry: ' + tid)
        tract_geometries[tid] = make_valid(g)
    by_tract = defaultdict(list)
    seen_blocks = set()
    outside_city_blocks, outside_tract_blocks = [], []
    prepared_tracts = {tid: prep(g) for tid, g in tract_geometries.items()}
    for feature in block_raw['features']:
        p = feature['attributes']
        bid = str(p['GEOID'])
        if bid in seen_blocks:
            raise RuntimeError('Duplicate block ' + bid)
        seen_blocks.add(bid)
        tid = bid[:11]
        if tid not in tract_attributes:
            raise RuntimeError('Populated block has no canonical tract: ' + bid)
        coordinates = [float(p['INTPTLON']), float(p['INTPTLAT'])]
        if not all(math.isfinite(v) for v in coordinates) or int(p['POP100']) <= 0:
            raise RuntimeError('Invalid populated block ' + bid)
        point = Point(coordinates)
        if not city_prepared.covers(point):
            outside_city_blocks.append(bid)
        if not prepared_tracts[tid].covers(point):
            outside_tract_blocks.append(bid)
        # All five counties comprise NYC: never silently discard a block's weight.
        by_tract[tid].append({'id': bid, 'coordinates': coordinates, 'population': int(p['POP100']), 'housing': int(p['HU100'])})
    if outside_city_blocks or outside_tract_blocks:
        raise RuntimeError(f'Block internal-point geometry mismatch: city={outside_city_blocks[:10]}, tract={outside_tract_blocks[:10]}')

    tracts, origins, tract_population_mismatches = [], [], []
    for tid, p in sorted(tract_attributes.items()):
        g = tract_geometries[tid]
        gp = transform(FWD, g)
        population = sum(b['population'] for b in by_tract[tid])
        if population != int(p['POP100']):
            tract_population_mismatches.append({'tractId': tid, 'tractPopulation': int(p['POP100']), 'blockPopulation': population})
        reps = cluster_representatives(by_tract[tid], args.origins_per_tract)
        origins.extend({'id': f'{tid}-{i}', 'tractId': tid, **row} for i, row in enumerate(reps, 1))
        center = g.representative_point()
        tracts.append({'type': 'Feature', 'id': tid, 'properties': {
            'id': tid, 'geoid': tid, 'name': 'Census tract '+str(p['NAME']).removeprefix('Census Tract '),
            'borough': COUNTIES[p['COUNTY']], 'countyFips': '36'+p['COUNTY'],
            'population2020': population, 'representedPopulation': population,
            'populatedBlockCount': len(by_tract[tid]), 'originCount': len(reps),
            'status': 'populated' if reps else 'no_selected_population',
            'center': [round(center.x, 6), round(center.y, 6)], 'areaKm2': round(gp.area/1e6, 4)},
            'geometry': mapping(transform(INV, gp.simplify(4, preserve_topology=True)))})
    if tract_population_mismatches:
        raise RuntimeError('Tract/block Census population discrepancy: ' + json.dumps(tract_population_mismatches[:10]))

    tract_order = sorted(tract_geometries)
    tree = STRtree([tract_geometries[tid] for tid in tract_order])
    stores, all_types_buffer, excluded_types_buffer, seen_retailers = [], Counter(), Counter(), set()
    for feature in retailer_raw['features']:
        p = feature['properties']
        sid = str(p['Record_ID'])
        if sid in seen_retailers:
            raise RuntimeError('Duplicate retailer ' + sid)
        seen_retailers.add(sid)
        if not feature.get('geometry'):
            continue
        point = shape(feature['geometry'])
        if not buffered_projected.covers(transform(FWD, point)):
            continue
        category = p.get('Store_Type', '(missing)')
        all_types_buffer[category] += 1
        if category not in GROUPS:
            excluded_types_buffer[category] += 1
            continue
        borough = None
        for index in tree.query(point, predicate='intersects'):
            borough = COUNTIES[tract_order[int(index)][2:5]]
            break
        stores.append({'id': sid, 'name': p['Store_Name'], 'address': p['Store_Street_Address'],
                       'type': category, 'group': GROUPS[category], 'coordinates': [round(point.x, 7), round(point.y, 7)],
                       'insideCity': bool(city_prepared.covers(point)), 'city': p.get('City', ''),
                       'state': p.get('State', ''), 'borough': borough, 'postalCode': p.get('Zip_Code', '')})
    stores.sort(key=lambda s: (not s['insideCity'], s['group'], s['name'], s['id']))
    represented = sum(o['weight'] for o in origins)
    city_population = int(city_raw['features'][0]['properties']['POP100'])
    updated = source_meta['snap'].get('editingInfo', {}).get('dataLastEditDate')
    retailer_updated = dt.datetime.fromtimestamp(updated/1000, dt.timezone.utc).isoformat() if updated else None
    county_counts = {COUNTIES[c]: {
        'tractCount': sum(t['properties']['countyFips'] == '36'+c for t in tracts),
        'populatedTracts': sum(t['properties']['countyFips'] == '36'+c and t['properties']['originCount'] > 0 for t in tracts),
        'population2020': sum(t['properties']['population2020'] for t in tracts if t['properties']['countyFips'] == '36'+c),
        'originCount': sum(o['tractId'][2:5] == c for o in origins)} for c in COUNTIES}
    validation = {'passed': True, 'cityGeoid': '3651000', 'countyFips': ['36'+c for c in COUNTIES],
        'tractCount': len(tracts), 'populatedTracts': sum(t['properties']['originCount'] > 0 for t in tracts),
        'tractsWithoutSelectedPopulation': [t['id'] for t in tracts if not t['properties']['originCount']],
        'originCount': len(origins), 'representedPopulation2020': represented, 'officialCityPopulation2020': city_population,
        'representedPopulatedBlocks': len(seen_blocks), 'populationMatchesOfficialCity': represented == city_population,
        'populationWeightConservation': represented == sum(t['properties']['representedPopulation'] for t in tracts),
        'tractPopulationDiscrepancies': tract_population_mismatches, 'allFiveBoroughsPresent': len(county_counts) == 5,
        'boroughs': county_counts, 'allOriginPointsInsideCity': all(city_prepared.covers(Point(o['coordinates'])) for o in origins),
        'allOriginPointsInsideAssignedTract': all(prepared_tracts[o['tractId']].covers(Point(o['coordinates'])) for o in origins),
        'unjoinedPopulatedBlocks': [], 'excludedPopulatedBlocks': [],
        'storesInsideCity': sum(s['insideCity'] for s in stores), 'storeCount': len(stores),
        'storesByGroup': dict(Counter(s['group'] for s in stores)), 'storesByState': dict(Counter(s['state'] for s in stores)),
        'allSnapCategoriesInBuffer': dict(sorted(all_types_buffer.items())),
        'excludedSnapCategoriesInBuffer': dict(sorted(excluded_types_buffer.items())),
        'snapEnvelopeCount': len(retailer_raw['features']), 'cityBounds': list(city_ll.bounds),
        'routingBufferBounds': list(buffered_ll.bounds), 'projectedCrs': 'EPSG:32618',
        'maximumClusterRadiusM': max(o['populationWeightedRadiusM'] for o in origins)}
    assert validation['populationMatchesOfficialCity'] and validation['populationWeightConservation']
    assert validation['allOriginPointsInsideCity'] and validation['allOriginPointsInsideAssignedTract']
    sources = [
        {'name': 'US Census Bureau TIGERweb 2020 incorporated place New York city', 'url': CITY_URL, 'owner': 'US Census Bureau', 'vintage': 2020, 'placeGeoid': '3651000'},
        {'name': 'US Census Bureau TIGERweb 2020 census tracts, five NYC counties', 'url': TRACT_URL, 'owner': 'US Census Bureau', 'vintage': 2020},
        {'name': 'US Census Bureau TIGERweb 2020 populated census blocks', 'url': BLOCK_URL, 'owner': 'US Census Bureau', 'vintage': 2020, 'fields': 'POP100, HU100, INTPTLON, INTPTLAT, GEOID'},
        {'name': 'USDA current-authorized SNAP retailer locations', 'url': USDA_URL, 'owner': 'USDA Food and Nutrition Service', 'updatedAt': retailer_updated, 'license': 'Official public download; service metadata does not name a license.'}]
    provenance = []
    for path in sorted(RAW.glob('*.source.json')):
        provenance.append({'cacheFile': path.name.removesuffix('.source.json'), **json.loads(path.read_text())})
    meta = {'schemaVersion': 2, 'cityId': 'nyc', 'cityName': 'New York City', 'city': 'New York City, New York',
        'scope': 'All five New York City boroughs: Bronx, Brooklyn, Manhattan, Queens, Staten Island; 2020 Census city and tract geography',
        'generatedAt': dt.datetime.now(dt.timezone.utc).isoformat(), 'mode': 'Walking', 'speedKph': 4.8,
        'maxBudget': 30, 'defaultThreshold': 15, 'destinationBufferM': BUFFER_M, 'projectedCrs': 'EPSG:32618',
        'tractVintage': 2020, 'populationVintage': 2020, 'originCount': len(origins), 'tractCount': len(tracts),
        'storeCount': len(stores), 'originsPerTractMaximum': args.origins_per_tract,
        'representedPopulation2020': represented, 'retailerUpdatedAt': retailer_updated,
        'weightBasis': 'All positive 2020 Census block populations in the five NYC counties, assigned in full to up to five spatial representative clusters per tract.',
        'originDefinition': 'Population-weighted spatial clusters of populated 2020 Census block internal points. Each proxy is an actual block internal point, not a surveyed home entrance.',
        'populationCaveat': 'Weights preserve all 2020 Census population, not current residents or observed trips. Within-tract cluster proxies approximate spatial distributions. Routing may relocate proxies to legal access with disclosed shifts.',
        'sources': sources, 'boroughs': list(COUNTIES.values()), 'excludedSnapCategoriesInBuffer': validation['excludedSnapCategoriesInBuffer'],
        'assumptions': [
            'Supermarket and Super Store form the supermarket group; only Convenience Store forms the comparison. The current source category Grocery Store and all other categories are excluded; this is not a census of all bodegas or all food retailers.',
            'Destinations are selected within a projected three-kilometre buffer, including neighboring New Jersey and New York municipalities. Proximity across water does not imply a walkable route.',
            'All canonical 2020 tracts in the five NYC counties are retained, including zero-population tracts. No populated block or population weight is dropped; city total and tract totals must match official Census values.',
            'Display geometry uses four-metre projected simplification; membership and validation use unsimplified matching-vintage Census geometry.',
            'Up to five representative actual block points stand for all block population assigned to each cluster; no individual address, trip, or field observation is claimed.']}
    base = {'meta': meta, 'boundary': {'type': 'Feature', 'properties': {'name': 'New York City', 'geoid': '3651000'},
            'geometry': mapping(transform(INV, city_projected.simplify(4, preserve_topology=True)))},
            'tracts': {'type': 'FeatureCollection', 'features': tracts}, 'stores': stores, 'origins': origins}
    (OUT/'base.json').write_text(json.dumps(base, ensure_ascii=False, separators=(',', ':')))
    (OUT/'source-validation.json').write_text(json.dumps(validation, ensure_ascii=False, indent=2))
    (OUT/'source-manifest.json').write_text(json.dumps({'generatedAt': meta['generatedAt'], 'sources': sources, 'files': provenance}, ensure_ascii=False, indent=2))
    print(json.dumps(validation, indent=2), flush=True)
    print('Wrote '+str(OUT/'base.json'), flush=True)


if __name__ == '__main__':
    main()
