#!/usr/bin/env python3
"""Bounded, cached comparison with Valhalla; this is not field validation.

Only public representative origins and public retailers are transmitted. The website
does not call this service. Run after building the NYC atlas. At most 12 requests are
made by default, spaced one second apart, respecting the public demo's fair use.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import random
import time
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
ENDPOINT = "https://valhalla1.openstreetmap.de/route"
ANALYSIS = ROOT / "data-cache/nyc/full-export"


def coordinate(obj):
    return obj.get("routingCoordinates") or obj.get("accessCoordinates") or obj.get("coordinates")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=12)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    if not 1 <= args.limit <= 24:
        raise SystemExit("Use 1--24 cases for a bounded public-service comparison.")
    atlas = json.loads((ANALYSIS / "atlas.json").read_text())
    if atlas.get("meta", {}).get("schemaVersion", 0) >= 3 or not atlas.get("origins"):
        raise SystemExit("Benchmark requires the full local routing analysis, not the web overview. Rebuild data-cache/nyc/full-export first.")
    output = ANALYSIS / "benchmark.json"
    cache = ROOT / "data/raw/nyc/benchmark"
    cache.mkdir(parents=True, exist_ok=True)
    candidates = []
    for origin in atlas["origins"]:
        for group, nearest in (origin.get("nearest") or {}).items():
            if not isinstance(nearest, dict) or nearest.get("storeIndex") is None:
                continue
            minutes = nearest.get("minutes", nearest.get("timeMinutes"))
            if minutes is None or not 2 <= minutes <= 25:
                continue
            store = atlas["stores"][nearest["storeIndex"]]
            candidates.append((origin, group, nearest, store))
    # First include both groups in every borough, then fill remaining deterministic
    # latitude strata. This checks borough coverage without selecting good matches.
    random.Random(554).shuffle(candidates)
    chosen, selected_pairs = [], set()
    for county in ['005', '047', '061', '081', '085']:
        for group in ['supermarket', 'convenience']:
            pool = [row for row in candidates if row[0]['tractId'][2:5] == county and row[1] == group]
            if pool and len(chosen) < args.limit:
                row = sorted(pool, key=lambda item: coordinate(item[0])[1])[len(pool)//2]
                chosen.append(row)
                selected_pairs.add((row[0]['id'], row[3]['id']))
    remainder = [row for row in candidates if (row[0]['id'], row[3]['id']) not in selected_pairs]
    remainder.sort(key=lambda row: coordinate(row[0])[1])
    extra = min(args.limit - len(chosen), len(remainder))
    for index in range(extra):
        chosen.append(remainder[min(len(remainder)-1, int((index+.5)*len(remainder)/extra))])
    rows = []
    for origin, group, nearest, store in chosen:
        source, target = coordinate(origin), coordinate(store)
        request = {
            "locations": [{"lon": source[0], "lat": source[1]}, {"lon": target[0], "lat": target[1]}],
            "costing": "pedestrian", "costing_options": {"pedestrian": {"walking_speed": 4.8}},
            "units": "kilometers",
        }
        key = f"{origin['id']}-{store['id']}".replace("/", "_")
        path = cache / f"{key}.json"
        row = {"originId": origin["id"], "tractId": origin["tractId"], "storeId": store["id"],
               "group": group, "originCoordinates": source, "destinationCoordinates": target,
               "modelMinutes": nearest.get("minutes", nearest.get("timeMinutes")),
               "modelDistanceM": nearest.get("distanceM", nearest.get("networkDistanceM"))}
        try:
            cached = json.loads(path.read_text()) if path.exists() and not args.refresh else None
            if cached and cached.get("request") == request and cached.get("endpoint") == ENDPOINT:
                response = cached["response"]
            else:
                r = requests.get(ENDPOINT, params={"json": json.dumps(request, separators=(",", ":"))},
                                 headers={"User-Agent": "Foodprint-course-route-validation/1.0"}, timeout=35)
                r.raise_for_status()
                response = r.json()
                path.write_text(json.dumps({"endpoint": ENDPOINT, "request": request,
                                            "response": response}, separators=(",", ":")))
                time.sleep(1)
            trip = response.get("trip", {})
            summary = trip.get("summary")
            if not summary:
                raise ValueError(response.get("error", "No route summary"))
            row.update({"status": "ok", "referenceMinutes": summary["time"]/60,
                        "referenceDistanceM": summary["length"]*1000})
            row["differenceMinutes"] = row["modelMinutes"] - row["referenceMinutes"]
        except (requests.RequestException, ValueError, KeyError) as exc:
            row.update({"status": "reference-unavailable", "error": str(exc)[:240]})
        rows.append(row)
        print(f"{key}: {row['status']}", flush=True)
    valid = [r for r in rows if r["status"] == "ok"]
    report = {
        "generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        "source": ENDPOINT, "documentation": "https://valhalla.github.io/valhalla/start/introduction/",
        "type": "independent-routing-engine-comparison",
        "sampling": "Deterministic borough/group coverage first (both groups in all five boroughs at the default 12 cases), then latitude strata; eligible routes have baseline time 2-25 minutes.",
        "boroughCountyCodesIncluded": sorted({row["tractId"][2:5] for row in rows}),
        "isFieldValidation": False,
        "limitations": ["Both engines use OpenStreetMap and can share mapping errors.",
                        "Valhalla may select a different route and uses its own access/costing rules.",
                        "Agreement is a plausibility check, not evidence of measured trip accuracy.",
                        "Walking speed is set to 4.8 km/h for this comparison; the atlas crossing-wait scenario is zero."],
        "attempted": len(rows), "succeeded": len(valid), "cases": rows,
        "meanAbsoluteDifferenceMinutes": sum(abs(r["differenceMinutes"]) for r in valid)/len(valid) if valid else None,
        "meanSignedDifferenceMinutes": sum(r["differenceMinutes"] for r in valid)/len(valid) if valid else None,
    }
    output.write_text(json.dumps(report, indent=2))
    evidence = ROOT / "docs/nyc/validation"
    evidence.mkdir(parents=True, exist_ok=True)
    observations = evidence / "field-observations.csv"
    if observations.exists():
        observations = evidence / "field-observations-template.csv"
    with observations.open("w", newline="") as f:
        fields = ["origin_id", "tract_id", "store_id", "group", "model_minutes", "observed_walk_minutes",
                  "observed_wait_minutes", "observation_date", "observer", "entrance_verified", "notes"]
        writer = csv.DictWriter(f, fieldnames=fields, lineterminator="\n")
        writer.writeheader()
        for r in rows:
            writer.writerow({"origin_id": r["originId"], "tract_id": r["tractId"], "store_id": r["storeId"],
                             "group": r["group"], "model_minutes": r["modelMinutes"]})
    print(json.dumps({k: v for k, v in report.items() if k != "cases"}, indent=2))


if __name__ == "__main__":
    main()
