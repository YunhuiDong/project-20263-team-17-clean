#!/usr/bin/env python3
"""Build the citywide tract/origin/store inputs for Foodprint.

Run: .venv-data/bin/python scripts/build_la_data.py
Routing is a separate reproducible step in build_la_routing.py. This script never
represents selected centroids as surveyed entrances or 2020 residents as 2026 people.
"""
from __future__ import annotations
import argparse
import datetime as dt
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import requests
from pyproj import Transformer
from shapely import make_valid
from shapely.geometry import Point, mapping, shape
from shapely.ops import transform, unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/la'
OUT = ROOT / 'public/data/la'
CITY_URL = 'https://services1.arcgis.com/tzwalEyxl2rpamKs/ArcGIS/rest/services/Los_Angeles_City_Boundary/FeatureServer/0'
TRACT_URL = 'https://tigerweb.geo.census.gov/arcgis/rest/services/Census2020/tigerWMS_Census2020/MapServer/6'
BLOCK_URL = 'https://tigerweb.geo.census.gov/arcgis/rest/services/Census2020/tigerWMS_Census2020/MapServer/10'
USDA_URL = 'https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0'
BUFFER_M = 3000
FWD = Transformer.from_crs(4326, 32611, always_xy=True).transform
INV = Transformer.from_crs(32611, 4326, always_xy=True).transform
GROUPS = {'Supermarket': 'supermarket', 'Super Store': 'supermarket', 'Convenience Store': 'convenience'}


def request_json(url, params):
    response = requests.get(url, params=params, timeout=120)
    response.raise_for_status()
    data = response.json()
    if 'error' in data:
        raise RuntimeError(data['error'])
    return data


def cached(name, loader, refresh=False):
    path = RAW / name
    if path.exists() and not refresh:
        return json.loads(path.read_text())
    data = loader()
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    return data


def fetch_all_geojson(url, params, page_size=1000):
    features = []
    for offset in range(0, 200000, page_size):
        data = request_json(url + '/query', {**params, 'f': 'geojson', 'resultOffset': offset,
                                          'resultRecordCount': page_size})
        page = data.get('features', [])
        features.extend(page)
        print(f'{url.rsplit("/", 2)[-2]}: {len(features)} features', flush=True)
        if len(page) < page_size:
            break
    else:
        raise RuntimeError('Pagination safety limit exceeded')
    return {'type': 'FeatureCollection', 'features': features}


def fetch_blocks(bounds):
    features = []
    params = {'f': 'json', 'where': "STATE='06' AND COUNTY='037' AND POP100>0",
              'outFields': 'GEOID,TRACT,POP100,HU100,INTPTLON,INTPTLAT', 'returnGeometry': 'false',
              'orderByFields': 'GEOID', 'geometry': ','.join(str(v) for v in bounds),
              'geometryType': 'esriGeometryEnvelope', 'inSR': 4326, 'spatialRel': 'esriSpatialRelIntersects'}
    for offset in range(0, 200000, 10000):
        data = request_json(BLOCK_URL + '/query', {**params, 'resultOffset': offset, 'resultRecordCount': 10000})
        features.extend(data.get('features', []))
        print(f'Populated block records: {len(features)}', flush=True)
        if not data.get('exceededTransferLimit'):
            break
    else:
        raise RuntimeError('Block pagination safety limit exceeded')
    return {'features': features, 'source': BLOCK_URL, 'query': params}


