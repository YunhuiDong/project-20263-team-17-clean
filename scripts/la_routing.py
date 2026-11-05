#!/usr/bin/env python3
"""Citywide OSM routing with audited endpoint approaches and sparse OD exports.

Inputs are official/cached public data prepared by build_la_data.py. Existing OSM
ways retain their topology (including legitimate tunnels/covered walkways).
Building and wall intersection checks apply to newly introduced access links.
No claim is made that a geometry-cleared approach is a surveyed public entrance.
"""
from __future__ import annotations

import argparse
import collections
import datetime as dt
import gzip
import hashlib
import heapq
import json
import math
import pickle
import time
from pathlib import Path

import networkx as nx
import numpy as np
import osmium
import requests
from pyproj import Transformer
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, mapping, shape
from shapely.ops import nearest_points, transform, unary_union

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/la'
OUT = ROOT / 'public/data/la'
PBF_URL = 'https://download.geofabrik.de/north-america/us/california/socal-latest.osm.pbf'
WALK_M_PER_MIN = 80.0
BUDGET = 30.0
XY = Transformer.from_crs(4326, 32611, always_xy=True).transform
LL = Transformer.from_crs(32611, 4326, always_xy=True).transform
BAD_ROADS = {'motorway', 'motorway_link', 'trunk', 'trunk_link', 'construction', 'proposed', 'raceway', 'bus_guideway'}
NO_ACCESS = {'no', 'private', 'military'}
ALLOW_FOOT = {'yes', 'designated', 'permissive', 'customers', 'destination'}
HARD_BARRIERS = {'wall', 'fence', 'retaining_wall', 'hedge', 'block', 'jersey_barrier'}


def log(*args):
    print(*args, flush=True)


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, separators=(',', ':'), ensure_ascii=False))


def permitted(tags):
    if tags.get('foot') in NO_ACCESS or tags.get('foot') == 'use_sidepath':
        return False
    return not (tags.get('access') in NO_ACCESS and tags.get('foot') not in ALLOW_FOOT)


def blocked_node(tags):
    if not permitted(tags):
        return True
    if tags.get('locked') == 'yes' and tags.get('foot') not in ALLOW_FOOT:
        return True
    return tags.get('barrier') in HARD_BARRIERS and tags.get('foot') not in ALLOW_FOOT


def is_signal(tags):
    return tags.get('highway') == 'traffic_signals' or tags.get('crossing') == 'traffic_signals' or tags.get('crossing:signals') == 'yes'


class Extract(osmium.SimpleHandler):
    def __init__(self, bounds):
        super().__init__()
        self.bounds = bounds
        self.roads = []
        self.coords = {}
        self.buildings = []
        self.walls = []
        self.node_tags = {}
        self.entrances = []
        self.count = 0

    def contains(self, x, y):
        w, s, e, n = self.bounds
        return w <= x <= e and s <= y <= n

    def node(self, node):
        if not node.location.valid() or not self.contains(node.location.lon, node.location.lat):
            return
        tags = dict(node.tags)
        if any(k in tags for k in ('barrier', 'access', 'foot', 'entrance', 'highway', 'crossing', 'crossing:signals', 'locked')):
            self.node_tags[node.id] = tags
        if tags.get('entrance') not in (None, 'no', 'exit', 'emergency') and permitted(tags) and tags.get('locked') != 'yes':
            self.entrances.append({'id': node.id, 'coordinates': [node.location.lon, node.location.lat], 'tags': tags})

    def way(self, way):
        tags = dict(way.tags)
        highway = tags.get('highway')
        building = tags.get('building') not in (None, 'no')
        wall = tags.get('barrier') in {'wall', 'fence', 'retaining_wall', 'hedge', 'city_wall'}
        road = highway and highway not in BAD_ROADS and tags.get('area') != 'yes' and permitted(tags)
        if not (road or building or wall):
            return
        try:
            coords = [(n.location.lon, n.location.lat) for n in way.nodes]
        except osmium.InvalidLocationError:
            return
        if not coords or not any(self.contains(*p) for p in coords):
            return
        if road:
            nodes = [n.ref for n in way.nodes]
            self.roads.append((way.id, nodes, tags))
            self.coords.update(zip(nodes, coords))
        if building and len(coords) >= 4 and coords[0] == coords[-1]:
            p = Polygon(coords)
            if p.is_valid and not p.is_empty:
                self.buildings.append((way.id, p))
        if wall and len(coords) >= 2:
            self.walls.append((way.id, LineString(coords)))
        self.count += 1
        if self.count % 100000 == 0:
            log('Extracted', self.count, 'selected ways,', len(self.buildings), 'buildings')


