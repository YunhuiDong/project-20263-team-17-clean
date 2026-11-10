# New York City raw inputs: fetch locally

Raw data, downloaded query responses, publisher metadata, reference-routing
responses, and rebuildable caches are not stored in Git. The entire `data/raw/`
folder is ignored. Clone the code and optimized web assets; fetch analysis inputs
only when rebuilding or inspecting source records.

The frozen inputs used in the study are kept externally in the
[NYC raw-data release](https://github.com/DSCI-554/project-20263-team-17/releases/tag/nyc-data-2026-11-05).
The tracked [snapshot manifest](nyc-raw-snapshot.json) contains the archive URL
configuration, exact byte sizes, and SHA-256 hashes, not downloaded source records.
The archive is **787,929,277 bytes** and expands to **1,155,629,193 bytes** across
94 files. It is unnecessary for running the website.

To inspect the Data section without downloading the archive, use the small
generated [source manifest](../docs/nyc/validation/source-manifest.json),
[source validation summary](../docs/nyc/validation/source-validation.json), and
[geography comparison](../docs/nyc/validation/geography-comparison.json). They
record provenance and derived checks, rather than the downloaded source rows.

## Reproduce the frozen analysis

From the project root:

```sh
python3 scripts/fetch_nyc_raw.py
```

The helper downloads the release asset to ignored `data-cache/nyc/raw-snapshot/`,
verifies the complete archive and every member, then restores original paths
under ignored `data/raw/nyc/`. Matching files are reused; conflicting local files
are preserved and reported. A bad or incomplete download is never extracted.

For a private course repository, set `GITHUB_TOKEN` in your shell environment
using an account with repository access. No token belongs in code or documents.
Alternatively, download **foodprint-nyc-raw-snapshot.zip** from the release's
**Assets** section while signed in, then copy it locally:

```sh
python3 scripts/fetch_nyc_raw.py --archive /path/to/foodprint-nyc-raw-snapshot.zip
```

An accessible direct-download URL for an identical copy in shared cloud storage
can also be used:

```sh
python3 scripts/fetch_nyc_raw.py --url 'https://your-shared-storage/snapshot.zip'
```

The same checksum contract applies to all three methods. Do not substitute a
Google Drive/Box preview page for a direct file-download URL. Use `--verify-only`
to verify without extracting. The offline restoration helper remains available as
`python3 scripts/restore_nyc_raw.py /path/to/foodprint-nyc-raw-snapshot.zip`.
GitHub's automatic **Source code** ZIP does not contain the external raw archive.

After fetching, follow the sequential analysis commands in the
[root README](../README.md). Source integration tests are explicit because a
normal clone has no raw inputs:

```sh
FOODPRINT_VALIDATE_RAW=1 .venv-data/bin/python -m unittest discover -s tests -p 'test_nyc_data_sources.py'
```

These tests also require the ignored `data-cache/nyc/full-export/` produced by a
local analysis build. Without the environment flag they report a skip; with the
flag, missing inputs or hash differences fail the check. The download/restoration
unit tests use tiny temporary ZIPs and a local HTTP server, not the large dataset.

## What the external snapshot contains

All paths below are relative to local `data/raw/nyc/` after restoration.

| Files | Original source and scope |
| --- | --- |
| `city.geojson`, `census_tracts.geojson`, `populated_blocks.json` | Census TIGERweb 2020: NYC place boundary, 2,327 canonical tracts, and attributes/internal points for 30,696 positive-population blocks |
| `snap_retailers_all_categories.geojson` | USDA SNAP query response: 10,296 records across all returned categories in the surrounding query envelope, before exact-buffer/category filtering |
| `nyc_planning_2020_tract_ids.json` | NYC Planning's separate 2,325-tract comparison source |
| `*_metadata.json`, `*.source.json` | Publisher metadata, exact queries, retrieval timestamps, and source hashes |
| `new-york-latest.osm.pbf`, `new-jersey-latest.osm.pbf` | Matching Geofabrik state extracts with OSM timestamp `2026-11-03T21:24:23Z` |
| `new-york.poly`, `new-jersey.poly` | Geofabrik coverage polygons used in the buffered-source audit |
| `official-buildings/page-*.geojson` | 55 NYC OTI pages containing 1,081,997 building/garage features, codes 2100 and 5110 |
| `official-buildings/inputs.json`, `metadata.json`, `manifest.json` | Municipal source definition, page counts, identifiers, and exact page hashes |
| `network_source.json` | Generated provenance and buffered-source coverage record |
| `benchmark/*.json` | Twelve cached Valhalla requests/responses for public model endpoints; modeled reference estimates, not observed trips |

The immutable archive also contains the original source README. Its old statement
that small inputs are tracked describes the earlier storage arrangement and is
superseded by this document. Its bytes and hash remain frozen. Rebuildable pickle
caches are excluded and regenerated locally.

## Coordinating the history cleanup

The local cleanup must cover all branches and the `nyc-data-2026-11-05` tag, not
only `main`; an old tag can keep raw blobs reachable. When a coordinated remote
history replacement is approved, remap that release tag to its cleaned commit
while retaining the external archive asset. The archive checksum does not change.
The manifest's `studyCommit` is the original pre-cleanup provenance identifier.
Do not reuse an old clone to push after cleanup; every teammate must clone again.
No remote branch, tag, release asset, or sharing setting is changed by the fetch
helpers or these local instructions.

Check the next commit's tracked paths with
`python3 scripts/check_repository_data.py`. Both CI workflows run this check.
After cleanup, run `python3 scripts/check_repository_data.py --history` in the
final clone to check every reachable branch and tag, including raw paths deleted
from the current tree. The guard is read-only and allows derived public web
assets; it is a path policy, not an automatic determination of every dataset's
origin.

## Fetch fresh data from the original publishers

For a new study snapshot rather than an exact reproduction, the existing builders
fetch from the official endpoints recorded in
[the source and method audit](../docs/nyc-data-sources.md):

- `scripts/build_nyc_data.py --refresh`: Census TIGERweb and USDA queries.
- `scripts/fetch_nyc_buildings.py`: NYC OTI building/garage pages and version checks.
- `scripts/nyc_routing.py`: Geofabrik New York and New Jersey extracts and coverage polygons.

Inspect each script's `--help` and use the sequential rebuild in the root README.
A fresh publisher response may change shops, geometry, row order, and routing;
rebuild all downstream analysis, figures, and web exports together. The
`*-latest` archive filenames are the names at acquisition, not permission to mix
today's network with the frozen analysis. Do not change manifest checksums merely
to accept different bytes.

## Attribution and source terms

- **OpenStreetMap:** © OpenStreetMap contributors. State extracts and OSM-derived
  data are under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
  See [OSM copyright](https://www.openstreetmap.org/copyright). Extracts and coverage
  polygons were obtained from [Geofabrik](https://download.geofabrik.de/).
- **Census:** U.S. Census Bureau, Census 2020 / TIGERweb. Keep the downloaded
  service metadata and provenance URLs when sharing derived analysis.
- **USDA:** USDA Food and Nutrition Service, current-authorized SNAP retailer
  service. Captured metadata does not specify a named license; no substitute
  blanket license is asserted. Source URL, query, timestamps and metadata remain
  available in the external snapshot.
- **NYC municipal/planning data:** NYC OTI / NYC Open Data and NYC Department of
  City Planning. Retain publisher metadata and notices. See the
  [BUILDING dataset](https://data.cityofnewyork.us/City-Government/BUILDING/5zhs-2jue)
  and [publisher terms](https://opendata.cityofnewyork.us/overview/#termsofuse).
- **Valhalla:** Cached estimates use public model endpoints and an
  [OSM-based routing engine](https://valhalla.github.io/valhalla/). They do not
  establish measured walking times, public entrance access, or calibrated accuracy.

Each source retains its own terms. The software license does not license all
datasets. The website loads only derived, optimized assets in `public/data/nyc/`.
