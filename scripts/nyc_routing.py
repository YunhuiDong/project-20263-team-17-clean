#!/usr/bin/env python3
"""Build the NYC atlas with the shared pedestrian-routing core.

A private core instance keeps geographic configuration local to this adapter.
New York AND New Jersey extracts are required: a New York-only graph truncates
the 3 km destination buffer west of the Hudson and around Staten Island.
"""
from __future__ import annotations

import argparse
import datetime as dt
import gzip
import hashlib
import importlib.util
import json
import math
import pickle
import subprocess
from pathlib import Path

import numpy as np
import osmium
import requests
from pyproj import Transformer
from scipy.sparse import coo_matrix
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Polygon, mapping, shape
from shapely.ops import transform, unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/nyc'
OUT = ROOT / 'data-cache/nyc/full-export'
BUILDING_COUNTS = {}
STATES = ('new-york', 'new-jersey')
URL_ROOT = 'https://download.geofabrik.de/north-america/us/'
XY = Transformer.from_crs(4326, 32618, always_xy=True).transform
LL = Transformer.from_crs(32618, 4326, always_xy=True).transform
spec = importlib.util.spec_from_file_location('_foodprint_nyc_core', ROOT / 'scripts/routing_core.py')
core = importlib.util.module_from_spec(spec)
spec.loader.exec_module(core)
core.OUT = OUT
core.ASSET_PREFIX = 'data/nyc'
core.XY = XY
WALK_M_PER_MIN = core.WALK_M_PER_MIN
BUDGET = core.BUDGET


def parse_poly(text):
    """Read an Osmosis .poly footprint, including holes and multiple rings."""
    rings = []; holes = []; current = None; negative = False
    for line in text.splitlines()[1:]:
        line = line.strip()
        if not line:
            continue
        if line == 'END':
            if current is not None:
                (holes if negative else rings).append(Polygon(current))
                current = None
            continue
        fields = line.split()
        if current is None:
            current = []; negative = line.startswith('!')
        elif len(fields) == 2:
            current.append((float(fields[0]), float(fields[1])))
    result = unary_union(rings)
    return result.difference(unary_union(holes)) if holes else result


class Extract(core.Extract):
    """Deduplicate entities shared by the two matching state snapshots."""
    def __init__(self, bounds):
        super().__init__(bounds)
        self.seen_ways = set()
        self.seen_entrances = set()
        self.duplicate_way_count = 0

    def node(self, node):
        before = len(self.entrances)
        super().node(node)
        if len(self.entrances) > before:
            if node.id in self.seen_entrances:
                self.entrances.pop()
            else:
                self.seen_entrances.add(node.id)

    def way(self, way):
        if way.id in self.seen_ways:
            self.duplicate_way_count += 1
            return
        before = self.count
        super().way(way)
        if self.count > before:
            self.seen_ways.add(way.id)


def download(url, path, refresh=False):
    if path.exists() and not refresh:
        return
    core.log('Downloading', url)
    response = requests.get(url, stream=True, timeout=(30, 180))
    response.raise_for_status()
    partial = path.with_suffix(path.suffix + '.part')
    with partial.open('wb') as stream:
        for chunk in response.iter_content(1024 * 1024):
            stream.write(chunk)
    partial.replace(path)


def file_manifest(state):
    path = RAW / f'{state}-latest.osm.pbf'
    sha = hashlib.sha256()
    with path.open('rb') as stream:
        for block in iter(lambda: stream.read(8 * 1024 * 1024), b''):
            sha.update(block)
    with osmium.io.Reader(str(path)) as reader:
        header = reader.header()
        timestamp = header.get('osmosis_replication_timestamp') or header.get('timestamp')
    return {'name': f'OpenStreetMap {state.replace("-", " ").title()} extract',
            'url': URL_ROOT + path.name, 'bytes': path.stat().st_size,
            'sha256': sha.hexdigest(), 'osmTimestamp': timestamp,
            'downloadedAt': dt.datetime.fromtimestamp(path.stat().st_mtime, dt.timezone.utc).isoformat()}


def study_boundary(base):
    # The shipped boundary is simplified for rendering. Query membership and
    # the required buffer use the original matching-vintage Census geometry.
    path = RAW / 'city.geojson'
    if not path.exists():
        raise RuntimeError('Run scripts/build_nyc_data.py first: unsimplified Census city boundary is required.')
    collection = json.loads(path.read_text(encoding='utf-8'))
    return unary_union([shape(feature['geometry']) for feature in collection['features']])


