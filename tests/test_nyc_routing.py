"""Small semantic tests for NYC routing, independent of downloaded city data."""
import sys
import unittest
import hashlib
import json
import tempfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree
from shapely.geometry import Polygon, MultiPolygon, mapping

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from nyc_routing import AccessResolver, XY, blocked_node, bounded_reverse, nearest_summary, reversed_csr
from nyc_routing import Extract, LL, parse_poly
import nyc_routing


def network_for(points, buildings=(), entrances=()):
    ll = np.asarray(points, dtype=float)
    x, y = XY(ll[:, 0], ll[:, 1])
    xy = np.column_stack((x, y))
    return {'ll': ll, 'xy': xy, 'tree': cKDTree(xy), 'buildings': list(buildings),
            'walls': [], 'entrances': list(entrances), 'signals': np.zeros(len(points), dtype=np.int16)}


class RoutingTests(unittest.TestCase):
    def test_nyc_projection_is_correct_and_core_configuration_is_isolated(self):
        import routing_core
        p = (-73.985, 40.75)
        x, y = XY(*p)
        self.assertTrue(580000 < x < 590000)
        self.assertTrue(4510000 < y < 4513000)
        self.assertAlmostEqual(LL(x, y)[0], p[0], places=8)
        self.assertAlmostEqual(LL(x, y)[1], p[1], places=8)
        self.assertIs(nyc_routing.core.XY, XY)
        self.assertIsNone(routing_core.XY)
        self.assertIsNone(routing_core.OUT)

    def test_shared_core_builds_nyc_urls_and_preserves_city_metadata(self):
        points = [(-74.0, 40.7), (-73.999, 40.7)]
        network = network_for(points)
        network['graph'] = csr_matrix(([100.], ([0], [1])), shape=(2, 2))
        network['reverse'] = network['graph'].transpose().tocsr()
        network.update({'blockedNodeCount': 0, 'blockedPoints': [], 'source': {}})
        with tempfile.TemporaryDirectory() as folder:
            out = Path(folder)
            base_path = out / 'base.json'
            base_path.write_text(json.dumps({
                'meta': {'city': 'New York City, New York'},
                'tracts': {'features': [{'properties': {'id': '36061000100'}}]},
                'origins': [{'id': 'origin', 'tractId': '36061000100', 'coordinates': points[0]}],
                'stores': [{'id': 'store', 'group': 'supermarket', 'coordinates': points[1]}]}))
            with patch.multiple(nyc_routing.core, OUT=out,
                                prepare_network=lambda *args, **kwargs: network,
                                write_json=nyc_routing.original_write_json):
                result = nyc_routing.core.build(base_path)
            self.assertEqual(result['meta']['city'], 'New York City, New York')
            self.assertEqual(result['origins'][0]['routeUrl'], 'data/nyc/tracts/36061000100.json')
            self.assertEqual(result['stores'][0]['routeUrl'], 'data/nyc/routes/store.json')
            self.assertTrue(result['meta']['network']['passed'])
            self.assertTrue((out / 'tracts/36061000100.json').is_file())
            self.assertTrue((out / 'routes/store.json').is_file())
            self.assertEqual(len(result['origins'][0]['times']), 1)

    def test_source_polygon_holes_are_not_claimed_as_coverage(self):
        source = parse_poly('region\n1\n0 0\n4 0\n4 4\n0 4\n0 0\nEND\n!1\n1 1\n2 1\n2 2\n1 2\n1 1\nEND\nEND\n')
        self.assertAlmostEqual(source.area, 15)
        from shapely.geometry import Point
        self.assertFalse(source.covers(Point(1.5, 1.5)))
        self.assertTrue(source.covers(Point(3, 3)))

    def test_shared_state_osm_ways_are_not_duplicated(self):
        nodes = [SimpleNamespace(ref=i, location=SimpleNamespace(lon=x, lat=40.7))
                 for i, x in [(1, -74.01), (2, -74.00)]]
        way = SimpleNamespace(id=123, nodes=nodes, tags={'highway': 'footway'})
        handler = Extract((-75, 40, -73, 42))
        handler.way(way)
        handler.way(way)
        self.assertEqual(len(handler.roads), 1)
        self.assertEqual(handler.duplicate_way_count, 1)

    def test_official_multipolygons_replace_only_in_city_osm_footprints(self):
        city = Polygon([(-74.1, 40.6), (-73.9, 40.6), (-73.9, 40.8), (-74.1, 40.8)])
        inside = Polygon([(-74.01, 40.69), (-74.0, 40.69), (-74.0, 40.70), (-74.01, 40.70)])
        outside = Polygon([(-74.21, 40.69), (-74.20, 40.69), (-74.20, 40.70), (-74.21, 40.70)])
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder); raw = root / 'raw'; pages = raw / 'official-buildings'; pages.mkdir(parents=True)
            (raw / 'city.geojson').write_text(json.dumps({'type': 'FeatureCollection', 'features': [
                {'type': 'Feature', 'properties': {}, 'geometry': mapping(city)}]}))
            page = pages / 'page-0000000.geojson'
            page.write_text(json.dumps({'type': 'FeatureCollection', 'features': [
                {'type': 'Feature', 'properties': {'doitt_id': 123, 'feature_code': '2100'},
                 'geometry': mapping(MultiPolygon([inside]))}]}))
            manifest = {'name': 'NYC BUILDING', 'url': 'https://example.test', 'endpoint': 'https://example.test/data',
                'sourceUpdatedAt': '2026-11-05', 'fetchedAt': '2026-11-05', 'includedFeatureCodes': [2100, 5110],
                'binding': {'expectedRecords': 1, 'rowsUpdatedAt': 12345}, 'records': 1, 'uniqueIds': 1, 'usableGeometries': 1,
                'pages': [{'path': str(page.relative_to(root)), 'offset': 0,
                           'sha256': hashlib.sha256(page.read_bytes()).hexdigest()}]}
            (pages / 'manifest.json').write_text(json.dumps(manifest))
            network = {'buildings': [(11, inside), (22, outside)], 'source': {'sha256': 'a' * 64}}
            with patch.multiple(nyc_routing, ROOT=root, RAW=raw):
                result = nyc_routing.official_buildings(network, {})
                self.assertEqual([i for i, _ in result['buildings']], ['nyc-123', 22])
                self.assertEqual(result['buildings'][0][1].geom_type, 'MultiPolygon')
                self.assertEqual(result['buildingSources']['osmInCityBuildingWaysReplaced'], 1)
                # An elevated skybridge must not silently become a ground barrier.
                manifest['includedFeatureCodes'].append(2110)
                (pages / 'manifest.json').write_text(json.dumps(manifest))
                with self.assertRaisesRegex(RuntimeError, '2100 and5110'):
                    nyc_routing.official_buildings(network, {})

    def test_gate_permissions_are_not_blanket_blocked(self):
        self.assertFalse(blocked_node({'barrier': 'gate'}))
        self.assertTrue(blocked_node({'barrier': 'gate', 'locked': 'yes'}))
        self.assertTrue(blocked_node({'access': 'private'}))
        self.assertFalse(blocked_node({'access': 'private', 'foot': 'yes'}))

    def test_nearest_node_across_building_is_rejected(self):
        building = Polygon([(-74.0005, 40.6998), (-73.9999, 40.6998),
                            (-73.9999, 40.7002), (-74.0005, 40.7002)])
        points = [(-73.9998, 40.7), (-74.003, 40.7)]
        net = network_for(points, [(123, building)])
        # Resolver uses fixed k values, so provide enough harmless distant nodes.
        padded = points + [(-74.01 - i * .001, 40.7) for i in range(50)]
        net = network_for(padded, [(123, building)])
        resolver = AccessResolver(net)
        result = resolver.resolve({'id': 'o', 'coordinates': [-74.001, 40.7]}, 'origin')
        self.assertTrue(result['naiveConnectorConflict'])
        self.assertEqual(result['node'], 1)
        self.assertEqual(result['connectorStatus'], 'geometry-cleared-approach')
        self.assertGreater(result['connectorDistanceM'], result['naiveConnectorDistanceM'])
        self.assertEqual(result['naiveConnectorPath'], [[-74.001, 40.7], [-73.9998, 40.7]])
        self.assertEqual(result['naiveConnectorObstacles'], ['building-interior'])
        self.assertEqual(result['naiveConnectorRejectedReason'], 'available-obstacle-intersection')
        context = nyc_routing.details_context([{'originId': 'o', 'storeIndex': 0,
            'originConnector': [result['coordinates'], points[1]], 'storeConnector': [points[1], points[1]]}],
            resolver, [{'id': 's', 'coordinates': points[1], 'connectorStatus': 'geometry-cleared-approach'}], max_buildings=1)
        footprint = context['buildings']['features'][0]
        self.assertEqual(footprint['properties']['footprintId'], 123)
        self.assertTrue(footprint['properties']['intersectsRejectedApproach'])

    def test_access_link_cannot_bypass_blocked_gate(self):
        points = [(-73.9998, 40.7), (-74.003, 40.7)] + [(-74.01 - i * .001, 40.7) for i in range(50)]
        net = network_for(points)
        net['blockedPoints'] = [(-74.0005, 40.7)]
        result = AccessResolver(net).resolve({'id': 'o', 'coordinates': [-74.001, 40.7]}, 'origin')
        self.assertTrue(result['naiveConnectorConflict'])
        self.assertEqual(result['node'], 1)

    def test_mapped_entrance_replaces_building_interior_poi(self):
        building = Polygon([(-74.0005, 40.6998), (-73.9995, 40.6998),
                            (-73.9995, 40.7002), (-74.0005, 40.7002)])
        points = [(-74.001, 40.7)] + [(-74.01 - i * .001, 40.7) for i in range(50)]
        entrance = {'id': 456, 'coordinates': [-74.0005, 40.7], 'tags': {'entrance': 'main'}}
        resolver = AccessResolver(network_for(points, [(123, building)], [entrance]))
        result = resolver.resolve({'id': 's', 'coordinates': [-74.0, 40.7]}, 'store')
        self.assertEqual(result['connectorStatus'], 'mapped-entrance')
        self.assertEqual(result['entranceOsmId'], 456)
        self.assertEqual(result['coordinates'], entrance['coordinates'])
        self.assertTrue(resolver.clear(result['coordinates'], points[result['node']]))

    def test_exact_nearest_includes_store_approach_distance(self):
        net = network_for([(-74.0, 40.7), (-73.999, 40.7), (-73.998, 40.7), (-73.997, 40.7)])
        net['graph'] = csr_matrix(([100., 110.], ([0, 0], [1, 2])), shape=(4, 4))
        net['reverse'] = net['graph'].transpose().tocsr()
        stores = [{'id': 'a', 'group': 'supermarket', 'node': 1, 'connectorDistanceM': 100.,
                   'coordinates': [-73.999, 40.7], 'connectorStatus': 'geometry-cleared-approach'},
                  {'id': 'b', 'group': 'supermarket', 'node': 2, 'connectorDistanceM': 0.,
                   'coordinates': [-73.998, 40.7], 'connectorStatus': 'mapped-entrance'}]
        data = reversed_csr(net, stores, 'supermarket')
        self.assertEqual(data['nearest'][0], 1)
        self.assertAlmostEqual(data['distance'][0], 110.001)

    def test_bounded_search_does_not_imply_disconnection(self):
        net = network_for([(-74.0, 40.7), (-73.999, 40.7), (-73.998, 40.7), (-73.997, 40.7)])
        net['graph'] = csr_matrix(([1500., 1500.], ([0, 1], [1, 2])), shape=(4, 4))
        net['reverse'] = net['graph'].transpose().tocsr()
        stores = [{'id': 'a', 'group': 'supermarket', 'node': 2, 'connectorDistanceM': 0.,
                   'coordinates': [-73.998, 40.7], 'connectorStatus': 'mapped-entrance'}]
        bounded, _ = bounded_reverse(net, 2, 2400)
        self.assertFalse(np.isfinite(bounded[0]))
        exact = reversed_csr(net, stores, 'supermarket')
        origin = {'node': 0, 'connectorDistanceM': 0., 'coordinates': [-74.0, 40.7]}
        self.assertEqual(nearest_summary(origin, stores, net, exact)['status'], 'over-budget')
        origin['node'] = 3
        self.assertEqual(nearest_summary(origin, stores, net, exact)['status'], 'disconnected')


if __name__ == '__main__':
    unittest.main()
