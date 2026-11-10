"""Descriptive checks on frozen model outputs, not causal or field validation."""
from collections import defaultdict
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
path = ROOT / 'data-cache/nyc/full-export/atlas.json'
raw = path.read_bytes()
atlas = json.loads(raw)
if atlas.get('meta', {}).get('schemaVersion', 0) >= 3 or not atlas.get('origins'):
    raise SystemExit('Sensitivity audit requires the full local routing analysis, not the web overview. Rebuild data-cache/nyc/full-export first.')
bins = defaultdict(list)
for o in atlas['origins']:
    shift = o.get('proxyShiftM', 0)
    group = 'unchanged' if shift == 0 else 'shift_0_to_50m' if shift <= 50 else 'shift_50_to_100m' if shift <= 100 else 'shift_over_100m'
    bins[group].append(o)
rows = []
for label, origins in bins.items():
    weight = sum(o['weight'] for o in origins)
    for group in ('supermarket', 'convenience'):
        for budget in (5, 10, 15, 20, 25, 30):
            reached = direct_pass_network_fail = unknown = 0
            for o in origins:
                nearest = o['nearest'][group]
                t = nearest.get('minutes')
                if t is None:
                    unknown += o['weight']
                    continue
                reached += o['weight'] if t <= budget else 0
                # Fixed, identical modeled destination: not geometric-nearest store.
                direct = nearest['directDistanceM'] / 80
                direct_pass_network_fail += o['weight'] if direct <= budget < t else 0
            rows.append({'shiftGroup': label, 'retailerGroup': group, 'budgetMinutes': budget,
                         'origins': len(origins), 'populationWeight': weight,
                         'reachedWeight': reached, 'coverage': reached / weight if weight else None,
                         'withoutFiniteNearestWeight': unknown,
                         'sameStoreDirectPassNetworkFailWeight': direct_pass_network_fail})
report = {'atlasSha256': hashlib.sha256(raw).hexdigest(), 'baselineWaitSeconds': 0,
          'totalWeight': sum(o['weight'] for o in atlas['origins']), 'rows': rows,
          'limits': ['Shift groups also differ geographically; group differences do not estimate the causal effect of relocating a point.',
                     'No alternative origin placement or endpoint routing has been recomputed.',
                     'Direct and network refer to the same network-selected destination, not independently selected geometric-nearest and network-nearest shops.',
                     'Missing finite estimates remain in denominators; this diagnostic is not field calibration.']}
output = ROOT / 'data-cache/nyc/full-export/method-sensitivity.json'
output.write_text(json.dumps(report, indent=2), encoding='utf-8')
print(json.dumps({'output': str(output), 'rows': len(rows), 'totalWeight': report['totalWeight'], 'atlasSha256': report['atlasSha256']}))
