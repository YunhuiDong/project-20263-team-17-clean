# NYC data and reproducibility

The app loads optimized derived assets from `public/data/nyc/`, with detailed analysis and geometry requested only when needed. Full local analysis exports live in ignored `data-cache/nyc/full-export/`. The complete source audit, queries, counts, vintages, exclusions, and category definitions are in [docs/nyc-data-sources.md](../docs/nyc-data-sources.md).

- `scripts/build_nyc_data.py`: Census city/tract/block sources, population-preserving clusters, and buffered USDA destinations.
- `scripts/fetch_nyc_buildings.py`: version-bound municipal building/garage pages, unique IDs, geometry checks, and hashes.
- `scripts/nyc_routing.py`: matching NY/NJ extracts, directed graph in EPSG:32618, endpoint checks, nearest results, sparse alternatives, and lazy geometry. It configures the shared algorithms in `scripts/routing_core.py` for the NYC projection, inputs, and outputs.
- `scripts/validate_nyc_exports.py`: complete exported route consistency checks.
- `scripts/benchmark_nyc_routes.py`: bounded independent-engine comparison, not field observations.
- `scripts/fetch_nyc_raw.py`: verified download or local/cloud copy of the externally stored frozen sources.
- `public/data/nyc/`: optimized derived files loaded by the deployed app.
- `data-cache/nyc/full-export/`: ignored full analysis, intermediate validation and route geometry exports.
- `docs/nyc/validation/`: small generated audit summaries; `web-export.json` records shipped/initial-request sizes and display encoding. These are analysis reports, not downloaded source responses.
- `data/raw/nyc/`: ignored source queries, official building pages, NY/NJ PBFs, provider polygons, and geometry/graph caches.

Every populated block contributes its entire `POP100` to one of up to five spatial clusters per tract. Representatives are actual block internal points nearest weighted cluster centres. All **8,804,190** population weights are conserved, including unselected points and unresolved routing origins. Zero-population tracts remain visible as no-data. The weighted mean block-to-representative radius is **45.8 m**; clustering remains an approximation.

Municipal Polygon/MultiPolygon buildings and garages replace closed OSM building ways **inside NYC**. OSM closed ways remain outside. Checks apply to new endpoint segments while preserving mapped pedestrian topology, including tunnels. A footprint does not prove a public door. Mapped entrances, inferred approaches, relocated proxies, and unresolved cases have distinct statuses.

Times assume **4.8 km/h** and optional **0/15/30 seconds per mapped signal** on the existing shortest-distance route. Sparse rows are `[storeIndex, baselineMinutes, distanceM, signalCount, directDistanceM]`. Exact nearest results can exceed the sparse 30-minute budget. Missing sparse pairs do not prove disconnection. Unknown weights remain in coverage denominators; incomplete tract minute means are withheld.

Follow the sequential rebuild commands in the [root README](../README.md). Refreshing sources requires rebuilding downstream routes, figures, and results. Computational checks are not field passability or measured travel-time validation. Preserve OSM ODbL and other source notices.

The active source tree contains the NYC study. Superseded local city data must not be treated as NYC results. The branch/tag cleanup has been published. Teammates must use a fresh clone; see [the cleanup record](../docs/repository-cleanup.md) for validation and the GitHub-managed PR-reference boundary.

## Method and uncertainty record

The complete [NYC method and uncertainty notes](../docs/nyc-data-sources.md#method-definition-time-budgets-and-uncertainty) define the estimate, population denominator, scenario budget and validation boundary. The website's Method & sources dialog shows the same model assumptions and derives uncertainty counts from the loaded atlas through `src/lib/methodSummary.js`.

The 15-minute default is an exploratory shared comparison budget, not a calibrated NYC adequacy standard. Inspect 10/15/20/30-minute budgets and 0/15/30-second signal waits before describing a pattern as robust. Waiting can change the preferred destination among stored candidates; it does not recompute each candidate's path to minimize travel time.

In the frozen atlas, **7,611 / 10,995 origins (69.2%)** use relocated network proxies. Among those **positively shifted origins only**, the unweighted median shift is **50.15 m**, p95 is **113.405 m**, and the maximum is **475.15 m**; **813** origins move more than 100 m. Quantiles linearly interpolate at `(n - 1) × p`; these are record-level geometric diagnostics, not resident-weighted travel errors. There are zero unresolved origin approaches but 138 supermarket and 137 convenience nearest searches are disconnected. Those are different states. For a relocated origin, time begins at the network proxy; its original-to-proxy straight-line shift is not added as an assumed walking segment.

Store status counts are **3,466 inferred building-edge**, **1,156 geometry-cleared**, **72 mapped-entrance associations**, and **10 unresolved**. None of those statuses establishes a field-verified public entrance. Building obstacles constrain new endpoint connectors while mapped pedestrian topology remains intact. The shared-OSM 12-route Valhalla comparison's 0.345-minute mean absolute difference is a plausibility measure, not observed walking-time accuracy. Field observations remain unsupplied.

## Shared raw snapshot

All raw/downloaded records are external to Git, including small Census/SNAP responses and reference-routing responses. See [`RAW_DATA.md`](RAW_DATA.md) for source terms, storage, authentication and rebuild instructions. Run `python3 scripts/fetch_nyc_raw.py` to fetch and checksum-verify the frozen release, or supply `--archive` / `--url` for a local or shared-cloud copy of the same ZIP. Exact hashes are recorded in [`nyc-raw-snapshot.json`](nyc-raw-snapshot.json). Both `data/raw/` and `data-cache/` are ignored; the website needs only the optimized `public/data/nyc/` assets.