def official_buildings(network, base):
    """Use filtered NYC municipal multipolygons in-city, OSM outside the city.

    This requires a complete, source-frozen manifest. No silent partial-official
    fallback is permitted; canopy/skybridge/cantilever placeholders are excluded
    by the producer's feature-code filter, not treated as solid ground barriers.
    """
    manifest_path = RAW / 'official-buildings/manifest.json'
    if not manifest_path.exists():
        raise RuntimeError('Complete filtered official NYC BUILDING snapshot/manifest is required before routing.')
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    if set(map(int, manifest['includedFeatureCodes'])) != {2100, 5110}:
        raise RuntimeError('Official footprint snapshot must contain building/garage feature codes 2100 and5110 only.')
    expected = manifest['binding']['expectedRecords']
    if manifest['records'] != expected or manifest['uniqueIds'] != expected or manifest['usableGeometries'] != expected:
        raise RuntimeError('Official footprint manifest is incomplete or contains duplicate/unusable records.')
    city = study_boundary(base)
    boundary_hash = hashlib.sha256(city.wkb).hexdigest()
    binding = {'pages': [{'path': page['path'], 'sha256': page['sha256']} for page in manifest['pages']],
               'rowsUpdatedAt': manifest['binding']['rowsUpdatedAt'], 'boundarySha256': boundary_hash,
               'osmSha256': network['source']['sha256'], 'schema': 1}
    normalized = RAW / 'official_buildings_v1.pkl.gz'
    inputs = RAW / 'official_buildings_v1.inputs.json'
    previous = json.loads(inputs.read_text(encoding='utf-8')) if inputs.exists() else None
    # Hash every source page even on a cache hit, binding the actual local bytes.
    for page in manifest['pages']:
        path = ROOT / page['path']
        if hashlib.sha256(path.read_bytes()).hexdigest() != page['sha256']:
            raise RuntimeError('Official building page changed after the recorded source manifest: ' + page['path'])
    if normalized.exists() and previous == binding:
        core.log('Loading normalized official NYC footprints')
        with gzip.open(normalized, 'rb') as stream:
            merged, counts = pickle.load(stream)
    else:
        merged = []; repaired = 0
        for page in manifest['pages']:
            payload = json.loads((ROOT / page['path']).read_text(encoding='utf-8'))
            for feature in payload['features']:
                props = feature['properties']
                if int(props['feature_code']) not in {2100, 5110}:
                    raise RuntimeError('Unexpected non-ground building feature code')
                geometry = shape(feature['geometry'])
                if geometry.is_empty or geometry.geom_type not in {'Polygon', 'MultiPolygon'}:
                    raise RuntimeError('Unusable official building geometry')
                if not geometry.is_valid:
                    geometry = geometry.buffer(0)
                    repaired += 1
                    if geometry.is_empty or not geometry.is_valid:
                        raise RuntimeError('Official building geometry could not be repaired')
                merged.append(('nyc-' + str(props['doitt_id']), geometry))
            core.log('Loaded official building page', page['offset'], '/', expected)
        if len(merged) != expected:
            raise RuntimeError('Official building geometry count differs from frozen manifest')
        official_count = len(merged)
        prepared_city = prep(city)
        outside = [(i, geometry) for i, geometry in network['buildings'] if not prepared_city.covers(geometry.representative_point())]
        merged.extend(outside)
        counts = {'officialBuildingGarageFeatures': official_count, 'osmOutsideCityBuildingWays': len(outside),
                  'osmInCityBuildingWaysReplaced': len(network['buildings']) - len(outside),
                  'officialInvalidGeometriesRepaired': repaired}
        partial = normalized.with_suffix('.part')
        with gzip.open(partial, 'wb', compresslevel=2) as stream:
            pickle.dump((merged, counts), stream, protocol=5)
        partial.replace(normalized)
        original_write_json(inputs, binding)
    network['buildings'] = merged
    network['buildingSources'] = counts
    BUILDING_COUNTS.update(counts)
    network['source']['buildingFootprints'] = {
        'name': manifest['name'], 'url': manifest['url'], 'endpoint': manifest['endpoint'],
        'documentation': manifest.get('documentation'), 'terms': manifest.get('terms'),
        'sourceUpdatedAt': manifest['sourceUpdatedAt'], 'fetchedAt': manifest['fetchedAt'],
        'includedFeatureCodes': [2100, 5110], 'counts': counts,
        'snapshotSha256': hashlib.sha256(json.dumps(binding, sort_keys=True).encode()).hexdigest(),
        'method': 'Official NYC BUILDING polygons/multipolygons for buildings and garages replace OSM building ways inside the Census city boundary; OSM closed building ways remain outside NYC. Skybridges, canopies, cantilevers and placeholders are excluded. Existing mapped walking ways retain topology; footprint checks apply only to new endpoint approaches.'}
    core.log('Final obstacle footprints', len(merged), counts)
    return network


