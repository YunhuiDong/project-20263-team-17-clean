"""Verify display-path availability against all serialized bounded OD scenarios.

Paths remain representative samples, not an exhaustive rendering of the OD set.
For each destination with any reachable origin, at least one cached route must
survive the same budget and signal-wait filter used by the application.
"""
from collections import defaultdict
import hashlib
import json
from pathlib import Path
from validate_nyc_exports import load_origins, decode_detail

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'public/data/nyc'


def audit():
    raw = (DATA / 'atlas.json').read_bytes()
    atlas = json.loads(raw)
    minimum_od = defaultdict(lambda: float('inf'))
    for origin in load_origins(DATA, atlas):
        for store_index, minutes, _, signals, _ in origin['times']:
            for wait in (0, 15, 30):
                key = (store_index, wait)
                minimum_od[key] = min(minimum_od[key], minutes + signals * wait / 60)
    counts = defaultdict(lambda: {'destinationsWithReachableOrigins': 0,
                                  'destinationsMissingDisplayedPath': 0})
    missing = []
    for index, store in enumerate(atlas['stores']):
        chunk = decode_detail(json.loads((DATA / 'routes' / f"{store['id']}.json").read_text(encoding='utf-8')))
        for wait in (0, 15, 30):
            minimum_cached = min((r['minutes'] + r['signalCount'] * wait / 60
                                  for r in chunk['routes']), default=float('inf'))
            for budget in (5, 10, 15, 20, 25, 30):
                key = f'{budget}min_{wait}s'
                if minimum_od[index, wait] <= budget:
                    counts[key]['destinationsWithReachableOrigins'] += 1
                    if minimum_cached > budget:
                        counts[key]['destinationsMissingDisplayedPath'] += 1
                        missing.append({'storeId': store['id'], 'scenario': key})
    report = {'passed': not missing, 'atlasSha256': hashlib.sha256(raw).hexdigest(),
              'storesChecked': len(atlas['stores']), 'scenariosChecked': 18,
              'scenarios': dict(counts), 'missing': missing,
              'scope': 'Display sample availability only; geometry and OD consistency are checked separately by validate_nyc_exports.py.'}
    report_path = ROOT / 'docs/nyc/validation/route-coverage-validation.json'
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(report, indent=2))
    if missing:
        raise SystemExit(1)


if __name__ == '__main__':
    audit()
