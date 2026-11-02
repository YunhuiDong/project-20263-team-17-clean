# Accessibility data and reproducibility

This directory documents the computational inputs for the Santa Monica food-retail walking accessibility demo. It is a technical record, not manuscript or submission prose.

## Sources

1. **USDA SNAP Retailer Locator**, current-authorized retailer feature service, owner `FNS_SNAP_RPMD`.
   - Overview: https://www.fns.usda.gov/snap/retailer-locator
   - Official item metadata: https://www.arcgis.com/sharing/rest/content/items/8b260f9a10b0459aa441ad8588c2251c?f=json
   - Current data layer: https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0
   - This snapshot's last data edit: **2026-10-21 20:10:14 UTC**.
   - Contains only SNAP-authorized shops, not every shop in the city. No named license is specified in the official ArcGIS item; it is an official publicly downloadable source. Do not label it CC0.
   - The `Supermarket` and `Super Store` categories are combined into the supermarket group; `Convenience Store` is the second group. `Grocery Store`, restaurants, pharmacies and other categories are excluded. Super Store can include general-merchandise stores; the grouping is an explicit analytical choice.
2. **City of Santa Monica, City Boundary**.
   - https://gis.santamonica.gov/server/rest/services/City_Boundary/FeatureServer/0
   - Geometry, rather than mailing-city text, defines city membership. The source metadata does not supply a named license.
3. **OpenStreetMap highway ways and nodes**, downloaded from public Overpass API.
   - https://www.openstreetmap.org/copyright
   - OSM source timestamp is stored as `meta.osmTimestamp`; the endpoint is recorded in `meta.sources`.
   - © OpenStreetMap contributors. Available under the **Open Database License (ODbL) 1.0**. Network-derived database exports are offered under ODbL: https://opendatacommons.org/licenses/odbl/1-0/

Cached source snapshots are in `data/raw/`. `walking_network.osm.json.gz` preserves the original OSM way/node topology; no fabricated links are introduced. `snap_retailers.geojson` includes all retailer categories returned in the buffered query; filtering happens in the reproducible build script. Do not replace the current-authorized service with an unfiltered historical-retailer CSV.

## Method

- Project geometry to **EPSG:32611 (UTM zone 11N)** and intersect a deterministic **300 m grid** with the city boundary.
- Use the clipped cell centroid (a representative interior point when necessary) as an origin. Retain origins within **150 m of a mapped pedestrian-network node**. This samples network-adjacent grid locations; it is not a population sample or a complete classification of residential land.
- Include SNAP destination points within a **1.2 km city buffer**, and download walking ways for a bounding box around the city plus **1.7 km**. The frontend can optionally restrict destinations to city-interior shops.
- Exclude motorway/trunk and their links, construction, proposed roads, raceways, bus guideways, area polygons, pedestrian-prohibited ways and private/no-access ways unless an explicit permitted pedestrian tag overrides general access. Allow mapped steps. Ignore motor-vehicle one-way rules but respect `oneway:foot`.
- Build a directed graph from successive OSM vertices. Keep its largest weakly connected pedestrian component to avoid snapping to isolated map fragments; this does not add connections between fragments. Each edge weight is its geodesic length, with a 0.01 m floor for coincident vertices.
- Snap each origin and destination to its nearest retained graph node. Add the straight origin→node and node→shop connector lengths to the network length. **These connectors are access estimates, not surveyed entrances or verified crossings.** The interface should distinguish them from mapped-road geometry.
- For each destination, run Dijkstra on the reversed graph. This produces origin→destination distances and a next-node path tree. Use a constant **4.8 km/h** walking-speed scenario to convert length into estimated minutes. This is a declared modeling assumption, not a measured speed or universal accessibility claim.
- Preserve every OSM vertex on every reachable origin→shop route. Compact the exported node index to the union of used routes to reduce download size; no route geometry is simplified into origin–destination chords.
- A hypothetical store closure removes one destination and recomputes minima and counts from the same time matrix. It is not an observed closure or a simulation of traffic behavior.

Opening hours, inventory, prices, sidewalk quality, slope, signal delay, safety, mobility limitations and entrance verification are outside this model. Results cannot establish nutrition quality, affordability, a food-desert classification or resident-level impacts.

## Files consumed by the app

- `public/data/analysis.json`: sources/assumptions, store records, city geometry, grid polygons and origin→store minutes. `times` columns follow the order of `stores`. `null` means no route in the model.
- `public/data/network.json`: compact `[longitude, latitude]` node coordinates, one `parents` next-node array per store, and terminal `storeNodes`. Both store arrays follow the same order as `analysis.stores`.
- `public/data/validation.json`: build-time checks against the source graph.

For every store, `parents[storeIndex][cell.node]` points along the mapped pedestrian route toward `storeNodes[storeIndex]`. The target points to itself. Unused nodes for a particular tree can contain null. Cell and shop connectors should be rendered as estimated access segments if displayed.

Coverage percentages count retained cells equally. They **do not represent population share or area share**, especially where boundary cells are clipped. Choice counts are numbers of included SNAP destinations reachable within the selected threshold.

## Rebuild and validate

Requires Python 3.10 or newer. From the repository root:

```sh
python3 -m venv .venv-data
.venv-data/bin/python -m pip install -r scripts/requirements-data.txt
.venv-data/bin/python scripts/build_data.py
python3 scripts/validate_data.py
```

The build reuses checked-in source caches. To fetch fresh source snapshots, run `scripts/build_data.py --refresh` using the virtual-environment Python; public services can be slow or rate limited. Save the generated metadata and source timestamps together with refreshed outputs.

Build-time verification compares sampled reconstructed routes to actual graph edges and Dijkstra distances, checks inclusion of access connectors, and checks closure monotonicity. The dependency-free validator follows **every reachable serialized route**, tests all single-store closures under both boundary policies, and verifies nearest times cannot improve and threshold-based choice counts cannot increase after removing a shop.
