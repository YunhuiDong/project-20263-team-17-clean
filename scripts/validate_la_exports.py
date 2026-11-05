#!/usr/bin/env python3
"""Validate shipped LA atlas and every lazy route chunk using only stdlib."""
from __future__ import annotations

import argparse
import gzip
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def check(root=None):
    root = root or ROOT / 'public/data/la'
    atlas_path = root / 'atlas.json'
    atlas = json.loads(atlas_path.read_text())
    stores = atlas['stores']; origins = atlas['origins']
    origin_ids = {o['id']: o for o in origins}
    store_ids = {s['id']: s for s in stores}
    assert len(origin_ids) == len(origins), 'Duplicate origin IDs'
    assert len(store_ids) == len(stores), 'Duplicate store IDs'
    tract_ids = {str(f['properties']['id']) for f in atlas['tracts']['features']}
    assert len(tract_ids) == len(atlas['tracts']['features']), 'Duplicate tract IDs'
    assert atlas['meta']['network']['passed'], 'Routing validation failed'
    pair_count = 0; nearest_checks = 0
    for o in origins:
        assert o['tractId'] in tract_ids
        assert isinstance(o['weight'], (int, float)) and math.isfinite(o['weight']) and o['weight'] > 0
        assert len(o['coordinates']) == 2
        assert (ROOT / 'public' / o['routeUrl']).exists(), o['routeUrl']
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
    assert all((ROOT / 'public' / s['routeUrl']).exists() for s in stores)
    chunks = list((root / 'tracts').glob('*.json')) + list((root / 'routes').glob('*.json'))
    assert len(chunks) == len(tract_ids) + len(stores)
    routes_checked = 0; vertices = 0
    for path in chunks:
        detail = json.loads(path.read_text())
        assert detail['buildings']['type'] == 'FeatureCollection'
        assert detail['entrances']['type'] == 'FeatureCollection'
        for route in detail['routes']:
            o = origin_ids[route['originId']]; s = stores[route['storeIndex']]
            assert s['id'] == route['storeId'] and s['group'] == route['group']
            assert o['tractId'] == route['tractId']
            if path.parent.name == 'tracts':
                assert path.stem == route['tractId']
            else:
                assert path.stem == route['storeId']
            line = route['networkPath']
            assert line and all(len(p) == 2 and all(math.isfinite(v) for v in p) for p in line)
            assert route['originConnector'][0] == o['coordinates']
            assert route['originConnector'][-1] == line[0]
            assert route['storeConnector'][0] == line[-1]
            assert route['storeConnector'][-1] == s['coordinates']
            assert abs(route['minutes'] - route['distanceM'] / 80) <= .001
            assert route['distanceM'] + .1 >= route['directDistanceM']
            routes_checked += 1; vertices += len(line)
    return {'passed': True, 'tracts': len(tract_ids), 'origins': len(origins), 'stores': len(stores),
            'representedPopulation2020': sum(o['weight'] for o in origins), 'sparseOdPairsChecked': pair_count,
            'nearestSparseChecks': nearest_checks, 'lazyChunksChecked': len(chunks), 'exportedRoutesChecked': routes_checked,
            'exportedRouteVertices': vertices, 'atlasBytes': atlas_path.stat().st_size,
            'atlasGzipBytes': len(gzip.compress(atlas_path.read_bytes(), compresslevel=6)),
            'sourceOsmTimestamp': atlas['meta']['networkSource']['osmTimestamp'],
            'validationType': 'Serialized data, identifiers, units, route endpoints and asset completeness. Not field validation.'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--report', type=Path)
    args = parser.parse_args()
    report = check()
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report, ensure_ascii=False))
