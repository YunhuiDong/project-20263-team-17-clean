# NYC source inputs and reproducibility

This is technical documentation for the local NYC rebuild. The source builder downloads public data and writes ignored local files; it does not commit, push, deploy, or change shared documents. The active source tree contains the NYC study and its shared routing core (`scripts/routing_core.py`). The raw-data fetch and analysis commands do not modify remote Git history or external cloud materials.

## Scope and source vintage

The boundary is **New York city, New York, Census place GEOID 3651000**, from the Census Bureau's [2020 incorporated-place service](https://tigerweb.geo.census.gov/arcgis/rest/services/Census2020/tigerWMS_Census2020/MapServer/26). That layer explicitly describes January 1, 2020 geography. Its `POP100` value is 8,804,190, matching the [2020 Census population in Census QuickFacts](https://www.census.gov/quickfacts/newyorkcitynewyork). The population weights use the 2020 Census, rather than a later estimate.

All five boroughs are included. [NYC311 identifies their corresponding counties](https://portal.311.nyc.gov/article/?kanumber=KA-02877): Bronx/Bronx County 36005, Brooklyn/Kings County 36047, Manhattan/New York County 36061, Queens/Queens County 36081, and Staten Island/Richmond County 36085. Census [2020 tracts](https://tigerweb.geo.census.gov/arcgis/rest/services/Census2020/tigerWMS_Census2020/MapServer/6) and [2020 blocks](https://tigerweb.geo.census.gov/arcgis/rest/services/Census2020/tigerWMS_Census2020/MapServer/10) are queried from those same counties and vintage. No planning-neighborhood approximation or selected central-city district defines the coverage.

Downloaded on November 5, 2026 UTC, source files, exact queries, retrieval times and SHA-256 hashes are retained in the external frozen snapshot. After a local rebuild, `data-cache/nyc/full-export/source-manifest.json` and ignored `data/raw/nyc/` sidecars record the audit. The tracked `data/nyc-raw-snapshot.json` contains checksum/source configuration without downloaded records. The initial city-boundary cache's retrieval timestamp is recorded from its filesystem modification time and labeled as such; the other primary files record completed HTTP retrieval times.

Small generated reports are also retained under [`docs/nyc/validation/`](nyc/validation/): [source manifest](nyc/validation/source-manifest.json), [source validation](nyc/validation/source-validation.json), [geography comparison](nyc/validation/geography-comparison.json), and [web-export sizes/encoding](nyc/validation/web-export.json). These audit summaries can be inspected without retrieving the raw records or loading them into the website.

## Frozen source counts

These describe `base.json`, before routing, access relocation, or unknown-route classification. They are not measured walking results.

| Borough | Canonical 2020 tracts | Populated tracts | 2020 population | Origin proxies |
| --- | ---: | ---: | ---: | ---: |
| Bronx | 361 | 357 | 1,472,654 | 1,692 |
| Brooklyn | 805 | 792 | 2,736,074 | 3,811 |
| Manhattan | 310 | 308 | 1,694,251 | 1,463 |
| Queens | 725 | 710 | 2,405,464 | 3,428 |
| Staten Island | 126 | 125 | 495,747 | 601 |
| Total | 2,327 | 2,292 | 8,804,190 | 10,995 |

All 30,696 positive-population Census blocks are represented. All 2,327 canonical Census tracts are retained, including 35 zero-population tracts with no invented residential origins. Population from the blocks equals `POP100` separately for every tract and for the official city total. No populated block is dropped by a spatial join.

NYC Planning's [2020 Census Tracts dataset 63ge-mke6](https://data.cityofnewyork.us/City-Government/2020-Census-Tracts/63ge-mke6/about_data) has 2,325 records. An exact ID comparison finds all 2,325 in the Census set. The only additional canonical Census records are Brooklyn tract **36047990100** and Queens tract **36081990100**, both named Census Tract 9901, with zero population, zero housing units, and zero land area. Their Census water areas are 17,793,788 and 130,800,077 square metres. The local `data-cache/nyc/full-export/geography-comparison.json` records this comparison and its source URLs. The 2,327 count therefore includes two additional unpopulated water tracts; it should not be described as the Planning dataset's count.

## Origin proxies and weights

Within each tract, a deterministic population-weighted spatial clustering algorithm forms up to five groups of populated block internal points. The representative of each group is an **actual populated block internal point**, chosen near the group's weighted centre. The origin's `weight` is the sum of **every block population assigned to that group**, including blocks that are not themselves selected as representatives. `blockCount` records the number of assigned blocks. The weights thus retain the entire 8,804,190 population, rather than only the population of five selected blocks per tract.

`populationWeightedRadiusM` records the population-weighted mean straight-line distance of the assigned block points from their representative. Its population-weighted mean across all proxies is 45.8 metres; the maximum individual cluster's mean radius is 558.9 metres. These quantify clustering compression, not positional accuracy or observed travel error. Original proxy coordinates are validated inside both the unsimplified city polygon and their assigned unsimplified tract. They are geographic proxies, not household addresses, public entrances, or observed trips. Any subsequent routing relocation must retain the original position and disclose the shift.

EPSG:32618 (WGS 84 / UTM zone 18N) is used for metric clustering, buffers, and geometry simplification. Four-metre simplification affects display polygons only. Membership and source validation use the unsimplified, matching-vintage Census geometry. The boundary includes Census municipal water territory; water tracts have no residential origins.

## Retailer definitions and border effects

The source is the official public [USDA current-authorized SNAP retailer service](https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0). The downloaded service's `dataLastEditDate` is **2026-11-05T21:00:57.776Z**. Its metadata does not name a license; this documentation does not assign a substitute license.

The question retains exactly these source classifications:

| Model group | Included source categories | Stores in city plus 3 km buffer | Inside city |
| --- | --- | ---: | ---: |
| Supermarket | Supermarket; Super Store | 1,385 | 1,244 |
| Convenience | Convenience Store | 3,319 | 3,033 |
| Total | Those three categories | 4,704 | 4,277 |

The destination set is selected using an exact 3,000-metre projected buffer around the full Census city geometry. It includes 4,444 New York and 260 New Jersey destinations. A geographic buffer includes candidates across water; actual network connectivity, crossing rules, and walking restrictions determine whether a route exists. A nearby point across water is not assumed to be walkable. The sparse 30-minute routing cutoff is separate from the 3 km destination selection.

The source was queried without a state-only filter so neighboring destinations are not silently excluded. All categories were downloaded in the surrounding envelope (10,296 records), then exact buffer and category filters were applied. Inside the exact buffer there are 8,633 SNAP records across all categories. Excluded current source categories are **Grocery Store (2,141)**, Other (936), Specialty Store (465), Restaurant Meals Program (334), and Farmers and Markets (53). The current snapshot uses the label `Grocery Store`; it does not contain a separate `Small Grocery Store` label. The convenience group therefore must not be described as all bodegas, and the SNAP subset must not be described as all food shops. Non-SNAP stores, product quality, price, opening hours, and store entrances are not established by this source.

## Files and contract

- `scripts/build_nyc_data.py`: source acquisition, deterministic clustering, exact filters, and assertions. Existing cached sources are reused unless `--refresh` is supplied.
- `data/raw/nyc/`: entirely ignored source-query responses, publisher metadata, routing references, PBF extracts and building pages. Fetch the external [frozen snapshot](https://github.com/DSCI-554/project-20263-team-17/releases/tag/nyc-data-2026-11-05) at analysis time with `python3 scripts/fetch_nyc_raw.py`; use `--archive` for a local copy or `--url` for an identical shared-cloud copy. The tracked manifest binds every byte by SHA-256. See [raw-data instructions and source terms](../data/RAW_DATA.md). No downloaded source responses are needed to run the app.
- `data-cache/nyc/full-export/base.json`: ignored full analysis input `{meta,boundary,tracts,stores,origins}`. `tracts` is a GeoJSON FeatureCollection. Tract IDs are 11-digit Census GEOIDs. Origin rows are `{id,tractId,coordinates,weight,blockCount,representativeBlock,populationWeightedRadiusM}`. Stable store order defines subsequent routing indices; rows retain USDA ID/type/group, coordinate, city/state, inside-city flag and spatially established borough.
- `data-cache/nyc/full-export/source-validation.json`: ignored full counts, borough totals, no-population tract IDs, exclusions, bounds and conservation checks.
- `data-cache/nyc/full-export/source-manifest.json`: ignored primary source URLs, queries, timestamps and raw cache hashes.
- `data-cache/nyc/full-export/geography-comparison.json`: ignored NYC Planning/Census ID audit.
- `public/data/nyc/`: optimized derived atlas, interaction chunks and display routes; the full analysis inputs are not shipped to visitors.
- `docs/nyc/validation/`: generated source/count/integrity reports and `web-export.json` performance-size evidence, copied from the analysis build; not raw API responses.

Rebuild and verify locally:

```sh
python3 scripts/fetch_nyc_raw.py
.venv-data/bin/python scripts/build_nyc_data.py
FOODPRINT_VALIDATE_RAW=1 .venv-data/bin/python -m unittest discover -s tests -p 'test_nyc_data_sources.py'
```

`--refresh` deliberately replaces cached public snapshots; a refresh can change retailer data and therefore later routing indices. Coordinate any rebuild with the routing stage. An unchanged cache preserves coordinates, weights, store ordering, and source data; generated timestamps may change.

## Building-footprint source boundary

NYC OTI's official [BUILDING dataset 5zhs-2jue](https://data.cityofnewyork.us/City-Government/BUILDING/5zhs-2jue/about_data) provides multipolygon footprints and public [metadata](https://data.cityofnewyork.us/api/views/5zhs-2jue.json). The Census/SNAP base builder does not incorporate buildings or produce walking routes. A separate routing stage controls any use of municipal footprints, OpenStreetMap streets, neighboring-state coverage, walls, barriers, entrances, and their own snapshot manifests. The source validation above must not be interpreted as validation of route geometry, travel time, or surveyed public access.

## Municipal building geometry and the buffered walking network

The local routing snapshot uses official [NYC BUILDING](https://data.cityofnewyork.us/City-Government/BUILDING/5zhs-2jue) data, with definitions from the [NYC building-footprint metadata](https://github.com/CityOfNewYork/nyc-geo-metadata/blob/main/Metadata/Metadata_BuildingFootprints.md). The selected feature codes are **2100 (building)** and **5110 (garage)**. Placeholders, skybridges, canopies, and cantilever-only features are not reinterpreted as ground-level blocking buildings. Polygon and MultiPolygon geometry, including holes, is retained. A footprint does not identify a publicly usable shop entrance.

The snapshot was completed at **2026-11-05T23:34:05 UTC**; source rows were updated at **2026-11-02T02:08:23 UTC**. All **1,081,997 records** have unique `doitt_id` values and usable selected geometry. The downloader verifies all **55 pages**, their hashes and record counts, the exact filter/order, and unchanged source metadata before and after the download. Seven invalid official geometries were repaired during routing normalization and counted. The ignored manifest is `data/raw/nyc/official-buildings/manifest.json`; the public routing metadata retain source details and integrity records.

Official features replace closed OSM building ways inside the unsimplified Census city boundary. **482,591 outside-city OSM closed building ways** supplement them in the broader buffered source bounding rectangle. The resulting **1,564,588 obstacle features are not a NYC building census**. Checks apply to new endpoint connections, while existing mapped walking topology, including tunnels and covered ways, is retained. Inferred doors and relocated population proxies remain model assumptions.

Matching Geofabrik New York and New Jersey extracts both record **2026-11-03T21:24:23 UTC**. Using only New York would truncate destinations and network west of the city; an investigated smaller NYC extract also did not cover the full buffer. The provider-polygon union is checked against the exact projected city-plus-3km region, with zero uncovered area. Network extraction uses the buffered bounding rectangle; destination membership still uses the exact 3km city buffer. Exact-nearest and complete sparse-OD claims refer to the retained graph and included destination set, not every possible real-world route or food retailer.

## Method definition, time budgets and uncertainty

These are technical facts for the local implementation and student interpretation. They are not a completed course manuscript or observed trip-time study. The website's methodology panel derives its counts from the loaded atlas with `src/lib/methodSummary.js`; its independent-engine numbers are loaded from the matching `benchmark.json`.

### What is estimated

For each origin–store pair, baseline time is the retained legal shortest-distance network path plus the accepted origin/store approaches, divided by **80 m/min (4.8 km/h)**. The signal scenario adds **0, 15, or 30 seconds per mapped traffic signal to each stored path**. This can change which candidate destination has the smallest modeled time, but does not recompute a fastest path under signal waits. Neither the speed nor those delays are calibrated against NYC walking observations. Slope, stair-specific speed, crowding, live signal phases, opening hours and individual mobility are not modeled.

The **15-minute default is an exploratory comparison setting**, chosen to compare the two retailer groups at the same walking-time budget. It is not an empirically established NYC adequacy threshold. The 10/15/20/30-minute results and 0/15/30-second waiting settings are sensitivity scenarios. A conclusion that changes strongly across them should be reported as assumption-dependent.

The frozen scenario record gives the following modeled coverage shares of the same 8,804,190 represented 2020 population weights. The 30-second columns add that wait per mapped signal, not per trip. These values describe sensitivity, not measurements.

| Budget | Supermarket, 0 s/signal | Supermarket, 30 s/signal | Convenience, 0 s/signal | Convenience, 30 s/signal |
| --- | ---: | ---: | ---: | ---: |
| 10 min | 87.1% | 79.5% | 90.6% | 85.9% |
| 15 min | 94.7% | 92.6% | 95.1% | 93.5% |
| 20 min | 97.3% | 96.5% | 97.0% | 96.4% |
| 30 min | 98.5% | 98.3% | 98.5% | 98.2% |

Origin-level nearest times are computed before tract aggregation. The displayed mean is the sum of origin weight × origin nearest time divided by all represented tract weight; a complete mean is withheld if any represented origin lacks a finite value. Access coverage is the weight of qualifying origins divided by **all represented weight**, retaining unknown weight in the denominator. A selected destination's catchment uses the corresponding share for that store alone. Partial tract coverage is therefore meaningful. The maximum 20 displayed representative destination paths control clutter and do not define the computed catchment.

Exact baseline nearest results and sparse alternatives have different scopes. Alternatives are complete to 30 baseline minutes on the retained graph and included retailer set. Because added signal waits are nonnegative, alternatives sufficient for a scenario threshold at or below 30 minutes are retained. A changed-scenario nearest value beyond that scope is censored rather than presented as an exact new nearest time. Missing routes, disconnection and unresolved endpoint access are distinct states.

### Endpoint uncertainty in the frozen NYC atlas

These statistics count records, not individuals. Shifts compare original Census cluster proxies with modeled routing proxies; they are not observed walking distances from a home entrance. Quantiles below are **conditional on a positive recorded shift**, with **one equally weighted observation per relocated origin**, using linear interpolation at index `(n - 1) × p` (Type 7). Zero-shift origins are excluded from these quantiles.

| Origin diagnostic | Frozen value |
| --- | ---: |
| All origin proxies | 10,995 |
| Relocated origin proxies | 7,611 (69.2% of all origins) |
| Median shift among the 7,611 relocated origins | 50.15 m |
| 95th-percentile shift among the 7,611 relocated origins | 113.405 m (113.41 m displayed) |
| Maximum shift among relocated origins | 475.15 m |
| Origins shifted more than 100 m | 813 |
| Origins with an unresolved endpoint approach | 0 |
| Origins disconnected from every included supermarket | 138 |
| Origins disconnected from every included convenience store | 137 |

Having no unresolved origin approaches does not establish observed access accuracy. A resolved proxy can still be in a network component with no included destination. A relocation can change the apparent nearest shop and trip distance. For a relocated origin, route timing begins at the relocated network proxy: the original-to-proxy straight-line shift is not added as a walking segment, because that segment was not established as traversable. Consequently these times must not be described as measured or fully modeled door-to-door trips from the original Census point. The original coordinate, shift and connector status remain available for record-level inspection. High-shift cases merit separate checks before stronger claims are made.

| Store approach status | Included destination records |
| --- | ---: |
| Inferred building-edge approach | 3,466 |
| Geometry-cleared approach | 1,156 |
| Spatial association with a mapped entrance | 72 |
| Unresolved access | 10 |
| Total | 4,704 |

A mapped entrance association is spatial, not field verification of a public shop door. A geometry-cleared segment establishes no intersection with the tested obstacles, not a surveyed right of way. The official footprint constraint concerns newly introduced endpoint approaches; existing mapped topology, including tunnels and covered ways, remains intact. The illustrative unshifted Brooklyn case isolates an actual rejected 15.85 m building-intersecting approach and an accepted 119.466 m approach. Its **103.616 m approach correction must not be attributed to the entire network/direct trip gap**.

### Evidence and remaining checks

The frozen build checks 21,715 nearest paths and reports zero retained-approach intersections with the tested obstacles. The bounded Valhalla comparison returns **12/12 routes**, with a **0.344965-minute mean absolute difference** (0.345 displayed), using matched modeled endpoints and 4.8 km/h. Both engines share OpenStreetMap. This is a computational/independent-engine plausibility check, **not field timing, calibration, or measured prediction accuracy**. No field walking-time observations have been supplied.

Useful additional checks include inspecting origins shifted more than 100 m, inferred building-edge store approaches and source disagreements; repeating conclusions across budget and waiting scenarios; and reporting genuine field measurements separately if collected. These are evaluation suggestions, not claims that a field study has already occurred.

References supporting interpretation are already recorded in `docs/research/foodprint-methods-references.bib`: Graser on obstacle-aware open-space routing (a more extensive method than this endpoint check), Virkler on walking versus intersection delay, and Apparicio et al. on accessibility measures and geographic aggregation. Those papers do not supply fitted NYC speed or delay coefficients for this build.

### Follow-up method audit, 6 November 2026

See [method evidence and reproduction notes](nyc/method-evidence-20261106.md) for the six prioritized references, their limits, and the new 48-row descriptive origin-shift diagnostic. This diagnostic does not reroute alternative origins or estimate the effect of relocation. Timing begins at the relocated proxy and excludes the original-to-proxy displacement. All population weights remain in coverage denominators.

Destination flow lines are display samples. The revised sampler preserves a minimum-cost path for each supported signal-wait setting before adding geographic representatives. `scripts/audit_route_coverage.py` checks path availability against the complete bounded OD for all 18 budget/wait combinations; it does not substitute for geometry validation or field measurements.
