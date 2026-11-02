#!/usr/bin/env python3
"""Fetch public source snapshots and compute reproducible pedestrian accessibility.

Run with .venv-data/bin/python scripts/build_data.py; add --refresh to refetch.
No routing service or API key is needed at runtime. Sources are cached in data/raw.
"""
from __future__ import annotations

import argparse
import datetime as dt
import gzip
import json
import math
import random
import time
from collections import Counter
from pathlib import Path

import networkx as nx
import requests
from pyproj import Transformer
from scipy.spatial import cKDTree
from shapely.geometry import Point, box, mapping, shape
from shapely.ops import transform, unary_union

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
OUT = ROOT / "public" / "data"
CITY_URL = "https://gis.santamonica.gov/server/rest/services/City_Boundary/FeatureServer/0"
USDA_URL = "https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0"
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
GRID_M = 300
BUFFER_M = 1200
ORIGIN_SNAP_LIMIT_M = 150
WALK_KPH = 4.8
M_PER_MIN = WALK_KPH * 1000 / 60
GROUPS = {"Supermarket": "supermarket", "Super Store": "supermarket", "Convenience Store": "convenience"}
FWD = Transformer.from_crs(4326, 32611, always_xy=True).transform
INV = Transformer.from_crs(32611, 4326, always_xy=True).transform


def log(message):
    print(message, flush=True)


def cached(name, loader, refresh=False):
    path = RAW / name
    if path.exists() and not refresh:
        log(f"Using cached {name}")
        with gzip.open(path, "rt") if name.endswith(".gz") else path.open() as stream:
            return json.load(stream)
    data = loader()
    with gzip.open(path, "wt") if name.endswith(".gz") else path.open("w") as stream:
        json.dump(data, stream, separators=(",", ":"))
    return data


def get_json(url, params=None):
    r = requests.get(url, params=params, timeout=120)
    r.raise_for_status()
    data = r.json()
    if "error" in data:
        raise RuntimeError(data["error"])
    return data


def fetch_osm(bounds):
    west, south, east, north = bounds
    # This is a graph of mapped pedestrian-usable highway ways, not straight-line links.
    # Traffic-only road classes and explicitly forbidden pedestrian/private access are excluded.
    query = f'''[out:json][timeout:180];way["highway"]
      ["highway"!~"^(motorway|motorway_link|trunk|trunk_link|construction|proposed|raceway|bus_guideway)$"]
      ["area"!="yes"]
      ({south:.7f},{west:.7f},{north:.7f},{east:.7f});(._;>;);out body;'''
    for endpoint in OVERPASS:
        for attempt in range(2):
            log(f"Downloading OSM network from {endpoint}, attempt {attempt + 1}")
            try:
                response = requests.get(endpoint, params={"data": query},
                                        headers={"User-Agent": "DSCI554-accessibility-project/1.0"}, timeout=240)
                response.raise_for_status()
                data = response.json()
                if not any(x["type"] == "way" for x in data.get("elements", [])):
                    raise RuntimeError(f"No OSM ways: {data.get('remark')}")
                if data.get("remark"):
                    raise RuntimeError(f"Incomplete OSM response: {data['remark']}")
                data["sourceEndpoint"] = endpoint
                return data
            except (requests.RequestException, ValueError, RuntimeError) as exc:
                log(f"OSM request failed: {exc}")
                if attempt == 0:
                    time.sleep(3)
    raise RuntimeError("Could not download a complete OSM network from public Overpass endpoints")


def distance_m(a, b):
    lon1, lat1, lon2, lat2 = map(math.radians, [*a, *b])
    x = math.sin((lat2-lat1)/2)**2 + math.cos(lat1)*math.cos(lat2)*math.sin((lon2-lon1)/2)**2
    return 6371008.8 * 2 * math.asin(min(1, math.sqrt(x)))


