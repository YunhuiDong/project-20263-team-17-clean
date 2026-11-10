# Foodprint — New York City Tract Walking Access

Foodprint compares modeled walking access to SNAP-authorized supermarkets/large stores and convenience stores across **all five NYC boroughs**. A Census-tract choropleth links population-weighted access, direct-versus-network comparisons, destination catchments, and inspectable routes. This repository contains the NYC study.

**[Open the interactive atlas](https://dsci-554.github.io/project-20263-team-17/)**. Pushes to `main` run the project checks and deploy the website through GitHub Actions after those checks pass.

## Run locally

Use Node.js 24 or newer and npm, from the repository root:

```sh
npm ci
npm run dev
```

Open the Local URL printed by Vite, normally **http://127.0.0.1:5173/**. Vite selects another port if one is occupied.

```sh
npm test
npm run build
npm run preview
```

Production assets are written to `dist/` and include the NYC dataset. Basemap tiles require an Internet connection. Analysis and lazy routes are static assets, with no paid routing API calls from the website.

## Explore

- **Walking time:** tract-level weighted estimated minutes to each origin's nearest included retailer; switch between the two store groups.
- **Direct vs network:** compare the same origin/destination pairs, then inspect an actual route. The plot starts with a 0–30-minute display window and offers the full range, explicit outside-window/incomplete counts, and values for a selected point outside the window. Display range does not change the walking budget. Direct proximity is a geometric baseline.
- **Nearby choices:** change the 5–30-minute budget to distinguish one nearby shop from multiple alternatives.
- **Borough comparison:** compare both store groups with a common percentage scale and denominator.
- Select a tract for weighted population-cluster origins, or a destination for its catchment and representative routes. The active catchment has a separate 0–100% reached-weight scale; no population, unresolved destination access, and an unavailable destination are separate states.
- Toggle buildings and entrances. When supplied, a red line is an obstacle-intersecting nearest-node shortcut that was **rejected**, not a route used by the model.
- Add 0, 15, or 30 hypothetical seconds per mapped signal. These apply to the existing shortest-distance route; they are unobserved sensitivity assumptions, not a re-optimized fastest route.
- Test a retailer's hypothetical unavailability, search, and export current tract values as CSV. Missing replacement geometry is not presented as an old route.

## Frozen study scope

The base contains **2,327 canonical 2020 Census tracts**: **2,292 populated** and 35 zero-population no-data tracts. **30,696 populated blocks** contribute to **10,995 spatial cluster origins**, conserving all **8,804,190 Census 2020 population weights**. These are older population proxies, not measured current residents or trips.

The city-plus-**3 km buffer** includes **4,704 SNAP destinations**: **1,385** supermarket/large-store records (`Supermarket` and `Super Store`) and **3,319** `Convenience Store` records. Of these, 4,277 lie inside NYC. The separate `Grocery Store` category, other categories, and non-SNAP retailers are excluded; these are not all bodegas or food shops.

Sources:

- [Census TIGERweb 2020](https://tigerweb.geo.census.gov/arcgis/rest/services/Census2020/tigerWMS_Census2020/MapServer): same-vintage NYC place boundary, five-county tracts, blocks, internal points, and `POP100`.
- [USDA current-authorized SNAP retailer service](https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0): exact included categories and buffered destinations.
- Matching [New York](https://download.geofabrik.de/north-america/us/new-york.html) and [New Jersey](https://download.geofabrik.de/north-america/us/new-jersey.html) OSM extracts: network, access restrictions, barriers, entrances, and signals. Both are needed for the western buffer.
- Official [NYC BUILDING](https://data.cityofnewyork.us/City-Government/BUILDING/5zhs-2jue): **1,081,997 building/garage Polygon or MultiPolygon records**, feature codes 2100/5110, replacing OSM buildings inside NYC. Closed OSM building ways provide outside-city context.

Distances use **EPSG:32618**. See [the NYC source audit](docs/nyc-data-sources.md) and [data/README.md](data/README.md) for vintages, exclusions, population accounting, and exact source queries.

## Model and visual challenges

The directed walking graph respects mapped pedestrian access and barriers. `scripts/routing_core.py` contains the shared graph, access-resolution, and route-export algorithms; `scripts/nyc_routing.py` supplies NYC geography, multi-state inputs, and official building geometry. New endpoint segments are checked against available buildings, walls/fences, and blocked-node buffers. Mapped entrances passing model filters are preferred; inferred building-edge approaches, relocated population proxies, and unresolved access remain explicit. Geometry checks do not certify public doors or rights of way. Existing mapped tunnels and covered walkways retain their topology.

Baseline time is route distance including approaches divided by **80 m/min (4.8 km/h)**, an assumption rather than a locally calibrated prediction. Origin-level nearest times and alternative counts are calculated first, then aggregated with population weights. Unknown weights remain in coverage denominators; incomplete tract minute means are withheld. Exact nearest results and 30-minute sparse alternatives have different scopes.

1. **Primary:** explain mismatches between direct proximity and modeled access using matched comparisons linked to local route/building evidence; retain alternatives as a separate dimension.
2. **Reachability:** keep a full-city tract choropleth and converging routes legible using destination catchments, layer controls, budget filtering, and progressive detail.

The model does not measure affordability, inventory, food insecurity, wheelchair accessibility, opening hours, slope-specific speed, real signal phases, or current passability. Computational checks establish consistency with inputs. Independent-engine comparisons still share OSM and are not field validation.

## Verified NYC results

At a 15-minute budget and zero added signal wait, modeled coverage is **94.7%** for supermarkets/large stores and **95.1%** for convenience stores, using all retained 2020 population weights as denominators. Borough differences are substantial: Staten Island is **60.5% / 62.8%**, while Manhattan is approximately **99.0% / 99.0%**. These are conditional geographic model outputs, not observations of current residents.

The build contains **1,043,505** sparse OD pairs. All **7,031** lazy chunks, **108,074** exported paths, and **6,784,017** vertices pass export checks. Nearest-path checks cover **21,715** paths and **469,280** graph edges; the maximum distance-accounting difference is **0.001 m**. Retained endpoint approaches have zero tested obstacle conflicts. All 10,995 origins have a modeled access approach; 10 of 4,704 destinations remain unresolved. Disconnected nearest states remain distinct from unresolved access.

A bounded 12-case Valhalla pedestrian comparison covers both groups in all five boroughs and returns **12/12** routes, with a **0.345-minute mean absolute model difference**. Both engines use OSM and matched modeled endpoints: this is a plausibility comparison, not measured travel-time accuracy. See `public/data/nyc/validation.json`, `export-validation.json`, `benchmark.json`, and `results-summary.json`.

## Reproduce and verify

```sh
python3 -m venv .venv-data
.venv-data/bin/pip install -r scripts/requirements-data.txt
.venv-data/bin/python scripts/build_nyc_data.py
.venv-data/bin/python scripts/fetch_nyc_buildings.py
.venv-data/bin/python scripts/nyc_routing.py
python3 scripts/validate_nyc_exports.py
.venv-data/bin/python scripts/benchmark_nyc_routes.py --limit 12
node docs/nyc/review/export-results.mjs
```

Run sequentially: routing consumes the frozen base and verified building snapshot. Large downloads and routing take longer than the website build. Normal runs reuse pinned caches. Deliberate source refreshes require rebuilding calculations, figures, and claims together. Small raw source responses and provenance records are tracked under [`data/raw/nyc/`](data/raw/nyc/README.md). The complete frozen raw snapshot, including the large OSM extracts and building pages, is available in the [NYC data release](https://github.com/DSCI-554/project-20263-team-17/releases/tag/nyc-data-2026-11-05). See the raw-data README for checksum-verified restoration; generated caches remain local. The building downloader verifies pagination, geometry, unique IDs, source stability, and per-page hashes.

```sh
.venv-data/bin/python -m unittest discover -s tests -p 'test_nyc_*.py'
npm test
npm run build
```

Exports under `public/data/nyc/`: `atlas.json`, `tracts/{geoid}.json`, `routes/{storeId}.json`, source manifests, `validation.json`, `benchmark.json`, and `results-summary.json`.

To reproduce the selected building-access evidence figure after exporting the results:

```sh
.venv-data/bin/pip install -r scripts/requirements-figures.txt
.venv-data/bin/python scripts/plot_nyc_access_evidence.py
```

## Research and student materials

[Verified references](docs/research/foodprint-methods-references.bib) support barrier-aware access, time assumptions, and tract aggregation. The [NYC workflow PNG](docs/nyc/foodprint-workflow.png) explains the computation. Earlier local evidence PDFs, slides, and an LNCS source ZIP contain **facts, figures, and student writing prompts**; these supporting frameworks are separate from the current manuscript.

The current local [paper PDF](paper.pdf) is the five-page manuscript exported from the team's Overleaf project. [SUBMISSION.md](SUBMISSION.md) contains the team names, USC emails, artifact links, and contribution entries, including links to the shared Google Slides presentation and YouTube demonstration. Before submitting, commit the intended versions of these files and verify that the linked materials are accessible and consistent.

The [earlier technical handoff](docs/student-handoff.md) records the supporting workflow; its dated completion checklist does not describe the current submission status.

Generated review PDFs, slide renders, screenshots, the LNCS source framework, and machine-specific presentation tooling stay local and are ignored by Git until explicitly selected for sharing. The root `paper.pdf` is the submission artifact. The website build includes the NYC application and static analysis data. The original assignment and rubric are preserved, and previous commits remain in the repository history; superseded city datasets, code, drafts, and preview images have been removed from the current source tree.

OSM-derived data require [OpenStreetMap attribution and ODbL compliance](https://www.openstreetmap.org/copyright). Preserve other source notices; do not invent licenses for unspecified public datasets. Software and data licenses are separate.
