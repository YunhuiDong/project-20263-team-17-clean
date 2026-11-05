"""Small semantic tests for LA routing, independent of downloaded city data."""
import sys
import unittest
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix
from scipy.spatial import cKDTree
from shapely.geometry import Polygon

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from la_routing import AccessResolver, XY, blocked_node, bounded_reverse, nearest_summary, reversed_csr


def network_for(points, buildings=(), entrances=()):
    ll = np.asarray(points, dtype=float)
    x, y = XY(ll[:, 0], ll[:, 1])
    xy = np.column_stack((x, y))
    return {'ll': ll, 'xy': xy, 'tree': cKDTree(xy), 'buildings': list(buildings),
            'walls': [], 'entrances': list(entrances), 'signals': np.zeros(len(points), dtype=np.int16)}


class RoutingTests(unittest.TestCase):
    def test_gate_permissions_are_not_blanket_blocked(self):
        self.assertFalse(blocked_node({'barrier': 'gate'}))
        self.assertTrue(blocked_node({'barrier': 'gate', 'locked': 'yes'}))
        self.assertTrue(blocked_node({'access': 'private'}))
        self.assertFalse(blocked_node({'access': 'private', 'foot': 'yes'}))

    def test_nearest_node_across_building_is_rejected(self):
        building = Polygon([(-118.4005, 33.9998), (-118.3999, 33.9998),
                            (-118.3999, 34.0002), (-118.4005, 34.0002)])
        points = [(-118.3998, 34), (-118.403, 34)]
        net = network_for(points, [(123, building)])
        # Resolver uses fixed k values, so provide enough harmless distant nodes.
        padded = points + [(-118.41 - i * .001, 34) for i in range(50)]
        net = network_for(padded, [(123, building)])
        result = AccessResolver(net).resolve({'id': 'o', 'coordinates': [-118.401, 34]}, 'origin')
        self.assertTrue(result['naiveConnectorConflict'])
        self.assertEqual(result['node'], 1)
        self.assertEqual(result['connectorStatus'], 'geometry-cleared-approach')
        self.assertGreater(result['connectorDistanceM'], result['naiveConnectorDistanceM'])

    def test_access_link_cannot_bypass_blocked_gate(self):
        points = [(-118.3998, 34), (-118.403, 34)] + [(-118.41 - i * .001, 34) for i in range(50)]
        net = network_for(points)
        net['blockedPoints'] = [(-118.4005, 34)]
        result = AccessResolver(net).resolve({'id': 'o', 'coordinates': [-118.401, 34]}, 'origin')
        self.assertTrue(result['naiveConnectorConflict'])
        self.assertEqual(result['node'], 1)

    def test_mapped_entrance_replaces_building_interior_poi(self):
        building = Polygon([(-118.4005, 33.9998), (-118.3995, 33.9998),
                            (-118.3995, 34.0002), (-118.4005, 34.0002)])
        points = [(-118.401, 34)] + [(-118.41 - i * .001, 34) for i in range(50)]
        entrance = {'id': 456, 'coordinates': [-118.4005, 34], 'tags': {'entrance': 'main'}}
        resolver = AccessResolver(network_for(points, [(123, building)], [entrance]))
        result = resolver.resolve({'id': 's', 'coordinates': [-118.4, 34]}, 'store')
        self.assertEqual(result['connectorStatus'], 'mapped-entrance')
        self.assertEqual(result['entranceOsmId'], 456)
        self.assertEqual(result['coordinates'], entrance['coordinates'])
        self.assertTrue(resolver.clear(result['coordinates'], points[result['node']]))

    def test_exact_nearest_includes_store_approach_distance(self):
        net = network_for([(-118.4, 34), (-118.399, 34), (-118.398, 34), (-118.397, 34)])
        net['graph'] = csr_matrix(([100., 110.], ([0, 0], [1, 2])), shape=(4, 4))
        net['reverse'] = net['graph'].transpose().tocsr()
        stores = [{'id': 'a', 'group': 'supermarket', 'node': 1, 'connectorDistanceM': 100.,
                   'coordinates': [-118.399, 34], 'connectorStatus': 'geometry-cleared-approach'},
                  {'id': 'b', 'group': 'supermarket', 'node': 2, 'connectorDistanceM': 0.,
                   'coordinates': [-118.398, 34], 'connectorStatus': 'mapped-entrance'}]
        data = reversed_csr(net, stores, 'supermarket')
        self.assertEqual(data['nearest'][0], 1)
        self.assertAlmostEqual(data['distance'][0], 110.001)

    def test_bounded_search_does_not_imply_disconnection(self):
        net = network_for([(-118.4, 34), (-118.399, 34), (-118.398, 34), (-118.397, 34)])
        net['graph'] = csr_matrix(([1500., 1500.], ([0, 1], [1, 2])), shape=(4, 4))
        net['reverse'] = net['graph'].transpose().tocsr()
        stores = [{'id': 'a', 'group': 'supermarket', 'node': 2, 'connectorDistanceM': 0.,
                   'coordinates': [-118.398, 34], 'connectorStatus': 'mapped-entrance'}]
        bounded, _ = bounded_reverse(net, 2, 2400)
        self.assertFalse(np.isfinite(bounded[0]))
        exact = reversed_csr(net, stores, 'supermarket')
        origin = {'node': 0, 'connectorDistanceM': 0., 'coordinates': [-118.4, 34]}
        self.assertEqual(nearest_summary(origin, stores, net, exact)['status'], 'over-budget')
        origin['node'] = 3
        self.assertEqual(nearest_summary(origin, stores, net, exact)['status'], 'disconnected')


if __name__ == '__main__':
    unittest.main()