def construct_graph(osm):
    coordinates = {x["id"]: (x["lon"], x["lat"]) for x in osm["elements"] if x["type"] == "node"}
    graph = nx.DiGraph()
    used_ways = 0
    for way in osm["elements"]:
        if way["type"] != "way":
            continue
        tags = way.get("tags", {})
        if tags.get("foot") in {"no", "private", "use_sidepath"}:
            continue
        if tags.get("access") in {"no", "private"} and tags.get("foot") not in {"yes", "designated", "permissive"}:
            continue
        used_ways += 1
        direction = tags.get("oneway:foot", "no")
        for a, b in zip(way["nodes"], way["nodes"][1:]):
            if a == b or a not in coordinates or b not in coordinates:
                continue
            length = max(.01, distance_m(coordinates[a], coordinates[b]))
            if direction != "-1":
                graph.add_edge(a, b, length=length)
            if direction not in {"yes", "1", "true"}:
                graph.add_edge(b, a, length=length)
    # Keep the largest connected pedestrian component, as isolated mapped fragments
    # otherwise capture origin snapping despite having no connection to any street.
    # No artificial links are inserted between disconnected OSM components.
    before = graph.number_of_nodes()
    largest = max(nx.weakly_connected_components(graph), key=len)
    graph = graph.subgraph(largest).copy()
    log(f"Excluded {before - graph.number_of_nodes():,} nodes on disconnected pedestrian fragments")
    ids = sorted(graph.nodes)
    index = {osm_id: i for i, osm_id in enumerate(ids)}
    graph = nx.relabel_nodes(graph, index, copy=True)
    nodes = [[round(v, 6) for v in coordinates[osm_id]] for osm_id in ids]
    projected = [FWD(*p) for p in nodes]
    log(f"Walking network: {len(nodes):,} nodes, {graph.number_of_edges():,} directed edges, {used_ways:,} ways")
    return graph, nodes, projected, used_ways


