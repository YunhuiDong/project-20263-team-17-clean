"""Opt-in source integration checks after fetching the ignored NYC inputs."""
import hashlib
import json
import math
import os
import unittest
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / 'data/raw/nyc'
OUT = ROOT / 'data-cache/nyc/full-export'


class NYCSources(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if os.environ.get('FOODPRINT_VALIDATE_RAW') != '1':
            raise unittest.SkipTest('Fetch raw sources, then set FOODPRINT_VALIDATE_RAW=1 for source integration checks')
        global Point, shape, prep
        from shapely.geometry import Point, shape
        from shapely.prepared import prep
        cls.base = json.loads((OUT/'base.json').read_text())
        cls.city = json.loads((RAW/'city.geojson').read_text())['features'][0]
        cls.blocks = {f['attributes']['GEOID']: f['attributes'] for f in json.loads((RAW/'populated_blocks.json').read_text())['features']}
        cls.tracts = {f['properties']['GEOID']: f for f in json.loads((RAW/'census_tracts.geojson').read_text())['features']}

    def test_all_five_boroughs_and_all_canonical_tracts_retained(self):
        actual = {f['id'] for f in self.base['tracts']['features']}
        self.assertEqual(actual, set(self.tracts))
        self.assertEqual({t[2:5] for t in actual}, {'005', '047', '061', '081', '085'})

    def test_population_matches_city_every_tract_and_all_positive_blocks(self):
        block_pop = Counter()
        block_count = Counter()
        for bid, block in self.blocks.items():
            self.assertIn(bid[:11], self.tracts)
            self.assertGreater(block['POP100'], 0)
            block_pop[bid[:11]] += int(block['POP100'])
            block_count[bid[:11]] += 1
        origin_pop, origin_count = Counter(), Counter()
        for origin in self.base['origins']:
            self.assertIsInstance(origin['weight'], int)
            self.assertGreater(origin['weight'], 0)
            origin_pop[origin['tractId']] += origin['weight']
            origin_count[origin['tractId']] += origin['blockCount']
        self.assertEqual(sum(origin_pop.values()), int(self.city['properties']['POP100']))
        for feature in self.base['tracts']['features']:
            tid, p = feature['id'], feature['properties']
            self.assertEqual(block_pop[tid], int(self.tracts[tid]['properties']['POP100']))
            self.assertEqual(origin_pop[tid], block_pop[tid])
            self.assertEqual(origin_count[tid], block_count[tid])
            self.assertEqual(p['representedPopulation'], block_pop[tid])

    def test_actual_populated_block_internal_points_not_synthetic_centroids(self):
        city = prep(shape(self.city['geometry']))
        tract_geometries = {tid: prep(shape(f['geometry'])) for tid, f in self.tracts.items()}
        counts, ids = Counter(), set()
        for origin in self.base['origins']:
            self.assertNotIn(origin['id'], ids)
            ids.add(origin['id'])
            block = self.blocks[origin['representativeBlock']]
            self.assertEqual(origin['representativeBlock'][:11], origin['tractId'])
            self.assertEqual(origin['coordinates'], [float(block['INTPTLON']), float(block['INTPTLAT'])])
            self.assertTrue(all(math.isfinite(v) for v in origin['coordinates']))
            point = Point(origin['coordinates'])
            self.assertTrue(city.covers(point))
            self.assertTrue(tract_geometries[origin['tractId']].covers(point))
            counts[origin['tractId']] += 1
        self.assertTrue(all(1 <= value <= 5 for value in counts.values()))

    def test_store_groups_spatial_buffer_and_stable_index_order(self):
        from pyproj import Transformer
        from shapely.ops import transform
        project = Transformer.from_crs(4326, 32618, always_xy=True).transform
        buffer = transform(project, shape(self.city['geometry'])).buffer(3000)
        groups = {'Supermarket': 'supermarket', 'Super Store': 'supermarket', 'Convenience Store': 'convenience'}
        stores = self.base['stores']
        self.assertEqual(stores, sorted(stores, key=lambda s: (not s['insideCity'], s['group'], s['name'], s['id'])))
        self.assertEqual(len({s['id'] for s in stores}), len(stores))
        for store in stores:
            self.assertEqual(store['group'], groups[store['type']])
            self.assertTrue(buffer.buffer(.02).covers(transform(project, Point(store['coordinates']))))

    def test_raw_cache_hashes_match_recorded_source_manifest(self):
        manifest = json.loads((OUT/'source-manifest.json').read_text())
        for item in manifest['files']:
            self.assertEqual(hashlib.sha256((RAW/item['cacheFile']).read_bytes()).hexdigest(), item['sha256'])
            self.assertTrue(item['retrievedAt'])
            self.assertTrue(item['sourceUrl'].startswith('https://'))


if __name__ == '__main__':
    unittest.main()