def final_source_metadata(source):
    source['scope'] = ('Mapped pedestrian-network ways, access/barrier nodes and walls from matching New York and New Jersey OSM extracts, '
        'retained within the bounding rectangle of the unsimplified Census NYC boundary plus 3 km. '
        'Building obstacles use official NYC BUILDING polygons and multipolygons for buildings/garages inside NYC, '
        'with closed OSM building ways as the outside-NYC supplement; outside-NYC OSM building multipolygon relations are not reconstructed.')
    source['coverageAudit']['sourceFootprintFiles'] = [
        {'url': URL_ROOT + f'{state}.poly',
         'sha256': hashlib.sha256((RAW / f'{state}.poly').read_bytes()).hexdigest()}
        for state in STATES]
    return source


def prepare_network(base, refresh=False):
    RAW.mkdir(parents=True, exist_ok=True)
    city = study_boundary(base)
    buffer = transform(LL, transform(XY, city).buffer(3000))
    bounds = buffer.bounds
    sources = []
    polygons = []
    for state in STATES:
        download(URL_ROOT + f'{state}-latest.osm.pbf', RAW / f'{state}-latest.osm.pbf', refresh)
        download(URL_ROOT + f'{state}.poly', RAW / f'{state}.poly', refresh)
        sources.append(file_manifest(state))
        polygons.append(parse_poly((RAW / f'{state}.poly').read_text(encoding='utf-8')))
    timestamps = {source['osmTimestamp'] for source in sources}
    if None in timestamps or '' in timestamps or len(timestamps) != 1:
        raise RuntimeError('NY and NJ must have matching, recorded OSM snapshot timestamps; refresh both extracts.')
    # State extracts are polygons, not just enclosing rectangles. Quantify any
    # uncovered buffer rather than assuming a provider's city label is enough.
    coverage = unary_union(polygons)
    missing = transform(XY, buffer.difference(coverage)).area
    if missing > 100:
        raise RuntimeError(f'Combined source footprints omit {missing:.1f} m² of the required city +3 km buffer.')
    source = {'name': 'OpenStreetMap New York + New Jersey extracts',
              'url': URL_ROOT, 'sources': sources,
              'attribution': '© OpenStreetMap contributors; Geofabrik GmbH extracts',
              'license': 'ODbL 1.0', 'bytes': sum(s['bytes'] for s in sources),
              'sha256': hashlib.sha256(''.join(s['sha256'] for s in sources).encode()).hexdigest(),
              'sha256Algorithm': 'SHA256 of concatenated New York then New Jersey per-file SHA256 hexadecimal strings; actual file hashes are recorded in sources.',
              'osmTimestamp': sources[0]['osmTimestamp'],
              'scope': 'NYC five boroughs plus 3 km buffer, including New Jersey adjacency; deduplicated matching state extracts. Closed OSM building ways only, not building multipolygon relations.',
              'coverageAudit': {'requiredBounds': list(bounds), 'uncoveredBufferAreaM2': round(missing, 3),
                                'sourceFootprints': [mapping(p) for p in polygons]}}
    cache = RAW / 'routing_extract_v1.pkl.gz'
    binding_path = RAW / 'routing_extract_v1.inputs.json'
    binding = {'sources': [{'sha256': s['sha256'], 'osmTimestamp': s['osmTimestamp']} for s in sources],
               'bounds': list(bounds), 'extractSchema': 1, 'crs': 'EPSG:32618'}
    previous = json.loads(binding_path.read_text(encoding='utf-8')) if binding_path.exists() else None
    if cache.exists() and (refresh or binding != previous):
        core.log('Invalidating NYC cache after source, bounds or schema change')
        cache.unlink()
    if cache.exists():
        core.log('Loading normalized NYC OSM cache')
        with gzip.open(cache, 'rb') as stream:
            data = pickle.load(stream)
    else:
        handler = Extract(bounds)
        for state in STATES:
            core.log('Streaming', state, 'PBF; study bounds', bounds)
            locations = osmium.NodeLocationsForWays(osmium.index.create_map('flex_mem'))
            locations.ignore_errors()
            tag_filter = osmium.filter.KeyFilter('highway', 'building', 'barrier', 'access', 'foot', 'entrance', 'crossing', 'crossing:signals', 'locked')
            with osmium.io.Reader(str(RAW / f'{state}-latest.osm.pbf'), osmium.osm.NODE | osmium.osm.WAY) as reader:
                osmium.apply(reader, locations, tag_filter, handler)
            del locations
        data = {name: getattr(handler, name) for name in ('roads', 'coords', 'buildings', 'walls', 'node_tags', 'entrances')}
        data['duplicateWaysSkipped'] = handler.duplicate_way_count
        core.log('Caching', len(data['roads']), 'roads,', len(data['buildings']), 'buildings; duplicates', data['duplicateWaysSkipped'])
        partial = cache.with_suffix('.part')
        with gzip.open(partial, 'wb', compresslevel=2) as stream:
            pickle.dump(data, stream, protocol=5)
        partial.replace(cache)
    source['duplicateWaysSkipped'] = data['duplicateWaysSkipped']
    core.write_json(RAW / 'network_source.json', source)
    core.write_json(binding_path, binding)
    blocked = {n for n, tags in data['node_tags'].items() if core.blocked_node(tags)}
    ids = [n for n in data['coords'] if n not in blocked]
    index = {v: i for i, v in enumerate(ids)}
    ll = np.array([data['coords'][v] for v in ids], dtype=np.float64)
    px, py = XY(ll[:, 0], ll[:, 1]); xy = np.column_stack((px, py))
    rows = []; cols = []; lengths = []
    for _, nodes, tags in data['roads']:
        oneway = tags.get('oneway:foot', 'no')
        for oa, ob in zip(nodes, nodes[1:]):
            a = index.get(oa); b = index.get(ob)
            if a is None or b is None or a == b:
                continue
            length = max(.01, math.hypot(xy[a, 0] - xy[b, 0], xy[a, 1] - xy[b, 1]))
            if oneway != '-1':
                rows.append(a); cols.append(b); lengths.append(length)
            if oneway not in {'yes', '1', 'true'}:
                rows.append(b); cols.append(a); lengths.append(length)
    order = np.lexsort((np.array(lengths), np.array(cols), np.array(rows)))
    r = np.asarray(rows, dtype=np.int32)[order]; c = np.asarray(cols, dtype=np.int32)[order]
    w = np.asarray(lengths, dtype=np.float64)[order]
    unique = np.r_[True, (r[1:] != r[:-1]) | (c[1:] != c[:-1])]
    matrix = coo_matrix((w[unique], (r[unique], c[unique])), shape=(len(ids), len(ids))).tocsr()
    signals = np.array([int(core.is_signal(data['node_tags'].get(v, {}))) for v in ids], dtype=np.int16)
    core.log('NYC graph:', len(ids), 'nodes,', matrix.nnz, 'directed edges')
    network = {'graph': matrix, 'reverse': matrix.transpose().tocsr(), 'll': ll, 'xy': xy,
            'ids': ids, 'index': index, 'signals': signals, 'tree': cKDTree(xy),
            'buildings': data['buildings'], 'walls': data['walls'], 'entrances': data['entrances'],
            'blockedNodeCount': len(blocked), 'blockedPoints': [data['coords'][n] for n in blocked if n in data['coords']],
            'source': source, 'bounds': bounds}
    network = official_buildings(network, base)
    final_source_metadata(network['source'])
    core.write_json(RAW / 'network_source.json', network['source'])
    return network


