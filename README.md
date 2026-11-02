# Foodprint — Santa Monica Food Access Atlas

An interactive comparison of walking access to SNAP-authorized supermarkets, large stores and convenience stores in Santa Monica. The atlas compares nearest walking time, the number of nearby alternatives, and the effect of a hypothetical supermarket closure.

## Run locally

Use Node.js 24 or a newer supported LTS release, and npm. GitHub Actions selects the latest LTS. The React application and `package.json` live at the repository root. Bootstrap is installed as a dependency.

```sh
npm ci
npm run dev
```

Open the Local URL printed by Vite, usually http://127.0.0.1:5173/.

```sh
npm test
npm run build
npm run preview
```

The production build is in `dist/`. No API key, backend, or online routing service is required. The basemap uses public OpenStreetMap raster tiles and needs network access. The analysis itself is bundled static data.

## Explore

- Adjust the walking budget from 5 to 30 minutes. Both retail categories use the same network, speed and threshold.
- Switch between walking time, access difference, and nearby supermarket choices. The difference is supermarket minutes minus convenience-store minutes; negative values favor supermarkets.
- Click a grid cell or a scatterplot dot to compare its two nearest walking routes. Click a retailer to see its complete catchment, including origins for which another retailer is closer. Up to 30 representative paths are shown to reduce overplotting.
- Enable the hypothetical closure of one supermarket. The atlas removes that destination from the time matrix, selects the next available destination, and highlights lost threshold access and additional walking time.
- Toggle grid, retailer, route and catchment layers. Nearby destinations outside the city are included by default to reduce edge effects; they can be excluded explicitly.
- Search for retailers, inspect the most different cells, or export the current per-cell analysis as CSV. Coverage statistics always describe retained grid samples, not residents.

## Data and computation

The public data snapshots, processing script and validation metadata are included. Read [data/README.md](data/README.md) and `public/data/analysis.json` → `meta` for exact provenance, snapshot dates, counts and assumptions.

- **Destinations:** USDA's current SNAP Retailer Locator. `Supermarket` and `Super Store` form the supermarket / large-store group; `Convenience Store` forms the convenience group. Other categories and non-SNAP shops are outside this comparison.
- **Origins:** 300 m projected grid cells clipped to Santa Monica's official boundary, with representative centers no farther than 150 m from a mapped walking-network node. This excludes remote grid samples but is not a residential mask or population sample.
- **Network:** actual OpenStreetMap highway geometry in a study-area buffer. Pedestrian restrictions are filtered and pedestrian one-way tags respected. Directed shortest-path trees are calculated offline for every destination. Every retained road vertex along the used paths is preserved in the frontend's compact route representation.
- **Time:** shortest-path length plus origin/store connection lengths, divided by an assumed 4.8 km/h walking speed. Endpoint connections are modeled straight access links and drawn separately; they are not verified store entrances. The default 15-minute threshold is an exploratory neighborhood walking budget; the 5–30-minute control supports sensitivity checks.
- **Comparison:** both store groups, and the closure baseline/scenario, use identical origins and travel assumptions. The main visual question is how nearest access and the availability of alternatives differ. The map addresses comparison of overlapping catchments and keeping a fine grid legible with routes.

The model does not include opening hours, slope penalties, signal delay, capacity, price, food quality or household characteristics. It includes stairs and is not a wheelchair-accessibility model. Store categories do not establish affordability or nutritional value. Closing a store is an explicitly hypothetical removal, not an observed closure. Fine spatial sampling does not imply precise travel-time measurements.

### Rebuild data

```sh
python3 -m venv .venv-data
.venv-data/bin/pip install -r scripts/requirements-data.txt
.venv-data/bin/python scripts/build_data.py
```

Cached source snapshots in `data/raw/` are used by default. Pass `--refresh` to download current source snapshots. A refresh intentionally changes results and needs the validation and a new production build afterward. Public Overpass endpoints may be busy; the checked-in dataset can be used without contacting them.

The builder verifies actual path edges, shortest-path lengths, matrix dimensions, endpoint connection accounting, and closure monotonicity. The JavaScript tests cover filtering, no-route states, thresholds, catchments' time basis, summary denominators and safe path reconstruction.

## GitHub Pages

`.github/workflows/deploy.yml` builds and deploys pushes to `main` or `master`, or can be run manually. In repository Settings → Pages, select **GitHub Actions** as the source. GitHub-hosted builds use the base path `/project-20263-team-17/`; local builds use `/`.

Expected URL **after a successful deployment**:

https://dsci-554.github.io/project-20263-team-17/

This repository configuration does not itself confirm that GitHub Pages is enabled or that a deployment has run. Check the workflow result and the returned deployment URL.

## Structure

```text
src/App.jsx                    Application state, comparisons, details and export
src/components/AccessMap.jsx    deck.gl layers over a MapLibre basemap
src/components/ComparisonChart.jsx  Linked walking-time scatterplot
src/lib/analysis.js             Shared accessibility and path logic
scripts/build_data.py           Source acquisition and network computation
public/data/                    Browser-ready data and validation
data/raw/                      Cached source snapshots (outside public build)
tests/                          Analysis and dataset checks
```

## Sources and reuse

- [USDA SNAP Retailer Locator](https://www.fns.usda.gov/snap/retailer-locator), [official current-data item](https://www.arcgis.com/home/item.html?id=8b260f9a10b0459aa441ad8588c2251c). Official public download; the item does not specify a named license. Keep attribution and snapshot information.
- [City of Santa Monica City Boundary](https://gis.santamonica.gov/server/rest/services/City_Boundary/FeatureServer/0). Preserve the city's source notices.
- [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Network source data and derived path geometry retain their source attribution. Basemap tiles: © OpenStreetMap contributors.
- React, Bootstrap, deck.gl, MapLibre GL JS, react-map-gl, Vite, Lucide, NetworkX, Shapely, pyproj and SciPy are used for implementation. Their licenses apply independently of the source data.

## Course artifacts

The original assignment, rubric, writing guide, submission template and paper placeholder are retained. The paper, slides, video and narration, and individual submission/contribution statements must be completed by the students in their own words as required by the assignment. This README documents implementation and reproduction; it is not a draft of those artifacts. Students should disclose AI assistance with design and coding in their own course documentation.