def source_manifest(pbf):
    sha = hashlib.sha256()
    with pbf.open('rb') as stream:
        for block in iter(lambda: stream.read(8 * 1024 * 1024), b''):
            sha.update(block)
    with osmium.io.Reader(str(pbf)) as reader:
        timestamp = reader.header().get('osmosis_replication_timestamp') or reader.header().get('timestamp')
    downloaded = dt.datetime.fromtimestamp(pbf.stat().st_mtime, dt.timezone.utc).isoformat()
    return {'name': 'OpenStreetMap Southern California extract', 'url': PBF_URL,
            'attribution': '© OpenStreetMap contributors; Geofabrik GmbH extract',
            'license': 'ODbL 1.0', 'bytes': pbf.stat().st_size, 'sha256': sha.hexdigest(),
            'downloadedAt': downloaded, 'osmTimestamp': timestamp,
            'scope': 'All mapped highways, closed building ways, node access/barrier/entrance tags and linear walls in City of Los Angeles plus 3 km bounding buffer. Multipolygon building relations are not reconstructed.'}


def prepare_network(base, refresh=False):
    RAW.mkdir(parents=True, exist_ok=True)
    pbf = RAW / 'socal-latest.osm.pbf'
    if refresh or not pbf.exists():
        response = requests.get(PBF_URL, stream=True, timeout=(30, 180))
        response.raise_for_status()
        with pbf.with_suffix('.part').open('wb') as stream:
            for chunk in response.iter_content(1024 * 1024):
                stream.write(chunk)
        pbf.with_suffix('.part').rename(pbf)
    city = shape(base['boundary']['geometry'])
    bounds = transform(LL, transform(XY, city).buffer(3000)).bounds
    cache = RAW / 'routing_extract_v2.pkl.gz'
    manifest_path = RAW / 'network_source.json'
    source = source_manifest(pbf)
    binding_path = RAW / 'routing_extract_v2.inputs.json'
    expected_binding = {'sha256': source['sha256'], 'bounds': list(bounds), 'extractSchema': 2}
    previous_source = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    previous_binding = json.loads(binding_path.read_text()) if binding_path.exists() else None
    # An older locally generated cache can be bound only when its recorded source
    # hash matches the actual PBF. Fresh clones have no ignored normalized cache.
    matches = previous_binding == expected_binding if previous_binding else previous_source.get('sha256') == source['sha256']
    if cache.exists() and (refresh or not matches):
        log('Invalidating normalized cache after source/bounds change')
        cache.unlink()
    if cache.exists():
        log('Loading normalized OSM cache')
        with gzip.open(cache, 'rb') as stream:
            data = pickle.load(stream)
    else:
        log('Streaming full Southern California PBF; study bounds', bounds)
        handler = Extract(bounds)
        # Keep location indexing in C++, then pass only relevant tagged entities
        # into Python. Calling a Python node callback for every untagged SoCal
        # vertex is needlessly expensive.
        locations = osmium.NodeLocationsForWays(osmium.index.create_map('flex_mem'))
        locations.ignore_errors()
        tag_filter = osmium.filter.KeyFilter('highway', 'building', 'barrier', 'access', 'foot', 'entrance', 'crossing', 'crossing:signals', 'locked')
        with osmium.io.Reader(str(pbf), osmium.osm.NODE | osmium.osm.WAY) as reader:
            osmium.apply(reader, locations, tag_filter, handler)
        del locations
        data = {'roads': handler.roads, 'coords': handler.coords, 'buildings': handler.buildings,
                'walls': handler.walls, 'node_tags': handler.node_tags, 'entrances': handler.entrances}
        log('Caching', len(data['roads']), 'roads,', len(data['buildings']), 'building polygons')
        partial_cache = cache.with_suffix('.part')
        with gzip.open(partial_cache, 'wb', compresslevel=2) as stream:
            pickle.dump(data, stream, protocol=5)
        partial_cache.replace(cache)
    write_json(manifest_path, source)
    write_json(binding_path, expected_binding)
    blocked = {n for n, tags in data['node_tags'].items() if blocked_node(tags)}
    ids = [n for n in data['coords'] if n not in blocked]
    index = {v: i for i, v in enumerate(ids)}
    ll = np.array([data['coords'][v] for v in ids], dtype=np.float64)
    px, py = XY(ll[:, 0], ll[:, 1])
    xy = np.column_stack((px, py))
    rows = []; cols = []; lengths = []
    for road_id, nodes, tags in data['roads']:
        oneway = tags.get('oneway:foot', 'no')
        for oa, ob in zip(nodes, nodes[1:]):
            a = index.get(oa); b = index.get(ob)
            if a is None or b is None or a == b:
                continue
            length = max(0.01, math.hypot(xy[a, 0] - xy[b, 0], xy[a, 1] - xy[b, 1]))
            if oneway != '-1':
                rows.append(a); cols.append(b); lengths.append(length)
            if oneway not in {'yes', '1', 'true'}:
                rows.append(b); cols.append(a); lengths.append(length)
    # Duplicate OSM ways may describe the same edge. Their distances are equal,
    # so collapse to the minimum rather than scipy's default duplicate summing.
    order = np.lexsort((np.array(lengths), np.array(cols), np.array(rows)))
    r = np.asarray(rows, dtype=np.int32)[order]; c = np.asarray(cols, dtype=np.int32)[order]
    w = np.asarray(lengths, dtype=np.float64)[order]
    unique = np.r_[True, (r[1:] != r[:-1]) | (c[1:] != c[:-1])]
    matrix = coo_matrix((w[unique], (r[unique], c[unique])), shape=(len(ids), len(ids))).tocsr()
    reverse = matrix.transpose().tocsr()
    signals = np.array([int(is_signal(data['node_tags'].get(v, {}))) for v in ids], dtype=np.int16)
    log('Graph:', len(ids), 'nodes,', matrix.nnz, 'directed edges;', len(blocked), 'blocked tagged nodes')
    return {'graph': matrix, 'reverse': reverse, 'll': ll, 'xy': xy, 'ids': ids, 'index': index, 'signals': signals,
            'tree': cKDTree(xy), 'buildings': data['buildings'], 'walls': data['walls'],
            'entrances': data['entrances'], 'blockedNodeCount': len(blocked),
            'blockedPoints': [data['coords'][node] for node in blocked if node in data['coords']],
            'source': source, 'bounds': bounds}



