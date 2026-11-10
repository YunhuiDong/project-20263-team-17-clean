#!/usr/bin/env python3
"""Validate local NYC atlas and every lazy route chunk using only stdlib."""
from __future__ import annotations

import argparse
import gzip
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def decode_line(value):
    """Decode browser display paths; routing distances/times remain full precision."""
    if isinstance(value, list):
        return value
    assert value.startswith('~6'), 'Unknown display path encoding'
    index = 2; x = y = 0; points = []
    def number():
        nonlocal index
        value = shift = 0
        while True:
            assert index < len(value_string), 'Truncated display path'
            byte = ord(value_string[index]) - 63; index += 1
            value |= (byte & 31) << shift; shift += 5
            if byte < 32:
                return ~(value >> 1) if value & 1 else value >> 1
    value_string = value
    while index < len(value):
        x += number(); y += number(); points.append([x / 1e6, y / 1e6])
    return points


def load_origins(root, atlas):
    """The deployed tract chunks are the complete, lazy analysis evidence."""
    if atlas['meta'].get('schemaVersion', 0) < 3:
        return atlas['origins']
    origins = []
    for feature in atlas['tracts']['features']:
        tract_id = str(feature['properties']['id'])
        detail = json.loads((root / 'tracts' / f'{tract_id}.json').read_text())
        assert all(str(o['tractId']) == tract_id for o in detail['origins'])
        origins.extend(detail['origins'])
    assert len(origins) == atlas['meta']['originCount']
    return origins


def decode_detail(detail):
    if detail.get('routeColumns'):
        detail['routes'] = [dict(zip(detail['routeColumns'], row)) for row in detail['routes']]
    return detail


