# Foodprint - Los Angeles Tract Walking Access

Foodprint examines walking access to SNAP-authorized supermarkets, large stores, and convenience stores across the **City of Los Angeles**, including the San Fernando Valley and Harbor area. Its main map is a **census-tract choropleth**, with linked comparisons of direct proximity and network access, destination catchments, and selected walking routes. Santa Monica's original grid experiment remains archived in the legacy data files; its statistics do not describe this citywide study.

## Run locally

Use the latest supported Node.js LTS release (Node 24 or newer), npm, and Chrome. The React application and `package.json` are at repository root. Bootstrap is an installed dependency.

```sh
npm ci
npm run dev
```

Open the Local URL printed by Vite, normally http://127.0.0.1:5173/.

```sh
npm test
npm run build
npm run preview
```

The production output is `dist/`. Public OpenStreetMap basemap tiles require an Internet connection. The analysis and selected route files are static assets; the deployed app does not make paid routing API calls.

## Explore

- Start with **Walking time**, showing tract-level estimated minutes to the nearest included retailer. Choose the supermarket/large-store or convenience group.
- Compare **Direct vs network** to inspect the difference between geographic proximity and the modeled route. The linked scatterplot uses direct and network estimates for the same selected nearest destination, rather than comparing two unrelated stores.
- Inspect **Nearby choices** and vary the 5-30-minute budget. Proximity to one shop and the availability of substitutes are separate measures.
- Click a tract to inspect its population-cluster origins, modeled access, and sampling/access coverage. Origins with unresolved access remain explicit unknowns.
- Click a destination for its tract catchment and representative routes. Toggle tracts, stores, routes, and available building/entrance context.
- Set the mapped-signal waiting scenario to 0, 15, or 30 seconds per signal. These are **unobserved sensitivity assumptions**, applied to the existing shortest-distance route; they do not simulate signal phases or compute the fastest route under each delay.
- Test a single retailer's hypothetical unavailability, search stores, inspect ranked differences, and export the current tract analysis as CSV. If an alternative route is not stored, the app must not display a stale route as the replacement.

Route geometry and local building context load on demand, so the initial view need not download every citywide path.

## Data and calculation

The source preparation uses official Los Angeles municipal geometry, canonical **2020 Census tracts and populated blocks**, and the USDA current-authorized SNAP retailer service. The routing build uses an OpenStreetMap Southern California extract, restricted to the study region and a 3 km buffer.

The frozen source build includes **1,215 city-intersecting tract polygons**, of which **1,115** contain selected populated blocks. It represents **23,842 populated block internal points** using **5,483 spatial cluster representatives**, retaining all **3,898,740** selected 2020 population weights. The 100 tracts without selected population remain visible as no-data areas. The retailer snapshot includes **2,395 destinations** (643 supermarket/large-store and 1,752 convenience), with 1,624 inside the city. Routing access checks can mark a proxy or destination unresolved; they must not silently erase its weight.

These are **2020 population proxies**, not counts of current residents or observed individual trips. City membership is assigned using each block's internal point; border-block populations are not split spatially. Every tract uses up to five population-weighted spatial clusters, represented by actual block internal points. All selected block population is assigned to clusters, including blocks not chosen as representatives. A small number of unpopulated intersection slivers under 1,000 m² are excluded as boundary precision artifacts. Read [data/README.md](data/README.md) and `public/data/la/atlas.json` for source details and limitations.

The walking network respects mapped pedestrian access and node barriers. New origin/destination connections are checked against available building footprints and linear barriers. Mapped entrances passing the model's access filters are preferred; their association with a shop is spatial, not field verified. A building-edge inference is explicitly distinguished from a verified door, and population-proxy relocations are disclosed. Existing mapped tunnels and covered ways retain their topology.

Baseline time is the modeled legal shortest-path length and applicable approach length divided by **4.8 km/h**. A separate optional waiting scenario uses mapped signal counts. Speed, waiting, and the default 15-minute budget are scenario assumptions, not locally calibrated predictions. Nearest-group computations and 30-minute sparse catchment calculations are distinguished; exceeding a calculation budget is not equivalent to having no route.

The two visualization challenges are:

1. **Primary:** reveal the mismatch between direct proximity and modeled network access, while retaining alternatives as a separate access dimension.
2. **Reachability:** keep a tract choropleth and converging paths legible together, with destination catchments, filtering, and progressive detail.

The model does not establish food affordability, inventory, nutritional quality, household food insecurity, or wheelchair accessibility. It does not model opening hours, capacity, local signal schedules, slope-dependent speed, or live road closures. Incomplete OSM data, inferred approaches, clustered origins, and older population weights remain sources of uncertainty. Computational consistency checks are not field validation.

## Verified build and model checks