class AccessResolver:
    def __init__(self, network):
        self.net = network
        self.geoms = [p for _, p in network['buildings']]
        self.wall_geoms = [p for _, p in network['walls']]
        self.building_tree = STRtree(self.geoms)
        self.wall_tree = STRtree(self.wall_geoms) if self.wall_geoms else None
        self.entrance_points = [Point(e['coordinates']) for e in network['entrances']]
        self.entrance_tree = STRtree(self.entrance_points) if self.entrance_points else None
        self.blocked_points = [Point(p).buffer(1e-5) for p in network.get('blockedPoints', [])]
        self.blocked_tree = STRtree(self.blocked_points) if self.blocked_points else None
        self.audit = collections.Counter()

    def clear(self, start, finish):
        line = LineString((start, finish))
        if line.length < 1e-12:
            return True
        # Positive-length intersection with a polygon interior is forbidden. Merely
        # touching its boundary at a door/access point is allowed.
        for i in self.building_tree.query(line):
            polygon = self.geoms[int(i)]
            inner = polygon.buffer(-1e-8)
            if not inner.is_empty and line.intersects(inner):
                return False
        if self.blocked_tree is not None and len(self.blocked_tree.query(line, predicate='intersects')):
            return False
        if self.wall_tree is not None:
            for i in self.wall_tree.query(line):
                wall = self.wall_geoms[int(i)]
                if line.crosses(wall) or line.overlaps(wall):
                    return False
        return True

    def candidates(self, point, limit=350, count=40):
        d, ids = self.net['tree'].query(XY(*point), k=count)
        for distance, node in zip(np.atleast_1d(d), np.atleast_1d(ids)):
            if distance > limit:
                continue
            node = int(node)
            candidate = self.net['ll'][node].tolist()
            if self.clear(point, candidate):
                yield float(distance), node

    def resolve(self, record, kind):
        original = list(record['coordinates'])
        point = Point(original)
        containing = [int(i) for i in self.building_tree.query(point) if self.geoms[int(i)].covers(point)]
        distance0, node0 = self.net['tree'].query(XY(*original))
        original_clear = self.clear(original, self.net['ll'][int(node0)].tolist())
        if not original_clear:
            self.audit['naiveConnectorConflicts'] += 1
        candidates = []
        # Prefer explicitly mapped, accessible entrance nodes belonging to the
        # containing footprint (or nearby when the POI is outside a footprint).
        if kind == 'store' and self.entrance_tree is not None:
            for i in self.entrance_tree.query(point.buffer(.0012)):
                entry = self.net['entrances'][int(i)]
                ep = self.entrance_points[int(i)]
                if containing:
                    if not any(self.geoms[j].buffer(1e-5).covers(ep) for j in containing):
                        continue
                elif point.distance(ep) > .00025:
                    continue
                for distance, node in self.candidates(entry['coordinates'], limit=200, count=16):
                    displacement = math.dist(XY(*entry['coordinates']), XY(*original))
                    candidates.append((distance + .05 * displacement, distance, node, list(entry['coordinates']), 'mapped-entrance', entry['id']))
                    break
        if not candidates and not containing:
            for distance, node in self.candidates(original):
                candidates.append((distance, distance, node, original, 'geometry-cleared-approach', None))
                break
        if not candidates and kind == 'store' and containing:
            # This is an inferred building-edge approach, explicitly NOT a verified
            # entrance. Never draw the POI-to-street line through the footprint.
            d, ids = self.net['tree'].query(XY(*original), k=50)
            for distance, node in zip(d, ids):
                if distance > 350:
                    continue
                node = int(node)
                np_ll = self.net['ll'][node].tolist()
                for j in containing:
                    edge_point = nearest_points(self.geoms[j].boundary, Point(np_ll))[0]
                    ep = [edge_point.x, edge_point.y]
                    if self.clear(ep, np_ll):
                        access = math.dist(XY(*ep), self.net['xy'][node])
                        candidates.append((access, access, node, ep, 'inferred-building-edge', None))
            if candidates:
                candidates.sort(key=lambda c: c[0])
        if not candidates and kind == 'origin' and distance0 <= 500:
            # Census internal points are population proxies, not front doors. When
            # an access line cannot be certified, sample a nearby mapped walking
            # node and disclose the relocation instead of introducing a shortcut.
            node = int(node0)
            candidates.append((0, 0, node, self.net['ll'][node].tolist(), 'relocated-network-proxy', None))
        if not candidates:
            self.audit['unresolved' + kind.title()] += 1
            return {**record, 'originalCoordinates': original, 'routingStatus': 'unresolved-access', 'node': None,
                    'connectorStatus': 'unresolved-access', 'connectorDistanceM': None, 'naiveConnectorDistanceM': round(float(distance0), 2),
                    'naiveConnectorConflict': not original_clear}
        _, distance, node, coordinates, status, entry_id = min(candidates, key=lambda c: c[0])
        shift = math.dist(XY(*coordinates), XY(*original))
        self.audit[status] += 1
        self.audit['resolved' + kind.title()] += 1
        return {**record, 'coordinates': [float(c) for c in coordinates], 'routingCoordinates': [float(c) for c in coordinates], 'originalCoordinates': original,
                'node': node, 'routingStatus': 'ok', 'connectorStatus': status, 'connectorDistanceM': round(distance, 3),
                'originShiftM': round(shift, 2), 'proxyShiftM': round(shift, 2), 'entranceOsmId': entry_id,
                'entranceAssociation': ('same-footprint' if containing else 'nearby-spatial') if entry_id else None, 'fieldVerifiedEntrance': False,
                'naiveConnectorDistanceM': round(float(distance0), 2), 'naiveConnectorConflict': not original_clear}