def fetch_retailers(area):
    geo = mapping(transform(INV, area))
    if geo["type"] == "Polygon":
        rings = geo["coordinates"]
    else:
        rings = [ring for polygon in geo["coordinates"] for ring in polygon]
    params = {"where": "State = 'CA'", "geometry": json.dumps({"rings": rings, "spatialReference": {"wkid": 4326}}),
              "geometryType": "esriGeometryPolygon", "inSR": 4326, "spatialRel": "esriSpatialRelIntersects",
              "outFields": "*", "outSR": 4326, "returnGeometry": "true", "f": "geojson"}
    r = requests.post(USDA_URL + "/query", data=params, timeout=120)
    r.raise_for_status()
    data = r.json()
    if "error" in data or data.get("exceededTransferLimit"):
        raise RuntimeError(data.get("error", "SNAP query exceeded record limit"))
    return data


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    RAW.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    city_data = cached("city_boundary.geojson", lambda: get_json(CITY_URL + "/query", {
        "where": "1=1", "outFields": "*", "outSR": 4326, "f": "geojson"}), args.refresh)
    city_ll = unary_union([shape(f["geometry"]) for f in city_data["features"]])
    city = transform(FWD, city_ll)
    buffered = city.buffer(BUFFER_M)
    store_data = cached("snap_retailers.geojson", lambda: fetch_retailers(buffered), args.refresh)
    service_meta = cached("snap_layer_metadata.json", lambda: get_json(USDA_URL, {"f": "json"}), args.refresh)
    # Larger network than destination buffer prevents artificial boundary detours.
    graph_area = transform(INV, city.buffer(BUFFER_M + 500))
    osm = cached("walking_network.osm.json.gz", lambda: fetch_osm(graph_area.bounds), args.refresh)
    graph, nodes, projected, way_count = construct_graph(osm)
    tree = cKDTree(projected)
    stores = []
    for f in store_data["features"]:
        p = f["properties"]
        if p.get("Store_Type") not in GROUPS:
            continue
        lon, lat = f["geometry"]["coordinates"][:2]
        point = Point(lon, lat)
        snap_distance, node = tree.query(FWD(lon, lat))
        stores.append({"id": str(p["Record_ID"]), "name": p["Store_Name"],
                       "address": p["Store_Street_Address"], "type": p["Store_Type"],
                       "group": GROUPS[p["Store_Type"]], "coordinates": [lon, lat],
                       "insideCity": bool(city_ll.covers(point)),
                       "snapDistanceM": round(float(snap_distance), 1), "node": int(node)})
    stores.sort(key=lambda s: (not s["insideCity"], s["group"], s["name"], s["id"]))
    log(f"Destinations: {len(stores)}, city interior {sum(s['insideCity'] for s in stores)}")
    cells = []
    rejected = 0
    minx, miny, maxx, maxy = city.bounds
    for x in range(math.floor(minx / GRID_M) * GRID_M, math.ceil(maxx / GRID_M) * GRID_M, GRID_M):
        for y in range(math.floor(miny / GRID_M) * GRID_M, math.ceil(maxy / GRID_M) * GRID_M, GRID_M):
            square = box(x, y, x + GRID_M, y + GRID_M)
            clipped = square.intersection(city)
            if clipped.is_empty or clipped.area < GRID_M**2 * .05:
                continue
            if clipped.geom_type == "MultiPolygon":
                clipped = max(clipped.geoms, key=lambda p: p.area)
            center = clipped.centroid
            if not clipped.covers(center):
                center = clipped.representative_point()
            snap_distance, node = tree.query([center.x, center.y])
            if snap_distance > ORIGIN_SNAP_LIMIT_M:
                rejected += 1
                continue
            cell_ll = transform(INV, clipped)
            cells.append({"id": f"SM-{len(cells) + 1:03d}", "center": [round(v, 6) for v in INV(center.x, center.y)],
                          "polygon": [[round(a, 6), round(b, 6)] for a, b in cell_ll.exterior.coords],
                          "node": int(node), "snapDistanceM": round(float(snap_distance), 1), "times": []})
    log(f"Origins: {len(cells)} 300 m cells; excluded {rejected} cells >{ORIGIN_SNAP_LIMIT_M} m from walking graph")
    parents = []
    store_nodes = []
    reverse = graph.reverse(copy=False)
    validation_distances = []
    for si, store in enumerate(stores):
        destination = store.pop("node")
        predecessor, lengths = nx.dijkstra_predecessor_and_distance(reverse, destination, weight="length")
        parent = [None] * len(nodes)
        parent[destination] = destination
        for node, options in predecessor.items():
            if node != destination and options:
                parent[node] = min(options)
        for cell in cells:
            length = lengths.get(cell["node"])
            minutes = None if length is None else (length + cell["snapDistanceM"] + store["snapDistanceM"]) / M_PER_MIN
            cell["times"].append(None if minutes is None else round(minutes, 3))
        parents.append(parent)
        store_nodes.append(destination)
        validation_distances.append(lengths)
        log(f"Routed {si+1}/{len(stores)}: {store['name']}")
    report = validate(graph, nodes, stores, cells, parents, store_nodes, validation_distances)
    nodes, parents, store_nodes = compact_routes(nodes, parents, store_nodes, cells)
    osm_timestamp = osm.get("osm3s", {}).get("timestamp_osm_base")
    updated = service_meta.get("editingInfo", {}).get("dataLastEditDate")
    meta = {
        "generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        "retailerUpdatedAt": dt.datetime.fromtimestamp(updated/1000, dt.timezone.utc).isoformat() if updated else None,
        "osmTimestamp": osm_timestamp, "city": "Santa Monica, California", "mode": "Walking",
        "speedKph": WALK_KPH, "gridSizeM": GRID_M, "destinationBufferM": BUFFER_M,
        "originSnapLimitM": ORIGIN_SNAP_LIMIT_M, "excludedDistantCells": rejected,
        "originCount": len(cells), "storeCount": len(stores), "networkNodes": graph.number_of_nodes(),
        "routeNodes": len(nodes),
        "networkEdges": graph.number_of_edges(), "networkWays": way_count,
        "insideCityCounts": dict(Counter(s["type"] for s in stores if s["insideCity"])),
        "outsideCityCounts": dict(Counter(s["type"] for s in stores if not s["insideCity"])),
        "sources": [
            {"name": "USDA SNAP Retailer Locator", "url": "https://www.fns.usda.gov/snap/retailer-locator", "dataUrl": USDA_URL,
             "scope": "Currently authorized SNAP retailers only; excludes non-SNAP shops.",
             "license": "Official public download; the ArcGIS item does not specify a named license."},
            {"name": "City of Santa Monica City Boundary", "url": CITY_URL},
            {"name": "OpenStreetMap pedestrian network", "url": "https://www.openstreetmap.org/copyright", "license": "Open Database License (ODbL)", "endpoint": osm.get("sourceEndpoint")}
        ],
        "assumptions": [
            "Walking time is a model estimate at a constant 4.8 km/h, not a measured trip duration.",
            "Routes follow OSM highway ways, excluding motorway/trunk/construction classes and explicitly prohibited pedestrian/private access. Normal motor-vehicle one-way restrictions are not applied to walking; oneway:foot is respected.",
            "Routing and nearest-node snapping use the largest connected pedestrian component; isolated mapping fragments are excluded without adding artificial links.",
            "Origin and store coordinates are connected to the nearest mapped walking node; straight access connectors are estimates, not verified doors, crossings, or public entrances.",
            "The model includes stairs; slope, traffic signals, opening hours, crowding, inventory, price, and mobility limitations are not modeled.",
            "Origins sample 300 m cells intersecting the city, within 150 m of a walk-network node. Water, airport and other remote cells are excluded by this rule; retained cells are not a residential or population sample.",
            "Coverage percentages count retained grid samples equally; they are not percentages of residents or land area.",
            "Destinations include a 1.2 km buffer beyond the city to reduce edge effects; the interface can restrict the comparison to city-only stores.",
            "The supermarket group combines USDA Supermarket and Super Store; Grocery Store and other categories are excluded.",
            "Store closure is a hypothetical removal of one destination, not an observed closure or a prediction.",
            "Nearest-node connectors, grid sampling, and OSM incompleteness introduce uncertainty; validate selected routes before interpreting street-level differences."
        ], "validation": report
    }
    analysis = {"meta": meta, "stores": stores, "cells": cells, "boundary": mapping(city_ll)}
    network = {"nodes": nodes, "parents": parents, "storeNodes": store_nodes}
    (OUT / "analysis.json").write_text(json.dumps(analysis, separators=(",", ":")))
    (OUT / "network.json").write_text(json.dumps(network, separators=(",", ":")))
    (OUT / "validation.json").write_text(json.dumps(report, indent=2))
    log(json.dumps(report, indent=2))
    for path in OUT.glob("*.json"):
        log(f"{path.name}: {path.stat().st_size / 1024 / 1024:.2f} MB")


