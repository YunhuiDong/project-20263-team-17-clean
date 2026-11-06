#!/usr/bin/env python3
"""Cache the official NYC building/garage polygons for endpoint access checks.

This downloads public geographic features only. A footprint does not establish a
public entrance or current field passability. Skybridges, canopy footprints and
placeholder triangles are excluded using the publisher's feature codes.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import hashlib
import json
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/nyc/official-buildings'
METADATA = 'https://data.cityofnewyork.us/api/views/5zhs-2jue.json'
ENDPOINT = 'https://data.cityofnewyork.us/resource/5zhs-2jue'
WHERE = 'feature_code in (2100,5110)'
SELECT = 'the_geom,doitt_id,feature_code'
DOCUMENTATION = 'https://github.com/CityOfNewYork/nyc-geo-metadata/blob/main/Metadata/Metadata_BuildingFootprints.md'


def get(url, params=None):
    for attempt in range(4):
        try:
            response = requests.get(url, params=params, timeout=150,
                                    headers={'User-Agent': 'Foodprint-NYC-public-data-research/1.0'})
            response.raise_for_status()
            return response
        except requests.RequestException:
            if attempt == 3:
                raise
            time.sleep(2 ** attempt)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--page-size', type=int, default=20000)
    parser.add_argument('--workers', type=int, default=4)
    args = parser.parse_args()
    if not 1 <= args.page_size <= 50000 or not 1 <= args.workers <= 4:
        raise SystemExit('Use 1-50000 rows/page and 1-4 concurrent requests.')
    RAW.mkdir(parents=True, exist_ok=True)
    metadata = get(METADATA).json()
    count = int(get(ENDPOINT + '.json', {'$select': 'count(*) as n', '$where': WHERE}).json()[0]['n'])
    binding = {'dataset': '5zhs-2jue', 'rowsUpdatedAt': metadata.get('rowsUpdatedAt'),
               'where': WHERE, 'select': SELECT, 'order': 'doitt_id', 'pageSize': args.page_size,
               'expectedRecords': count}
    state_path = RAW / 'inputs.json'
    reusable = state_path.exists() and json.loads(state_path.read_text()) == binding
    state_path.write_text(json.dumps(binding, indent=2))
    (RAW / 'metadata.json').write_text(json.dumps(metadata, separators=(',', ':')))
    offsets = list(range(0, count, args.page_size))
    print(f'Official NYC building and garage records: {count}', flush=True)

    def page(offset):
        path = RAW / f'page-{offset:07d}.geojson'
        if not reusable or not path.exists():
            response = get(ENDPOINT + '.geojson', {'$select': SELECT, '$where': WHERE,
                                                  '$order': 'doitt_id', '$limit': args.page_size,
                                                  '$offset': offset})
            payload = response.content
            parsed = json.loads(payload)
            if len(parsed.get('features', [])) != min(args.page_size, count - offset):
                raise RuntimeError(f'Incomplete source page at offset {offset}')
            temporary = path.with_suffix('.part')
            temporary.write_bytes(payload)
            temporary.replace(path)
        payload = path.read_bytes()
        data = json.loads(payload)
        features = data.get('features', [])
        if len(features) != min(args.page_size, count - offset):
            raise RuntimeError(f'Cached page length mismatch at {offset}')
        ids = [str(f['properties']['doitt_id']) for f in features]
        usable = sum(bool(f.get('geometry') and f['geometry'].get('type') in ('Polygon', 'MultiPolygon')
                          and f['geometry'].get('coordinates')) for f in features)
        record = {'path': str(path.relative_to(ROOT)), 'records': len(features),
                  'usableGeometries': usable, 'bytes': len(payload),
                  'sha256': hashlib.sha256(payload).hexdigest(), 'offset': offset}
        print(f'Official building page {offset}: {len(features)} records', flush=True)
        return record, ids

    records, all_ids = [], set()
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        for record, ids in pool.map(page, offsets):
            if len(ids) != len(set(ids)) or any(identity in all_ids for identity in ids):
                raise RuntimeError('Duplicate building identifiers across paginated source.')
            all_ids.update(ids)
            records.append(record)
    after = get(METADATA).json()
    if after.get('rowsUpdatedAt') != metadata.get('rowsUpdatedAt'):
        raise RuntimeError('Source changed during pagination; rerun before routing.')
    manifest = {
        'name': 'NYC OTI Building Footprints - buildings and garages',
        'url': 'https://data.cityofnewyork.us/City-Government/BUILDING/5zhs-2jue',
        'endpoint': ENDPOINT, 'documentation': DOCUMENTATION,
        'terms': 'https://opendata.cityofnewyork.us/overview/#termsofuse',
        'fetchedAt': dt.datetime.now(dt.timezone.utc).isoformat(),
        'sourceUpdatedAt': dt.datetime.fromtimestamp(metadata['rowsUpdatedAt'], dt.timezone.utc).isoformat(),
        'binding': binding, 'crs': 'EPSG:4326',
        'includedFeatureCodes': {'2100': 'Building', '5110': 'Garage'},
        'excludedExamples': ['1003 placeholder', '2110 skybridge', '1006 cantilevered building', '1001 canopy'],
        'records': count, 'uniqueIds': len(all_ids),
        'usableGeometries': sum(r['usableGeometries'] for r in records),
        'pages': sorted(records, key=lambda r: r['offset']),
        'limitations': ['Building outline geometry does not establish public access or a surveyed door.',
                        'The publisher excludes some small and temporary structures.',
                        'The model retains legitimate mapped tunnels and covered ways.'],
    }
    if len(all_ids) != count:
        raise RuntimeError('Source count is not conserved.')
    (RAW / 'manifest.json').write_text(json.dumps(manifest, indent=2))
    print(json.dumps({k: v for k, v in manifest.items() if k not in ('pages', 'binding')}, indent=2), flush=True)


if __name__ == '__main__':
    main()