def reversed_csr(network, stores, group):
    reverse = network['reverse']; n = len(network['ll'])
    targets = {}
    for i, store in enumerate(stores):
        node = store.get('node')
        if store['group'] != group or node is None:
            continue
        offset = store['connectorDistanceM']
        previous = targets.get(node)
        if previous is None or offset < previous[1]:
            targets[node] = (i, offset)
    from scipy.sparse import bmat, csr_matrix
    row = csr_matrix(([max(.001, value[1]) for value in targets.values()],
                      ([0] * len(targets), list(targets))), shape=(1, n))
    matrix = bmat([[reverse, csr_matrix((n, 1))], [row, csr_matrix((1, 1))]], format='csr')
    distances, parents = dijkstra(matrix, indices=n, directed=True, return_predecessors=True)
    nearest = np.full(n, -1, dtype=np.int32)
    counts = np.zeros(n, dtype=np.int32)
    for node in np.argsort(distances[:n]):
        parent = int(parents[node])
        if parent == n:
            nearest[node] = targets[int(node)][0]
            counts[node] = network['signals'][node]
        elif parent >= 0:
            nearest[node] = nearest[parent]
            counts[node] = counts[parent] + network['signals'][node]
    return {'distance': distances[:n], 'parent': parents[:n], 'nearest': nearest, 'signalCount': counts}


