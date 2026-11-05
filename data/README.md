# Citywide accessibility data and reproducibility

This is a technical record of the Los Angeles build, not course manuscript prose. The current app reads `public/data/la/atlas.json` and its lazy detail files. `public/data/analysis.json`, `network.json`, and `data/raw/` files outside the `la/` directory belong to the earlier Santa Monica experiment.

## Source records

| Dataset | Official source | Vintage and treatment |
| --- | --- | --- |
| City boundary | [Los Angeles BOE feature service](https://services1.arcgis.com/tzwalEyxl2rpamKs/ArcGIS/rest/services/Los_Angeles_City_Boundary/FeatureServer/0) | Two municipal geometry parts, including the Harbor area; general representation, revised attribute from 2017. Their union defines study membership. |
| Census tracts | [Census TIGERweb 2020, layer 6](https://tigerweb.geo.census.gov/arcgis/rest/services/Census2020/tigerWMS_Census2020/MapServer/6) | Canonical Los Angeles County 2020 tracts, clipped to the city. Projected EPSG:32611 calculations; 4 m display simplification only. |
| Population and origins | [Census TIGERweb 2020 blocks, layer 10](https://tigerweb.geo.census.gov/arcgis/rest/services/Census2020/tigerWMS_Census2020/MapServer/10) | `GEOID`, `POP100`, `HU100`, `INTPTLON`, and `INTPTLAT` of populated blocks. All selected block population is conserved during clustering. |
| Retail destinations | [USDA current-authorized SNAP retailer service](https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0) | Snapshot metadata updated 2026-11-05 21:00:57.776 UTC. Include `Supermarket`, `Super Store`, and `Convenience Store`; other categories and non-SNAP merchants are excluded. |
| Walking ways, restrictions, signals, footprints, entrances, walls | [Geofabrik Southern California OSM extract](https://download.geofabrik.de/north-america/us/california/socal.html) | PBF header timestamp 2026-11-03 21:24:23 UTC. Stream the study bbox and buffer from the full regional extract. Available mapped features are incomplete geographic evidence, not surveyed building access. |

An initial City Planning tract layer was investigated but **not used** in the final base: it omitted 17 canonical 2020 tract identifiers whose selected population was about 52,000. The final tract and block files come from the same Census 2020 service, avoiding that join inconsistency. The exploratory cached layer may remain in the ignored raw directory for audit.

US Census data are federal public data. Preserve the City source notices. USDA's public service does not specify a named license; do not label it CC0. OSM-derived database material is subject to [ODbL 1.0](https://www.openstreetmap.org/copyright), with attribution to OpenStreetMap contributors. Software licenses are independent of data rights.

## Scope and population clustering

`build_la_data.py` selects populated Census blocks whose **internal point is inside the municipal boundary**. A block crossing the boundary contributes its entire population when that point is inside; no unsupported areal population split is made. The resulting weights are 2020 location proxies, not current residents or observed trips.

For each tract, deterministic population-weighted spatial clustering forms up to five groups. A representative is an actual populated-block internal point nearest the cluster's weighted centre. **Every selected block's population contributes to one cluster weight**, including blocks not selected as representatives. The model therefore does not pretend that five selected blocks alone represent the population total. Clustering approximates within-tract geography: the weighted mean block-to-representative radius is 103.8 m, and the largest cluster's weighted mean radius is 751.3 m. More detailed origin sampling remains a useful sensitivity check.

The frozen source build contains:

- **1,215** city-intersecting tract geometries; **1,115** have selected population, while **100** have none and remain no-data areas.
- **23,842** selected populated blocks and **5,483** representative origins.
- **3,898,740** conserved Census 2020 population weights. This is a modeled weight total, not an independently measured 2026 city population.
- **53** unpopulated tract/city intersection slivers smaller than 1,000 m² excluded as boundary precision artifacts. No populated tract is excluded by that rule.
- **2,395** SNAP destinations: **643** supermarket/large-store and **1,752** convenience; **1,624** lie inside the city. A **3 km destination buffer** reduces boundary effects.

The source validator verifies unique records, all original proxies inside the city and their assigned Census tract, and preservation of population weights. A public route access failure must not remove its origin's weight from the accounting.

## Routing and endpoint audit

`scripts/la_routing.py` constructs a directed graph from mapped OSM highway ways. It excludes motorway/trunk and other traffic-only/unbuilt classes, applies pedestrian access restrictions, respects pedestrian one-way tags, and handles restricted node access and barriers. A gate is not automatically impassable: its mapped pedestrian/access/locked attributes matter. Separate components remain separate; no artificial shortcuts connect them.

New endpoint access segments are checked against **available closed building ways, linear barriers, and an approximately 1 m conservative buffer around explicitly blocked road nodes**. Mapped entrances passing the model's access filters are preferred. Their association with a SNAP shop is spatial, not a field-verified public shop door. Where a destination is inside a footprint without an adequate mapped door, a building-edge approach may be inferred and explicitly labelled as an unverified entrance hypothesis. A conflicting population proxy can be relocated to a nearby mapped walking node, with the original coordinates and shift retained for audit. If no acceptable access is found, the origin or destination remains unresolved. Existing mapped tunnels and covered walkways retain their topology; the footprint test does not blindly delete every mapped path that overlaps a building.

The footprint audit does **not** reconstruct OSM building multipolygon relations and cannot establish complete footprint or entrance coverage. A geometry-cleared segment is not proof of a public right of way, a surveyed entrance, or current field passability. The highway graph does not reconstruct a complete side-specific sidewalk and crossing network; untagged access can remain uncertain.

## Time, sparse alternatives, and aggregation

Baseline time is the selected legal shortest-distance network route, with modeled endpoint approaches, divided by **80 m/min (4.8 km/h)**. Exact nearest-group results refer to the retained graph and included destination set, not every food retailer in the real city. Store-specific alternatives and catchments are exported sparsely for a maximum **30-minute baseline budget**. `>30 min` and unreachable/unresolved are distinct states. Changing the budget must not turn an unknown route into zero time.

A mapped-signal count allows **0, 15, or 30 seconds per signal** as a sensitivity scenario. These values are not observed local delays. They are added to the existing shortest-distance route and do not re-optimize a fastest route or simulate signal coordination. Route preference costs must not be reported as measured seconds. Slope, live traffic, actual signal phases, opening hours, stair-specific speed, food prices, capacity, and inventory are not modeled.

For each origin, compute the minimum included-store time and number of stores within the chosen budget. Aggregate these **origin-level measures** to the tract using the retained population proxy weights. Do not choose one store for the whole tract first and then average, because that is a different statistic. The main minute choropleth withholds a tract mean if any represented origin lacks a finite available time. `knownMinutes` is only a conditional diagnostic. When origins are unresolved, report known weight and unknown weight; access coverage based on all represented weight is a lower bound. Do not silently re-normalize unknown residents into complete observed coverage.

The primary comparison uses direct and network estimates for matched origin/destination pairs. Direct proximity is a geometric baseline, not a claim that pedestrians can walk through buildings. The tract-level direct/network comparison and the comparison of the two retailer groups answer different questions.

## Export layout

- `public/data/la/base.json`: official geometries, stable retailer ordering, clustered original proxies, weights, source assumptions.
- `public/data/la/atlas.json`: complete analysis payload, including audited access status and sparse OD/nearest results.
- `public/data/la/tracts/{geoid}.json`: selected-origin nearest route details and local available building/entrance context.
- `public/data/la/routes/{storeId}.json`: representative destination catchment routes and local context. The representative limit reduces overplotting; it does not define the full catchment.
- `public/data/la/source-validation.json`: source geometry and population conservation checks.
- `public/data/la/validation.json`: routing/access/geometry checks and actual computation counts.
- `data/raw/la/`: ignored, cached original queries and the large regional PBF.

The source builder preserves the original static store index. Sparse OD entries are `[storeIndex, baselineMinutes, distanceM, signalCount, directDistanceM]`; the final value uses the same projected-coordinate metric as the network. Read the routing code and final JSON for exact nearest and status fields rather than assuming a missing sparse pair proves topological disconnection.

## Rebuild

```sh
python3 -m venv .venv-data
.venv-data/bin/pip install -r scripts/requirements-data.txt
.venv-data/bin/python scripts/build_la_data.py
.venv-data/bin/python scripts/la_routing.py
```

Run builders sequentially; the router consumes the completed frozen base. Refresh public snapshots only deliberately, then rerun routing, checks, UI build, figures, and reported results together. The exact large-source download and parsing can take substantially longer than the website build. Check available memory/storage and follow builder progress output. Keep raw extracts outside Git.

Computational validation establishes consistency with input geometry and graph rules. It does not supply field observations, calibration accuracy, a food-insecurity classification, or evidence that a hypothetical store closure actually occurred.

## Verified routing and reference comparison

The final frozen routing graph contains **1,823,897 nodes** and **4,208,136 directed edges** within the buffered extract. Approach tests use **2,028,842** available closed building ways, **13,848** linear wall ways, and **2,337** conservative blocked-road-node buffers. These geometry counts cover the buffered bounding extract, including neighboring places; they are not a count of buildings inside Los Angeles city alone.

- **5,480/5,483** origins and **2,383/2,395** destinations receive a modeled access approach. The three unresolved origins retain **531** population weights as unknown.
- **4,813** original nearest-node candidates intersect tested obstacles. The final representation includes **2,655** relocated population proxies, **1,106** inferred building-edge store approaches, and **26** spatial associations with mapped entrances. None is certified by field observation.
- **10,785** nearest paths, **387,172** path edges, and **10,300** nearest/sparse agreements pass consistency checks. The maximum distance-accounting difference is **0.001 m**.
- The sparse export contains **143,084** baseline OD pairs up to 30 minutes. Retained endpoint approaches have **zero** tested building/wall/blocked-point intersection failures. That does not establish complete real-world access.
- The bounded independent-engine comparison returned **12/12** Valhalla pedestrian routes. With matched modeled endpoints, 4.8 km/h and zero atlas signal wait, the mean absolute time difference is **1.07 minutes**. Both engines use OSM; the result is not field accuracy or a validation of proxy relocation and door selection.

At the baseline 15-minute budget and zero added signal wait, modeled coverage is **66.6%** for the supermarket group and **85.0%** for convenience stores. At 30 hypothetical seconds per mapped signal, it is **60.5%** and **83.0%**, respectively. These are shares of retained 2020 population proxy weights, including unresolved weight in the denominator; they are not measured shares of current residents who can make the trip. The result is conditional on the SNAP destination set, inferred/relocated endpoints, and all other stated assumptions.

The independent export validator additionally checks all 3,610 lazy chunks and 47,716 exported route records (2,605,369 vertices), including route ownership, coordinate continuity, metadata agreement, sparse nearest membership, and budget bounds. Run `python3 scripts/validate_la_exports.py` after a routing rebuild.