core.prepare_network = prepare_network
original_write_json = core.write_json


def write_json(path, value):
    if path == OUT / 'validation.json':
        value['buildingSources'] = dict(BUILDING_COUNTS)
    if path == OUT / 'atlas.json':
        value['meta'].update({'city': 'New York City, New York', 'routingCrs': 'EPSG:32618'})
        value['meta']['routingAssumptions'][0] = 'Official NYC BUILDING polygons and multipolygons for buildings and garages (feature codes 2100/5110) are used inside NYC; closed OSM building ways are retained outside NYC. Ground-barrier interpretation and coverage remain imperfect; no surveyed entrance completeness is claimed.'
        value['meta']['routingAssumptions'][4] = 'Nearest baseline times are exact on the retained study graph and included destinations. Sparse alternatives and catchments are computed only up to 30 base minutes.'
        value['meta']['network']['buildingSources'] = dict(BUILDING_COUNTS)
        official = value['meta']['networkSource']['buildingFootprints']
        value['meta']['sources'].append({'name': official['name'], 'url': official['url'],
            'owner': 'NYC Office of Technology and Innovation', 'updatedAt': official['sourceUpdatedAt'],
            'includedFeatureCodes': official['includedFeatureCodes'], 'terms': official.get('terms')})
    original_write_json(path, value)


