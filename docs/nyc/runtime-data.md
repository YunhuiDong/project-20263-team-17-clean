# Browser data export

The source downloads and the complete routing working export are local, ignored inputs. `scripts/build_nyc_data.py` and `scripts/nyc_routing.py` write to `data-cache/nyc/full-export/`. The routing build then runs `node scripts/export_nyc_web.mjs`; that command can also regenerate the browser assets from an existing full export without rerunning routing.

The exporter preserves the frozen 4.8 km/h distance model, endpoint choices, all origin population weights, all 1,043,505 bounded origin–destination tuples, and the existing six budgets and three signal-wait settings. It changes serialization and moves repeated analysis work out of the browser.

| Browser request | Contents | Loading policy |
| --- | --- | --- |
| `atlas.json` | Administrative tract polygons, boundary, destination search/marker fields, metadata and the precomputed method summary | First load |
| `scenarios/{budget}-{wait}.json` | Population-weighted tract, borough and city metrics for the selected setting | One of 18 files at a time |
| `tracts/{geoid}.json` | Selected tract origins, their complete bounded OD candidates and exact nearest summaries; local representative paths, buildings and access points | Selected tract only |
| `routes/{storeId}.json` | At most 20 representative paths, local buildings/access points, sparse catchment contributions and exact nearest-time patches for hypothetical closure | Selected or excluded store only |
| `benchmark.json`, `validation.json` | Small derived evidence linked from the methodology dialog | On demand |

Tract, city and borough metrics are computed offline by the same `buildTractMetrics`, `summarizeAtlas` and `summarizeBoroughs` functions used by the original analysis. Destination chunks contain a sparse contribution for each relevant OD pair and an 18-bit mask for lost coverage, alternatives and choice counts. A closure combines those contributions with precomputed nearest-time patches for affected tracts. The browser does not scan the citywide OD table for each interaction.

Route records are columnar arrays; their field names appear once per chunk in `routeColumns`. Rendered path coordinates and footprint rings use signed delta-varint strings at six decimal places, decoded by `decodeWebDetail`. Tract and boundary polygons are rounded to the same precision. The maximum rounding displacement in NYC is below 0.08 m. These display encodings do not recompute network lengths or travel times. Overview destinations keep only fields used for map markers, filtering, search and access status. Repeated footprint source attributes and unused access-point attributes are removed from the display chunks. The full analysis export retains the original geometry and provenance locally.

The browser caches requests, limits unused detail entries and cancels a request only after its last consumer releases it. Loading and failed states are shown explicitly; a missing scenario is not displayed as zero access. Local analysis rows are reconstructed only for the selected tract, preserving origin inspection, matching network/direct comparisons, catchments, closure, CSV export and the rejected building-connector example.

Run `python3 scripts/validate_nyc_exports.py` to check all serialized OD records and decoded path endpoints. It also recomputes every one of the 18 scenarios from the shipped tract chunks, checks every destination contribution and its 18 scenario masks, and compares 19 store-removal cases and 18 catchments with the complete authoritative model. `python3 scripts/audit_route_coverage.py` checks representative-path availability for all 18 settings. These checks require no raw downloads. They establish consistency with the model, rather than observed walking-time accuracy.

File-size and model-regression evidence is in [validation/web-export.json](validation/web-export.json), [validation/export-validation.json](validation/export-validation.json), [validation/model-invariance-validation.json](validation/model-invariance-validation.json) and [validation/route-coverage-validation.json](validation/route-coverage-validation.json). Browser timings depend on device and network; measured local timings are reported separately.