def validate(graph, nodes, stores, cells, parents, targets, lengths):
    """Check genuine network edges, path lengths, dimensions and closure monotonicity."""
    assert len({s["id"] for s in stores}) == len(stores)
    assert all(len(c["times"]) == len(stores) for c in cells)
    sampled = random.Random(554).sample(cells, min(20, len(cells)))
    paths_checked = 0
    max_error = 0.0
    for si, store in enumerate(stores):
        for cell in sampled:
            current = cell["node"]
            if cell["times"][si] is None:
                assert current not in lengths[si]
                continue
            total = 0.0
            visited = set()
            while current != targets[si]:
                assert current not in visited, "Route tree has a cycle"
                visited.add(current)
                nxt = parents[si][current]
                assert nxt is not None and graph.has_edge(current, nxt), "Route must follow a real OSM edge"
                total += graph[current][nxt]["length"]
                current = nxt
            error = abs(total - lengths[si][cell["node"]])
            max_error = max(max_error, error)
            assert error < .01, "Stored route differs from Dijkstra distance"
            expected = (total + cell["snapDistanceM"] + store["snapDistanceM"]) / M_PER_MIN
            assert abs(expected - cell["times"][si]) <= .00051
            paths_checked += 1
    closure_checks = 0
    for group in ["supermarket", "convenience"]:
        indices = [i for i,s in enumerate(stores) if s["group"] == group]
        for cell in cells:
            candidates = [(cell["times"][i], i) for i in indices if cell["times"][i] is not None]
            if not candidates:
                continue
            baseline, removed = min(candidates)
            remaining = [t for t, i in candidates if i != removed]
            assert not remaining or min(remaining) + 1e-9 >= baseline
            closure_checks += 1
    return {"passed": True, "routesChecked": paths_checked, "closureChecks": closure_checks,
            "maxPathLengthErrorM": round(max_error, 6), "duplicateStoreIds": 0,
            "unreachablePairs": sum(t is None for c in cells for t in c["times"]),
            "largeStoreConnectors": [{"id": s["id"], "distanceM": s["snapDistanceM"]} for s in stores if s["snapDistanceM"] > 150],
            "checks": ["Matrix dimensions and unique store IDs", "Sampled route edges exist in the OSM graph", "Reconstructed path lengths equal Dijkstra distances", "Stored minutes include both estimated access connectors", "Removing the nearest destination never improves nearest travel time"]}


def compact_routes(nodes, parents, targets, cells):
    """Keep the union of actual origin→store paths, preserving every road vertex."""
    needed = set(targets) | {c["node"] for c in cells}
    used_by_store = []
    for si, target in enumerate(targets):
        used = {target}
        for cell in cells:
            current = cell["node"]
            if cell["times"][si] is None:
                continue
            while current not in used:
                used.add(current)
                nxt = parents[si][current]
                assert nxt is not None, "Reachable route is missing a parent"
                current = nxt
        needed.update(used)
        used_by_store.append(used)
    old_ids = sorted(needed)
    index = {old: new for new, old in enumerate(old_ids)}
    compact_nodes = [nodes[old] for old in old_ids]
    compact_parents = [[index.get(parents[si][old]) if old in used_by_store[si] else None
                        for old in old_ids] for si in range(len(targets))]
    compact_targets = [index[t] for t in targets]
    for cell in cells:
        cell["node"] = index[cell["node"]]
    # Validate the serialized representation for all reachable pairs, not just a sample.
    for si, target in enumerate(compact_targets):
        for cell in cells:
            if cell["times"][si] is None:
                continue
            node = cell["node"]
            seen = set()
            while node != target:
                assert node not in seen and node is not None
                seen.add(node)
                node = compact_parents[si][node]
    log(f"Compacted route geometry: {len(nodes):,} → {len(compact_nodes):,} nodes; every OSM vertex along used paths retained")
    return compact_nodes, compact_parents, compact_targets


if __name__ == "__main__":
    main()