def cluster_representatives(blocks, maximum):
    """Population-weighted Lloyd clusters, represented by actual block internal points.

    All population weights are assigned to a cluster, including blocks not selected
    as representatives. The representatives are sampling proxies, not individual doors.
    """
    blocks = sorted(blocks, key=lambda b: b['id'])
    xy = np.asarray([FWD(*b['coordinates']) for b in blocks], dtype=float)
    weights = np.asarray([b['population'] for b in blocks], dtype=float)
    k = min(maximum, len(blocks))
    if k == 0:
        return []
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
        # Prefer an actual populated block's internal point to a synthetic centroid.
        representative_index = int(indices[np.argmin(np.sum((xy[indices] - centers[i]) ** 2, axis=1))])
        block = blocks[representative_index]
        output.append({'coordinates': block['coordinates'], 'weight': int(sum(blocks[j]['population'] for j in indices)),
                       'blockCount': len(indices), 'representativeBlock': block['id'],
                       'populationWeightedRadiusM': round(float(np.average(np.linalg.norm(xy[indices] - xy[representative_index], axis=1), weights=weights[indices])), 1)})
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
    city_raw = cached('city.geojson', lambda: fetch_all_geojson(CITY_URL, {'where': '1=1', 'outFields': '*', 'outSR': 4326}), args.refresh)
    tract_raw = cached('census_tracts.geojson', lambda: fetch_all_geojson(TRACT_URL, {'where': "STATE='06' AND COUNTY='037'", 'outFields': 'GEOID,TRACT,NAME,POP100,HU100', 'outSR': 4326}, page_size=5000), args.refresh)
    city_ll = make_valid(unary_union([shape(f['geometry']) for f in city_raw['features']]))
    city_projected = transform(FWD, city_ll)
    city_prepared = prep(city_ll)
    buffered_ll = transform(INV, city_projected.buffer(BUFFER_M))
    west, south, east, north = city_ll.bounds
    block_raw = cached('populated_blocks.json', lambda: fetch_blocks((west-.01, south-.01, east+.01, north+.01)), args.refresh)
    retailer_params = {'where': "State='CA' AND Store_Type IN ('Supermarket','Super Store','Convenience Store')",
                       'geometry': ','.join(str(v) for v in buffered_ll.bounds), 'geometryType': 'esriGeometryEnvelope',
                       'inSR': 4326, 'spatialRel': 'esriSpatialRelIntersects', 'outFields': '*', 'outSR': 4326,
                       'orderByFields': 'Record_ID'}
    store_raw = cached('snap_retailers.geojson', lambda: fetch_all_geojson(USDA_URL, retailer_params), args.refresh)
    store_meta = cached('snap_metadata.json', lambda: request_json(USDA_URL, {'f': 'json'}), args.refresh)
    city_meta = cached('city_metadata.json', lambda: request_json(CITY_URL, {'f': 'json'}), args.refresh)
    tract_meta = cached('census_tract_metadata.json', lambda: request_json(TRACT_URL, {'f': 'json'}), args.refresh)
    groups = defaultdict(list)
    for feature in tract_raw['features']:
        p = feature['properties']
        tract_id = str(p['GEOID'])
        g = make_valid(shape(feature['geometry']))
        g = g.intersection(city_ll)
        if not g.is_empty:
            groups[tract_id].append((g, str(p.get('NAME', 'Census tract '+p['TRACT'])).removeprefix('Census Tract ')))
    tract_ids = set(groups)
    by_tract = defaultdict(list)
    excluded = Counter()
    seen_blocks = set()
    for feature in block_raw['features']:
        a = feature['attributes']
        geoid = a['GEOID']
        if geoid in seen_blocks:
            raise RuntimeError('Duplicate Census block ' + geoid)
        seen_blocks.add(geoid)
        tract_id = geoid[:11]
        if tract_id not in tract_ids:
            excluded['outsideTractSet'] += 1
            continue
        coordinates = [float(a['INTPTLON']), float(a['INTPTLAT'])]
        if not city_prepared.covers(Point(coordinates)):
            excluded['internalPointOutsideCity'] += 1
            continue
        if not math.isfinite(float(a['POP100'])) or a['POP100'] <= 0:
            excluded['unpopulated'] += 1
            continue
        by_tract[tract_id].append({'id': geoid, 'coordinates': coordinates, 'population': int(a['POP100']), 'housing': int(a['HU100'])})
    tracts, origins = [], []
    excluded_slivers = []
    for tract_id, pieces in sorted(groups.items()):
        g = unary_union([item[0] for item in pieces])
        gp = transform(FWD, g)
        if gp.area < 1000 and not by_tract[tract_id]:
            excluded_slivers.append(tract_id)
            continue
        # Preserve tract boundaries; small display-only simplification is in projected metres.
        display_g = transform(INV, gp.simplify(4, preserve_topology=True))
        population = sum(b['population'] for b in by_tract[tract_id])
        reps = cluster_representatives(by_tract[tract_id], args.origins_per_tract)
        for n, row in enumerate(reps, 1):
            origins.append({'id': f'{tract_id}-{n}', 'tractId': tract_id, **row})
        center = g.representative_point()
        tracts.append({'type': 'Feature', 'id': tract_id,
                       'properties': {'id': tract_id, 'geoid': tract_id, 'name': 'Census tract '+pieces[0][1],
                                      'population2020': population, 'representedPopulation': population,
                                      'populatedBlockCount': len(by_tract[tract_id]), 'originCount': len(reps),
                                      'status': 'populated' if reps else 'no_selected_population',
                                      'center': [round(center.x, 6), round(center.y, 6)],
                                      'areaKm2': round(gp.area/1e6, 4)},
                       'geometry': mapping(display_g)})
    stores = []
    seen_stores = set()
    for feature in store_raw['features']:
        p = feature['properties']
        if p.get('Store_Type') not in GROUPS:
            continue
        point = shape(feature['geometry'])
        if not buffered_ll.covers(point):
            continue
        store_id = str(p['Record_ID'])
        if store_id in seen_stores:
            raise RuntimeError('Duplicate retailer ' + store_id)
        seen_stores.add(store_id)
        stores.append({'id': store_id, 'name': p['Store_Name'], 'address': p['Store_Street_Address'],
                       'type': p['Store_Type'], 'group': GROUPS[p['Store_Type']],
                       'coordinates': [round(point.x, 7), round(point.y, 7)],
                       'insideCity': bool(city_prepared.covers(point)), 'city': p.get('City', ''),
                       'postalCode': p.get('Zip_Code', '')})
    stores.sort(key=lambda s: (not s['insideCity'], s['group'], s['name'], s['id']))
    updated = store_meta.get('editingInfo', {}).get('dataLastEditDate')
    retailer_updated = dt.datetime.fromtimestamp(updated/1000, dt.timezone.utc).isoformat() if updated else None
    represented = sum(o['weight'] for o in origins)
    prepared_tracts = {tid: prep(unary_union([part[0] for part in pieces])) for tid, pieces in groups.items()}
    validation = {'passed': True, 'tractCount': len(tracts), 'populatedTracts': sum(t['properties']['originCount']>0 for t in tracts),
                  'tractsWithoutSelectedPopulation': [t['id'] for t in tracts if not t['properties']['originCount']],
                  'originCount': len(origins), 'representedPopulation2020': represented,
                  'representedPopulatedBlocks': sum(o['blockCount'] for o in origins),
                  'populationWeightConservation': represented == sum(t['properties']['representedPopulation'] for t in tracts),
                  'allOriginPointsInsideCity': all(city_prepared.covers(Point(o['coordinates'])) for o in origins),
                  'allOriginPointsInsideAssignedTract': all(prepared_tracts[o['tractId']].covers(Point(o['coordinates'])) for o in origins),
                  'storesInsideCity': sum(s['insideCity'] for s in stores), 'storeCount': len(stores),
                  'storesByGroup': dict(Counter(s['group'] for s in stores)),
                  'excludedBlockCounts': dict(excluded), 'excludedUnpopulatedBoundarySlivers': excluded_slivers}
    assert validation['populationWeightConservation'] and validation['allOriginPointsInsideCity'] and validation['allOriginPointsInsideAssignedTract']
    meta = {'schemaVersion': 2, 'city': 'City of Los Angeles, California', 'scope': 'City of Los Angeles municipal boundary, including the San Fernando Valley and Harbor area',
            'generatedAt': dt.datetime.now(dt.timezone.utc).isoformat(), 'mode': 'Walking', 'speedKph': 4.8,
            'maxBudget': 30, 'defaultThreshold': 15, 'destinationBufferM': BUFFER_M,
            'tractVintage': 2020, 'populationVintage': 2020, 'originCount': len(origins), 'tractCount': len(tracts),
            'storeCount': len(stores), 'originsPerTractMaximum': args.origins_per_tract,
            'representedPopulation2020': represented, 'retailerUpdatedAt': retailer_updated,
            'weightBasis': '2020 Census population of populated blocks whose Census internal point falls inside the city; all selected block population is assigned to up to five spatial representative clusters per tract',
            'originDefinition': 'Population-weighted spatial clusters of populated 2020 Census block internal points. Each representative is an actual block internal point; it is a geographic proxy, not a surveyed home entrance.',
            'populationCaveat': 'The weights represent 2020 Census block populations assigned by internal-point city membership, not current residents or individual trip observations. Blocks crossing the city boundary are not split by population. Routing may relocate proxy points to legal access and must disclose that shift.',
            'sources': [
                {'name': 'City of Los Angeles BOE city boundary', 'url': CITY_URL, 'owner': 'City of Los Angeles Department of Public Works, Bureau of Engineering', 'notice': city_meta.get('copyrightText', ''), 'geometryRevision': '2017-10-25 layer attribute'},
                {'name': 'US Census Bureau TIGERweb 2020 census tracts, clipped to city', 'url': TRACT_URL, 'owner': 'US Census Bureau', 'notice': tract_meta.get('copyrightText', ''), 'vintage': 2020},
                {'name': 'US Census Bureau TIGERweb 2020 populated blocks', 'url': BLOCK_URL, 'owner': 'US Census Bureau', 'vintage': 2020, 'fields': 'POP100, HU100, INTPTLON, INTPTLAT, GEOID'},
                {'name': 'USDA current-authorized SNAP retailer locations', 'url': USDA_URL, 'owner': 'USDA Food and Nutrition Service', 'updatedAt': retailer_updated, 'license': 'Official public download; source metadata does not name a license.'}],
            'assumptions': [
                'Only Supermarket and Super Store destinations form the supermarket group; Convenience Store is the comparison. Non-SNAP retailers and other categories are excluded.',
                'Tract display polygons are clipped to the municipal boundary and simplified by four metres for display only. Internal calculations use unsimplified source geometry.',
                'Tracts with no selected populated block are preserved as no selected population; no artificial residential origin is inserted.',
                'The city boundary source is a general representation of BOE municipal lines. Population assignment by block internal points is an approximation at city-border blocks.',
                'Unpopulated tract/city intersection slivers under 1000 square metres are excluded as boundary precision artifacts; no populated tract is excluded by this display rule.',
                'All selected 2020 block population weights survive clustering. More detailed sampling and independent field validation remain desirable.'
            ]}
    base = {'meta': meta, 'boundary': {'type': 'Feature', 'properties': {'name': 'City of Los Angeles'}, 'geometry': mapping(transform(INV, city_projected.simplify(4, preserve_topology=True)))},
            'tracts': {'type': 'FeatureCollection', 'features': tracts}, 'stores': stores, 'origins': origins}
    (OUT/'base.json').write_text(json.dumps(base, ensure_ascii=False, separators=(',', ':')))
    (OUT/'source-validation.json').write_text(json.dumps(validation, ensure_ascii=False, indent=2))
    print(json.dumps(validation, indent=2), flush=True)
    print('Wrote '+str(OUT/'base.json'), flush=True)


if __name__ == '__main__':
    main()