def check(root=None):
    root = root or ROOT / 'public/data/nyc'
    atlas_path = root / 'atlas.json'
    atlas = json.loads(atlas_path.read_text(encoding='utf-8'))
    assert atlas['meta']['city'] == 'New York City, New York'
    assert atlas['meta']['routingCrs'] == 'EPSG:32618'
    source = atlas['meta']['networkSource']
    assert {Path(s['url']).name for s in source['sources']} == {'new-york-latest.osm.pbf', 'new-jersey-latest.osm.pbf'}
    assert all(len(s['sha256']) == 64 and s['osmTimestamp'] == source['osmTimestamp'] for s in source['sources'])
    assert source['coverageAudit']['uncoveredBufferAreaM2'] <= 100
    building_source = source['buildingFootprints']
    assert set(building_source['includedFeatureCodes']) == {2100, 5110}
    assert building_source['counts']['officialBuildingGarageFeatures'] > 1000000
    stores = atlas['stores']; origins = load_origins(root, atlas)
    origin_ids = {o['id']: o for o in origins}
    store_ids = {s['id']: s for s in stores}
    assert len(origin_ids) == len(origins), 'Duplicate origin IDs'
    assert len(store_ids) == len(stores), 'Duplicate store IDs'
    tract_ids = {str(f['properties']['id']) for f in atlas['tracts']['features']}
    assert len(tract_ids) == len(atlas['tracts']['features']), 'Duplicate tract IDs'
    assert atlas['meta']['network']['passed'], 'Routing validation failed'
    assert atlas['meta']['network']['endpointGeometryFailures'] == 0
    rejected_count = 0
    for record in origins + (stores if atlas['meta'].get('schemaVersion', 0) < 3 else []):
        if record.get('naiveConnectorConflict'):
            assert len(record['naiveConnectorPath']) == 2
            assert record['naiveConnectorPath'][0] == record['originalCoordinates']
            assert record['naiveConnectorRejectedReason'] == 'available-obstacle-intersection'
            assert record['naiveConnectorObstacles']
            rejected_count += 1
        else:
            assert 'naiveConnectorPath' not in record
    if atlas['meta'].get('schemaVersion', 0) < 3:
        assert rejected_count == atlas['meta']['network']['naiveConnectorConflicts']
    borough_counties = {'005', '047', '061', '081', '085'}
    assert {o['tractId'][2:5] for o in origins} == borough_counties, 'All five NYC boroughs must have origins'
    pair_count = 0; nearest_checks = 0
    for o in origins:
        assert o['tractId'] in tract_ids
        assert isinstance(o['weight'], (int, float)) and math.isfinite(o['weight']) and o['weight'] > 0
        assert len(o['coordinates']) == 2
        assert o['routeUrl'].startswith('data/nyc/')
        assert -74.4 < o['coordinates'][0] < -73.5 and 40.3 < o['coordinates'][1] < 41.1
        assert (root / 'tracts' / f"{o['tractId']}.json").exists(), o['routeUrl']
        pairs = {}
        for trip in o['times']:
            assert len(trip) == 5, 'OD columns must include consistent direct distance'
            i, minutes, distance, signals, direct = trip
            assert isinstance(i, int) and 0 <= i < len(stores)
            assert i not in pairs, 'Duplicate OD pair'
            assert all(isinstance(v, (int, float)) and math.isfinite(v) for v in trip)
            assert 0 <= minutes <= 30 and distance >= 0 and direct >= 0
            assert isinstance(signals, int) and signals >= 0
            assert abs(minutes - distance / 80) <= .001
            assert distance + .1 >= direct, 'Network route shorter than endpoint-matched direct distance'
            pairs[i] = trip; pair_count += 1
        for group, trip in o['nearest'].items():
            i = trip.get('storeIndex')
            if i is None:
                assert trip.get('minutes') is None
                continue
            assert stores[i]['group'] == group
            assert 0 <= trip['minutes'] and math.isfinite(trip['minutes'])
            assert abs(trip['minutes'] - trip['distanceM'] / 80) <= .001
            if trip['minutes'] <= 30:
                assert i in pairs and abs(pairs[i][1] - trip['minutes']) <= .002
                nearest_checks += 1
    assert pair_count == atlas['meta']['network']['sparseOdPairs']
    assert all((root / 'routes' / f"{s['id']}.json").exists() for s in stores)
    chunks = list((root / 'tracts').glob('*.json')) + list((root / 'routes').glob('*.json'))
    assert len(chunks) == len(tract_ids) + len(stores)
    routes_checked = 0; vertices = 0; nearest_routes_seen = set()
    for path in chunks:
        detail = decode_detail(json.loads(path.read_text(encoding='utf-8')))
        assert detail['buildings']['type'] == 'FeatureCollection'
        assert detail['entrances']['type'] == 'FeatureCollection'
        if atlas['meta'].get('schemaVersion', 0) >= 3:
            assert len(detail['buildings']['features']) <= 48
            def ring_coordinates(value):
                if isinstance(value, str):
                    points = decode_line(value)
                    assert len(points) >= 4 and points[0] == points[-1]
                    assert all(-75 < p[0] < -73 and 40 < p[1] < 42 for p in points)
                else:
                    for child in value:
                        ring_coordinates(child)
            for feature in detail['buildings']['features']:
                ring_coordinates(feature['geometry']['coordinates'])
        if path.parent.name == 'routes':
            assert len(detail['routes']) <= 20, 'Store routes are bounded representative samples'
        for route in detail['routes']:
            o = origin_ids[route['originId']]; s = stores[route['storeIndex']]
            assert s['id'] == route['storeId'] and s['group'] == route['group']
            assert o['tractId'] == route['tractId']
            if path.parent.name == 'tracts':
                assert path.stem == route['tractId']
                nearest = o['nearest'][route['group']]
                assert nearest['storeIndex'] == route['storeIndex']
                assert abs(nearest['minutes'] - route['minutes']) <= .001
                assert abs(nearest['distanceM'] - route['distanceM']) <= .01
                assert abs(nearest['directDistanceM'] - route['directDistanceM']) <= .01
                assert nearest['signalCount'] == route['signalCount']
                key = (o['id'], route['group'])
                assert key not in nearest_routes_seen, 'Duplicate origin/group nearest geometry'
                nearest_routes_seen.add(key)
            else:
                assert path.stem == route['storeId']
                trip = next((trip for trip in o['times'] if trip[0] == route['storeIndex']), None)
                assert trip is not None, 'Displayed catchment path is absent from complete bounded OD'
                assert abs(trip[1] - route['minutes']) <= .001 and abs(trip[2] - route['distanceM']) <= .01
                assert trip[3] == route['signalCount'] and abs(trip[4] - route['directDistanceM']) <= .01
            line = decode_line(route['networkPath'])
            origin_connector = decode_line(route['originConnector'])
            store_connector = decode_line(route['storeConnector'])
            assert line and all(len(p) == 2 and all(math.isfinite(v) for v in p) for p in line)
            # Half a microdegree per axis is <=0.08 m in NYC. Each separately
            # rounded endpoint may differ by that display precision only.
            close = lambda a, b: max(abs(a[i] - b[i]) for i in (0, 1)) <= .000000501
            assert close(origin_connector[0], o['coordinates'])
            assert origin_connector[-1] == line[0]
            assert store_connector[0] == line[-1]
            assert close(store_connector[-1], s['coordinates'])
            assert abs(route['minutes'] - route['distanceM'] / 80) <= .001
            assert route['distanceM'] + .1 >= route['directDistanceM']
            routes_checked += 1; vertices += len(line)
    expected_nearest = {(o['id'], group) for o in origins for group, nearest in o['nearest'].items()
                        if nearest.get('storeIndex') is not None}
    assert nearest_routes_seen == expected_nearest, 'Every finite exact baseline nearest requires matching lazy geometry'
    if atlas['meta'].get('schemaVersion', 0) >= 3:
        # Validate every emitted scenario against the authoritative model using
        # only shipped, lazy data; no raw downloads or trusted old reports.
        import subprocess
        report_dir = ROOT / 'docs/nyc/validation'
        report_dir.mkdir(parents=True, exist_ok=True)
        subprocess.run(['node', str(ROOT / 'scripts/validate_web_analysis.mjs'), '--root', str(root),
                        '--report', str(report_dir / 'model-invariance-validation.json')], check=True)
    return {'passed': True, 'tracts': len(tract_ids), 'origins': len(origins), 'stores': len(stores),
            'boroughCountyFips': sorted(borough_counties), 'routingCrs': atlas['meta']['routingCrs'],
            'rejectedNaiveApproachesChecked': rejected_count,
            'representedPopulation2020': sum(o['weight'] for o in origins), 'sparseOdPairsChecked': pair_count,
            'nearestSparseChecks': nearest_checks, 'lazyChunksChecked': len(chunks), 'exportedRoutesChecked': routes_checked,
            'exportedRouteVertices': vertices, 'atlasBytes': atlas_path.stat().st_size,
            'displayCoordinateToleranceDegrees': .000000501,
            'atlasGzipBytes': len(gzip.compress(atlas_path.read_bytes(), compresslevel=6)),
            'sourceOsmTimestamp': atlas['meta']['networkSource']['osmTimestamp'],
            'officialBuildingSourceUpdatedAt': building_source['sourceUpdatedAt'],
            'buildingSources': building_source['counts'],
            'sourceFileSha256': {Path(s['url']).name: s['sha256'] for s in source['sources']},
            'validationType': 'Serialized data, identifiers, units, route endpoints and asset completeness. Not field validation.'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--report', type=Path)
    args = parser.parse_args()
    report = check()
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False))
