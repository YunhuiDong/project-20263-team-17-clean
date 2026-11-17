"""Serve building footprints and walking routes for a local Foodprint preview."""

import argparse
import functools
import json
import math
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

import numpy as np
from scipy.sparse.csgraph import dijkstra
from shapely import STRtree
from shapely.geometry import Point, box, mapping, shape
from shapely.ops import transform

import nyc_routing as nyc

NEARBY_BUILDING_METERS = 40


class BuildingRouter:
    def __init__(self):
        atlas_path = nyc.ROOT / 'public/data/nyc/atlas.json'
        atlas = json.loads(atlas_path.read_text(encoding='utf-8'))
        self.city = nyc.prep(nyc.study_boundary(atlas))
        tracts = atlas['tracts']['features']
        self.tract_ids = [str(feature['properties']['id']) for feature in tracts]
        self.tracts = STRtree([shape(feature['geometry']) for feature in tracts])
        self.network = nyc.prepare_network(atlas)
        self.access = nyc.OriginalAccessResolver(self.network)
        self.stores = [self.access.resolve(store, 'store') for store in atlas['stores']]

    def footprint(self, index):
        return {'type': 'Feature', 'id': int(index),
                'geometry': mapping(self.access.geoms[index]), 'properties': {}}

    def locate(self, longitude, latitude):
        point = Point(longitude, latitude)
        building = None
        distance = None
        anchor = point
        if self.city.covers(point):
            # Enclose the 40 m search in NYC, then measure to the footprint in metres.
            point_xy = Point(nyc.XY(longitude, latitude))
            search = box(longitude - .0006, latitude - .0006,
                         longitude + .0006, latitude + .0006)
            candidates = []
            for index in self.access.building_tree.query(search, predicate='intersects'):
                geometry = self.access.geoms[index]
                representative = geometry.representative_point()
                if not self.city.covers(representative):
                    continue
                gap = 0 if geometry.covers(point) else transform(nyc.XY, geometry).distance(point_xy)
                if gap <= NEARBY_BUILDING_METERS:
                    candidates.append((gap, geometry.area, int(index), representative))
            if candidates:
                distance, _, index, anchor = min(candidates)
                building = self.footprint(index)
        tract_indices = self.tracts.query(anchor, predicate='covered_by')
        tract_id = min((self.tract_ids[index] for index in tract_indices), default=None)
        return {'building': building, 'tractId': tract_id, 'anchor': [anchor.x, anchor.y],
                'nearby': distance is not None and distance > 0}

    def footprints(self, bounds):
        west, south, east, north = bounds
        if not (-75 < west < east < -72 and 39 < south < north < 42
                and east - west < .08 and north - south < .07):
            raise ValueError('Zoom in to load building footprints.')
        features = []
        for index in self.access.building_tree.query(box(*bounds), predicate='intersects'):
            geometry = self.access.geoms[index]
            if not self.city.covers(geometry.representative_point()):
                continue
            features.append(self.footprint(index))
        return {'type': 'FeatureCollection', 'features': features}

    @functools.lru_cache(maxsize=64)
    def routes(self, building, group, wait, excluded):
        if not 0 <= building < len(self.access.geoms):
            raise ValueError('Building footprint not found.')
        point = self.access.geoms[building].representative_point()
        if not self.city.covers(point):
            raise ValueError('Select a building inside New York City.')
        # Reuse the entrance/edge resolver used for building-interior retailer POIs.
        origin = self.access.resolve({'coordinates': [point.x, point.y]}, 'store')
        result = {'origin': origin.get('routingCoordinates'), 'status': origin['connectorStatus'], 'routes': []}
        if origin['node'] is None:
            return result
        graph = self.network['graph']
        distances, parents = dijkstra(graph, indices=origin['node'], return_predecessors=True)
        signal_counts = {origin['node']: int(self.network['signals'][origin['node']])}

        def count_signals(node):
            trail = []
            while node not in signal_counts:
                trail.append(node)
                node = int(parents[node])
            count = signal_counts[node]
            for step in reversed(trail):
                count += int(self.network['signals'][step])
                signal_counts[step] = count
            return count

        ranked = []
        for store in self.stores:
            node = store.get('node')
            if store['group'] != group or store['id'] == excluded or node is None or not np.isfinite(distances[node]):
                continue
            meters = float(distances[node]) + origin['connectorDistanceM'] + store['connectorDistanceM']
            signals = count_signals(node) if wait else 0
            minutes = meters / nyc.WALK_M_PER_MIN + signals * wait / 60
            ranked.append((minutes, store['id'], meters, store))
        for minutes, store_id, meters, store in sorted(ranked)[:3]:
            node = store['node']
            path = [node]
            while node != origin['node']:
                node = int(parents[node])
                path.append(node)
            locations = self.network['ll'][path[::-1]].round(7).tolist()
            result['routes'].append({'storeId': store_id, 'name': store['name'],
                                     'minutes': minutes, 'distanceM': round(meters, 1),
                                     'path': [origin['routingCoordinates'], *locations, store['routingCoordinates']]})
        return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8768)
    args = parser.parse_args()
    router = BuildingRouter()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            request = urlsplit(self.path)
            query = parse_qs(request.query)
            try:
                if request.path == '/api/buildings/footprints':
                    bounds = tuple(map(float, query.get('bounds', [''])[0].split(',')))
                    if len(bounds) != 4 or not all(math.isfinite(value) for value in bounds):
                        raise ValueError('Provide a valid viewport.')
                    result = router.footprints(bounds)
                elif request.path == '/api/buildings/locate':
                    longitude = float(query.get('lng', ['nan'])[0])
                    latitude = float(query.get('lat', ['nan'])[0])
                    if not (-180 <= longitude <= 180 and -90 <= latitude <= 90):
                        raise ValueError('Provide a valid map location.')
                    result = router.locate(longitude, latitude)
                elif request.path == '/api/buildings/routes':
                    building = int(query.get('building', ['-1'])[0])
                    group = query.get('group', [''])[0]
                    wait = int(query.get('wait', ['0'])[0])
                    if group not in ('supermarket', 'convenience') or wait not in (0, 15, 30):
                        raise ValueError('Choose a valid store group and signal wait.')
                    result = router.routes(building, group, wait, query.get('excluded', [''])[0])
                else:
                    self.send_error(404)
                    return
            except ValueError as error:
                self.respond(400, {'error': str(error)})
                return
            self.respond(200, result)

        def respond(self, status, value):
            payload = json.dumps(value, separators=(',', ':')).encode('utf-8')
            self.send_response(status)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(payload)))
            self.end_headers()
            try:
                self.wfile.write(payload)
            except (BrokenPipeError, ConnectionResetError):
                pass

    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        print(f'Building routing ready at http://127.0.0.1:{args.port}', flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