def route_from_parents(origin, store, network, parents, store_index, distance, signals):
    node = origin['node']; target = store['node']; ids = [node]
    seen = {node}
    while node != target:
        node = int(parents[node]) if not isinstance(parents, dict) else parents.get(node, -1)
        if node < 0 or node >= len(network['ll']) or node in seen:
            raise RuntimeError('Invalid/cyclic route for ' + origin['id'] + ' to ' + store['id'])
        ids.append(node); seen.add(node)
    path = [[round(float(a), 7), round(float(b), 7)] for a, b in network['ll'][ids]]
    oc = [origin['coordinates'], path[0]]
    sc = [path[-1], store['coordinates']]
    direct = math.dist(XY(*origin['coordinates']), XY(*store['coordinates']))
    return {'originId': origin['id'], 'tractId': origin['tractId'], 'storeId': store['id'], 'storeIndex': store_index,
            'group': store['group'], 'networkPath': path, 'originConnector': oc, 'storeConnector': sc,
            'minutes': round(distance / WALK_M_PER_MIN, 3), 'distanceM': round(distance, 2),
            'directDistanceM': round(direct, 2), 'signalCount': int(signals),
            'originAccessStatus': origin['connectorStatus'], 'storeAccessStatus': store['connectorStatus'],
            'originShiftM': origin.get('originShiftM', 0), 'nodeIds': ids}


def nearest_summary(origin, stores, network, group_data):
    node = origin.get('node')
    if node is None:
        return {'status': 'unresolved-access', 'storeIndex': None, 'minutes': None}
    i = int(group_data['nearest'][node])
    if i < 0 or not math.isfinite(group_data['distance'][node]):
        return {'status': 'disconnected', 'storeIndex': None, 'minutes': None}
    store = stores[i]
    distance = float(group_data['distance'][node]) + origin['connectorDistanceM']
    direct = math.dist(XY(*origin['coordinates']), XY(*store['coordinates']))
    return {'status': 'ok' if distance <= BUDGET * WALK_M_PER_MIN else 'over-budget',
            'storeIndex': i, 'minutes': round(distance / WALK_M_PER_MIN, 3), 'distanceM': round(distance, 2),
            'directDistanceM': round(direct, 2), 'signalCount': int(group_data['signalCount'][node]),
            'storeAccessStatus': store['connectorStatus']}


def bounded_reverse(network, target, cutoff):
    distances, parents = dijkstra(network['reverse'], indices=target, directed=True,
                                  return_predecessors=True, limit=cutoff)
    return distances, parents


def details_context(routes, resolver, stores, max_buildings=48):
    candidates = set()
    for route in routes:
        # Geometry is computed against ALL available footprints. The browser
        # receives only a bounded illustrative subset near route endpoints.
        for p in (route['originConnector'][0], route['storeConnector'][-1]):
            candidates.update(int(i) for i in resolver.building_tree.query(Point(p).buffer(.00075)))
    candidates = sorted(candidates, key=lambda i: resolver.geoms[i].area, reverse=True)[:max_buildings]
    features = [{'type': 'Feature', 'properties': {'osmId': resolver.net['buildings'][i][0]},
                 'geometry': mapping(resolver.geoms[i])} for i in candidates]
    selected = {r['storeIndex'] for r in routes}
    entrances = [{'type': 'Feature', 'properties': {'storeId': stores[i]['id'], 'status': stores[i]['connectorStatus']},
                 'geometry': {'type': 'Point', 'coordinates': stores[i]['coordinates']}} for i in selected]
    for r in routes:
        r.pop('nodeIds', None)
    return {'routes': routes, 'buildings': {'type': 'FeatureCollection', 'features': features},
            'entrances': {'type': 'FeatureCollection', 'features': entrances},
            'meta': {'buildingDisplay': 'Bounded subset of mapped footprints near endpoints; all extracted footprints are used in approach checks.',
                     'timeModel': 'Length of legal shortest-distance route plus endpoint approaches, at 4.8 km/h. Signal waiting, if selected in the interface, is an explicitly hypothetical scenario.'}}