core.write_json = write_json
original_details_context = core.details_context


def details_context(routes, resolver, stores, max_buildings=48):
    detail = original_details_context(routes, resolver, stores, max_buildings)
    for feature in detail['buildings']['features']:
        identifier = feature['properties'].pop('osmId')
        feature['properties'] = {'footprintId': identifier,
            'source': 'NYC BUILDING' if str(identifier).startswith('nyc-') else 'OpenStreetMap'}
    # A bounded display must still contain the actual tested obstacle when the
    # selected record has a rejected naive approach. Give these footprints
    # priority over illustrative nearby buildings; do not invent an obstacle.
    priority = {}
    for route in routes:
        records = [resolver.records.get(('origin', route['originId'])), stores[route['storeIndex']]]
        for record in records:
            if not record or not record.get('naiveConnectorPath'):
                continue
            line = LineString(record['naiveConnectorPath'])
            for index in resolver.building_tree.query(line):
                polygon = resolver.geoms[int(index)]
                inner = polygon.buffer(-1e-8)
                if not inner.is_empty and line.intersects(inner):
                    identifier = resolver.net['buildings'][int(index)][0]
                    priority[identifier] = {'type': 'Feature', 'properties': {
                        'footprintId': identifier, 'source': 'NYC BUILDING' if str(identifier).startswith('nyc-') else 'OpenStreetMap',
                        'intersectsRejectedApproach': True}, 'geometry': mapping(polygon)}
    other = [feature for feature in detail['buildings']['features'] if feature['properties']['footprintId'] not in priority]
    detail['buildings']['features'] = (list(priority.values()) + other)[:max_buildings]
    return detail


core.details_context = details_context
OriginalAccessResolver = core.AccessResolver


class AccessResolver(OriginalAccessResolver):
    """Retain the actual rejected approach for a truthful barrier comparison."""
    def __init__(self, network):
        super().__init__(network)
        self.records = {}

    def resolve(self, record, kind):
        result = super().resolve(record, kind)
        if result['naiveConnectorConflict']:
            _, node = self.net['tree'].query(XY(*record['coordinates']))
            path = [list(record['coordinates']), self.net['ll'][int(node)].tolist()]
            line = LineString(path)
            reasons = []
            for i in self.building_tree.query(line):
                inner = self.geoms[int(i)].buffer(-1e-8)
                if not inner.is_empty and line.intersects(inner):
                    reasons.append('building-interior'); break
            if self.blocked_tree is not None and len(self.blocked_tree.query(line, predicate='intersects')):
                reasons.append('blocked-node-buffer')
            if self.wall_tree is not None:
                for i in self.wall_tree.query(line):
                    wall = self.wall_geoms[int(i)]
                    if line.crosses(wall) or line.overlaps(wall):
                        reasons.append('wall-or-fence'); break
            result['naiveConnectorPath'] = path
            result['naiveConnectorRejectedReason'] = 'available-obstacle-intersection'
            result['naiveConnectorObstacles'] = reasons
        self.records[(kind, record['id'])] = result
        return result


core.AccessResolver = AccessResolver
blocked_node = core.blocked_node
bounded_reverse = core.bounded_reverse
nearest_summary = core.nearest_summary
reversed_csr = core.reversed_csr


def build(base_path=None, refresh=False):
    atlas = core.build(base_path or OUT / 'base.json', refresh=refresh)
    core.log('NYC atlas complete:', len(atlas['origins']), 'origins,', len(atlas['stores']), 'stores')
    subprocess.run(['node', str(ROOT / 'scripts/export_nyc_web.mjs'), '--input', str(OUT)], check=True, cwd=ROOT)
    return atlas


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', type=Path)
    parser.add_argument('--refresh-network', action='store_true')
    args = parser.parse_args()
    build(args.base, refresh=args.refresh_network)
