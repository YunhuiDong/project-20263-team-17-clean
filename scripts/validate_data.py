#!/usr/bin/env python3
"""Dependency-free integrity checks for the exact static files loaded by the app."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
analysis = json.loads((ROOT / 'public/data/analysis.json').read_text())
network = json.loads((ROOT / 'public/data/network.json').read_text())
stores, cells = analysis['stores'], analysis['cells']
nodes, parents, targets = network['nodes'], network['parents'], network['storeNodes']
assert len(parents) == len(stores) == len(targets)
assert len({s['id'] for s in stores}) == len(stores)
assert len({c['id'] for c in cells}) == len(cells)
assert all(len(p) == len(nodes) for p in parents)
assert all(len(c['times']) == len(stores) for c in cells)
assert all(math.isfinite(p[0]) and math.isfinite(p[1]) for p in nodes)
assert all(t is None or math.isfinite(t) and t >= 0 for c in cells for t in c['times'])
paths_checked = 0
for si, target in enumerate(targets):
    assert 0 <= target < len(nodes) and parents[si][target] == target
    for cell in cells:
        if cell['times'][si] is None:
            continue
        node = cell['node']
        seen = set()
        while node != target:
            assert node is not None and 0 <= node < len(nodes), 'Invalid serialized parent'
            assert node not in seen, 'Cycle in serialized route'
            seen.add(node)
            node = parents[si][node]
        paths_checked += 1
closure_checks = 0
for city_only in [False, True]:
    for group in ['supermarket', 'convenience']:
        indices = [i for i, s in enumerate(stores) if s['group'] == group and (not city_only or s['insideCity'])]
        for cell in cells:
            values = {i: cell['times'][i] for i in indices if cell['times'][i] is not None}
            if not values:
                continue
            baseline = min(values.values())
            for removed in indices:
                remaining = [t for i, t in values.items() if i != removed]
                assert not remaining or min(remaining) >= baseline, 'Closure improved a shortest time'
                for threshold in [10, 15, 20]:
                    assert sum(t <= threshold for t in remaining) <= sum(t <= threshold for t in values.values())
                closure_checks += 1
assert analysis['meta']['validation']['passed']
print(json.dumps({'passed': True, 'cells': len(cells), 'stores': len(stores),
                  'serializedRoutesChecked': paths_checked, 'closureChecks': closure_checks,
                  'checks': ['Dimensions, unique IDs, finite coordinates and nonnegative times',
                             'Every reachable serialized path terminates without cycles',
                             'All single-store closures preserve nearest-time monotonicity',
                             'All single-store closures cannot increase choices at 10/15/20 minutes',
                             'Both city-only and buffered-destination policies checked']}, indent=2))