def build(base_path=None, refresh=False):
    start = time.time()
    base_path = base_path or OUT / 'base.json'
    base = json.loads(base_path.read_text())
    network = prepare_network(base, refresh=refresh)
    resolver = AccessResolver(network)
    log('Resolving', len(base['stores']), 'store and', len(base['origins']), 'origin approaches')
    stores = [resolver.resolve(s, 'store') for s in base['stores']]
    origins = [resolver.resolve(o, 'origin') for o in base['origins']]
    groups = {}
    for group in ('supermarket', 'convenience'):
        log('Exact multi-source nearest routing:', group)
        groups[group] = reversed_csr(network, stores, group)
    origin_nodes = collections.defaultdict(list)
    for o in origins:
        o['times'] = []
        o['nearest'] = {group: nearest_summary(o, stores, network, data) for group, data in groups.items()}
        o['routeUrl'] = f'data/la/tracts/{o["tractId"]}.json'
        if o['node'] is not None:
            origin_nodes[o['node']].append(o)
    # Nearest paths for every origin are split by tract, keeping startup small.
    tract_routes = collections.defaultdict(list)
    checked_paths = 0; checked_edges = 0; max_error = 0
    for origin in origins:
        for group, data in groups.items():
            summary = origin['nearest'][group]
            if summary.get('storeIndex') is None:
                continue
            i = summary['storeIndex']; store = stores[i]
            distance = float(data['distance'][origin['node']]) + origin['connectorDistanceM']
            route = route_from_parents(origin, store, network, data['parent'], i, distance, summary['signalCount'])
            measured = origin['connectorDistanceM'] + store['connectorDistanceM']
            for a, b in zip(route['nodeIds'], route['nodeIds'][1:]):
                measured += float(network['graph'][a, b]); checked_edges += 1
            max_error = max(max_error, abs(measured - distance)); checked_paths += 1
            tract_routes[origin['tractId']].append(route)
    all_tract_ids = {str(f['properties'].get('id', f['properties'].get('geoid'))) for f in base['tracts']['features']}
    for tract_id in sorted(all_tract_ids):
        write_json(OUT / 'tracts' / f'{tract_id}.json', details_context(tract_routes.get(tract_id, []), resolver, stores))
    # Store-specific searches are bounded to the maximum UI budget and do not
    # retain dense all-network parent matrices after exporting each destination.
    od_pairs = 0
    for i, store in enumerate(stores):
        store['routeUrl'] = f'data/la/routes/{store["id"]}.json'
        if store['node'] is None:
            write_json(OUT / 'routes' / f'{store["id"]}.json', details_context([], resolver, stores))
            continue
        cutoff = BUDGET * WALK_M_PER_MIN - store['connectorDistanceM']
        dists, parents = bounded_reverse(network, store['node'], cutoff)
        caught = []
        for node in np.flatnonzero(np.isfinite(dists)):
            distance = float(dists[node])
            for origin in origin_nodes.get(node, []):
                total = distance + origin['connectorDistanceM'] + store['connectorDistanceM']
                if total > BUDGET * WALK_M_PER_MIN:
                    continue
                count = int(network['signals'][node]); walk = node
                while walk != store['node']:
                    walk = int(parents[walk]); count += int(network['signals'][walk])
                direct_m = math.dist(XY(*origin['coordinates']), XY(*store['coordinates']))
                origin['times'].append([i, round(total / WALK_M_PER_MIN, 3), round(total, 2), count, round(direct_m, 2)])
                caught.append((origin, total, count)); od_pairs += 1
        # Deterministic, geographically ordered representative origins, at most20.
        caught.sort(key=lambda item: (item[0]['tractId'], item[0]['id']))
        selected = caught if len(caught) <= 20 else [caught[int(j)] for j in np.linspace(0, len(caught) - 1, 20)]
        routes = [route_from_parents(origin, store, network, parents, i, total, count) for origin, total, count in selected]
        write_json(OUT / 'routes' / f'{store["id"]}.json', details_context(routes, resolver, stores))
        if (i + 1) % 50 == 0:
            log('Bounded OD', i + 1, '/', len(stores), 'stores,', od_pairs, 'pairs')
    endpoint_failures = 0; nearest_od_checks = 0
    for record in origins + stores:
        if record['node'] is not None and not resolver.clear(record['coordinates'], network['ll'][record['node']].tolist()):
            endpoint_failures += 1
    for o in origins:
        for nearest in o['nearest'].values():
            if nearest.get('minutes') is not None and nearest['minutes'] <= BUDGET:
                found = next((p for p in o['times'] if p[0] == nearest['storeIndex']), None)
                if found is None or abs(found[1] - nearest['minutes']) > .002:
                    raise RuntimeError('Nearest/catchment disagreement for ' + o['id'])
                nearest_od_checks += 1
        o['times'].sort(key=lambda p: p[0])
        o.pop('node', None)
    for s in stores:
        s.pop('node', None)
    audit = dict(resolver.audit)
    audit.update({'passed': max_error < .01 and endpoint_failures == 0, 'endpointGeometryFailures': endpoint_failures, 'nearestSparseAgreementChecks': nearest_od_checks, 'nearestPathsChecked': checked_paths, 'pathEdgesChecked': checked_edges,
                  'maximumDistanceAccountingErrorM': round(max_error, 6), 'sparseOdPairs': od_pairs,
                  'buildingPolygons': len(network['buildings']), 'wallWays': len(network['walls']),
                  'mappedEntranceNodes': len(network['entrances']), 'blockedTaggedNodes': network['blockedNodeCount'],
                  'blockedPointApproachBuffers': len(network['blockedPoints']), 'blockedPointBufferDegrees': 1e-5,
                  'networkNodes': len(network['ll']), 'networkDirectedEdges': int(network['graph'].nnz),
                  'fieldValidation': False, 'elapsedSeconds': round(time.time() - start, 1)})
    base['stores'] = stores; base['origins'] = origins
    base['meta'].update({'city': 'City of Los Angeles, California', 'mode': 'Walking', 'speedKph': 4.8,
                        'maximumBudgetMinutes': BUDGET, 'sparseTimeColumns': ['storeIndex', 'minutes', 'distanceM', 'signalCount', 'directDistanceM'], 'timeModel': 'Legal shortest-distance route length, including geometry-cleared endpoint approaches, divided by 80 metres/minute.',
                        'signalScenario': 'Optional 0/15/30 seconds per mapped signal node along the chosen shortest-distance route; hypothetical, not observed, and not time-optimal rerouting.',
                        'network': audit, 'networkSource': network['source'],
                        'routingAssumptions': [
                            'Only available OSM closed building ways are checked. Completeness is not established and building multipolygon relations are not reconstructed.',
                            'Existing mapped roads/walkways preserve their topology; building tests apply to introduced endpoint approaches, not to legitimate mapped tunnels or covered paths. New links also avoid a conservative 0.00001-degree (about 1m) buffer around explicitly blocked road nodes.',
                            'Mapped entrances are preferred, but association with a SNAP retailer is inferred spatially and not field verified. Inferred building-edge approaches are explicitly unverified entrance hypotheses.',
                            'Census internal points are population-location proxies. A conflicting origin may be relocated to a nearby mapped walking node; shifts are reported.',
                            'Nearest baseline times are exact on the retained study graph and included destinations. Sparse alternatives/catchments are computed only up to30minutes.',
                            'Geometry and graph checks are computational validation, not observed walking-time or field validation.']})
    write_json(OUT / 'atlas.json', base)
    write_json(OUT / 'validation.json', audit)
    log('Built LA atlas', len(origins), 'origins,', len(stores), 'stores;', json.dumps(audit))
    return base


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--base', type=Path)
    parser.add_argument('--refresh-network', action='store_true', help='Download a new OSM snapshot and rebuild normalized geometry')
    args = parser.parse_args()
    build(args.base, refresh=args.refresh_network)