The current build contains 143,084 sparse OD pairs. Computational checks cover 10,785 nearest paths and 387,172 path edges, with a maximum distance-accounting difference of 0.001 m; all 10,300 nearest results inside the 30-minute sparse budget agree. Approach checks find no retained intersections with the tested buildings, walls, or conservative blocked-node buffers. These are input-consistency checks, not field certification.

At 15 minutes and zero added signal waiting, modeled coverage is 66.6% of represented 2020 population weights for supermarkets/large stores and 85.0% for convenience stores. Adding a hypothetical 30 seconds per mapped signal changes these to 60.5% and 83.0%. The three unresolved origins retain 531 weights in the denominator. A 12-route comparison against the Valhalla pedestrian engine has a mean absolute time difference of 1.07 minutes; the shared OSM source and modeled endpoints mean this is only a plausibility comparison. See `public/data/la/validation.json`, `benchmark.json`, and `results-summary.json` for records.

## Rebuild data

```sh
python3 -m venv .venv-data
.venv-data/bin/pip install -r scripts/requirements-data.txt
.venv-data/bin/python scripts/build_la_data.py
.venv-data/bin/python scripts/la_routing.py
```

For a deliberate new OSM snapshot, use `scripts/la_routing.py --refresh-network`; normal builds reuse the pinned extract and geometry cache. Run `python3 scripts/validate_la_exports.py` for the independent exported-chunk check and `.venv-data/bin/python -m unittest discover -s tests -p 'test_la_routing.py'` for routing semantics. Cached source files live under `data/raw/la/`; large raw extracts are excluded from Git. Source data acquisition can take longer than a normal website build. Do not refresh a source snapshot and retain old statistics or screenshots.

The legacy Santa Monica builder, `scripts/build_data.py`, is retained for provenance and does not produce the new atlas. It should not be used to overwrite the citywide outputs.

## Hosting and repository

GitHub Actions builds and deploys `main`/`master` pushes using `.github/workflows/deploy.yml`. In repository Settings > Pages, select GitHub Actions. The configured public URL is:

https://dsci-554.github.io/project-20263-team-17/

Local and production builds use the appropriate Vite base path. A workflow and URL configuration do not themselves prove that a specific release has deployed; inspect the completed deployment.

```text
src/                              React interface, deck.gl map, linked comparison
scripts/build_la_data.py           City, tract, population-cluster and retailer inputs
scripts/la_routing.py        Pedestrian network, access audit, times and route chunks
public/data/la/atlas.json          Current citywide analysis
public/data/la/routes/             On-demand destination route files
public/data/la/tracts/             On-demand tract route files
public/data/la/source-validation.json  Source and population-weight checks
data/raw/la/                      Cached source snapshots (large files ignored)
docs/research/                    Verified bibliography for method choices
docs/student-handoff.md           Remaining student-authored course work
paper-drafts/foodprint-overleaf/   AI-assisted discussion draft, not final submission
```

## Sources and course artifacts

Sources include the [Los Angeles Bureau of Engineering boundary](https://services1.arcgis.com/tzwalEyxl2rpamKs/ArcGIS/rest/services/Los_Angeles_City_Boundary/FeatureServer/0), [Census TIGERweb 2020](https://tigerweb.geo.census.gov/arcgis/rest/services/Census2020/tigerWMS_Census2020/MapServer), [USDA SNAP data](https://www.fns.usda.gov/snap/retailer-locator), and [OpenStreetMap](https://www.openstreetmap.org/copyright). Preserve source notices. OSM-derived data are subject to ODbL; other sources' metadata do not all specify a named license. Software licenses apply independently.

The original assignment, rubric, submission template, and root `paper.pdf` are retained. The course requires students to write the submitted paper, slides, narration, and individual contribution statements in their own words. AI-assisted working material is marked accordingly. No field observation, authorship, or student contribution should be inferred from an automatically generated asset.

## Discussion material

- [Deployed citywide atlas](https://dsci-554.github.io/project-20263-team-17/)
- [Overleaf discussion draft](https://www.overleaf.com/project/6aea5e6c1fca29e95161fdcc/share#54808c635b1c10017d58e896a2ef5f35366b19555c4ebdfc) (5 pages, author information pending)
- [Google Slides discussion draft](https://docs.google.com/presentation/d/1DaF37p7xh_Dg8EBcJBOSIwwQqdfpodra5PrAKh3_pys/edit) (8 slides, read-only link sharing enabled)
- [Project overview PDF](output/pdf/foodprint-project-overview.pdf) (7 pages)
- [LNCS discussion PDF](output/pdf/foodprint-lncs-working-draft.pdf)
- [Updated workflow PNG](docs/foodprint-flowchart.png)
- [Overleaf source ZIP](output/overleaf/Foodprint-LNCS-Working-Draft.zip)

These are AI-assisted discussion materials, not the student-authored submission. Author details and student-written content were intentionally deferred. The root paper PDF and video link remain pending; the submission template contains only known project metadata and verified artifact links. See [the handoff](docs/student-handoff.md) and [validation record](docs/validation/release-checks.json).
