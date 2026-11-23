# FEEDBACK

**Raw Score:** 89.5

**Competitive Adjustment:** +1.5

**Final Adjusted Score:** 91

---

## Paper: Organization & Presentation (15 pts)
- Figures not properly formatted or lacking a caption (-0.5 pts)

## Paper: Purpose & Contribution (20 pts)
- Purpose is not clearly articulated (-1 pts)
- References are missing or not cited in LNCS format; related work must cite visualization work on the reachability challenge and on the primary challenge, and research on the primary application's topic (-1 pts)

## Paper: Methodology & Implementation (20 pts)
- Primary challenge design: the display does not fit the challenge, or the paper does not explain and justify it (pipeline, marks and encodings for the data types, color maps, legibility at the data's scale, interaction), -1 pt per element missing or weak (-1 pts).

## Project Repository (15 pts)
- Raw or downloaded data committed, now or in git history, instead of being fetched from the source or copied from cloud storage when doing the analysis (-5 pts)

## Video Demo (15 pts)
- Video does not explain the topic, its purpose, and who it is for (-1 pts)
- Video does not show the reachability map in the site and explain what was done and how it was built (-1 pts)

## Presentation (15 pts)
✅ Good job!

## Grade details

- Graded commit: ea2a586a (2026-11-22 21:34)
- Organization — Sections — FULL CREDIT (0 pts deducted): Abstract, Introduction, Related Work, Data, Design and Implementation, Usage Scenarios and Results, and Conclusion appear in a logical order, with only a single level of subsections in Results.
- Organization — Abstract length — FULL CREDIT (0 pts deducted): The abstract is about 159 words, inside the 150–250 range.
- Organization — Keywords — FULL CREDIT (0 pts deducted): A Keywords line follows the abstract.
- Organization — Roadmap — FULL CREDIT (0 pts deducted): The last sentence of the introduction says what Sections 2–4 and Section 5 cover.
- Organization — Prose — FULL CREDIT (0 pts deducted): Every section is written in paragraphs with no bullet or numbered lists.
- Organization — Formatting — FULL CREDIT (0 pts deducted): The paper uses the single-column LNCS layout with the LNCS title block, running section numbers and LNCS-style references.
- Organization — Outline — FULL CREDIT (0 pts deducted): The headings follow the standard paper outline.
- Organization — Figures and tables — FULL CREDIT (0 pts deducted): The paper has two figures (Fig. 1, Fig. 2) and one table (Table 1).
- Organization — Placement — FULL CREDIT (0 pts deducted): Fig. 1 and Fig. 2 and Table 1 are referenced in the text and sit near their first references on pages 3–4.
- Organization — Figure format — DEDUCTION (-0.5 pts): Fig. 1 has a numbered caption below it and is referenced, but panel (a) is shrunk so far that the dashboard's titles, labels and legends cannot be read at print size.
- Organization — Table format — FULL CREDIT (0 pts deducted): Table 1 has a caption above it, no vertical rules, clear column headers and a "Table 1" reference in Section 5.1.
- Purpose — Purpose — DEDUCTION (-1 pts): The introduction says Foodprint supports community researchers, planners and residents in comparing modeled food access, but it never says why walking access to food stores matters or what decisions it informs.
- Purpose — Contributions — FULL CREDIT (0 pts deducted): The introduction states that C1 contributes a tract/path composition with shared time colors, bounded routes and inspectable aggregation, and that C2 contributes a ranked dumbbell linked to route evidence. Each contribution is tied to its challenge.
- Purpose — Primary challenge statement — FULL CREDIT (0 pts deducted): The introduction sets C2 apart in bold as ranking gaps between direct and network times across thousands of tracts. It explains that both estimates use the same network-selected store and that dense scatterplots hinder ranking and inspection.
- Purpose — Reachability challenge statement — FULL CREDIT (0 pts deducted): The introduction sets C1 apart in bold as keeping tract fills legible alongside overlapping routes. It gives the scale (108,074 paths over 2,327 tracts) and says routing and population weighting produce the tract times.
- Purpose — References — DEDUCTION (-1 pts): The reachability-map works (Stewart and Zegras, Isoscope) get one sentence each, with nothing on how they compute or encode travel time. The visualization works for the primary challenge are generic comparison papers, and no research is cited on walking-time modeling or routing. Reference 8 lumps four tools' documentation into one entry.
- Purpose — Limitations and future work — FULL CREDIT (0 pts deducted): The Conclusion ties limitations to effects on the results: five-origin approximation and 7,611 relocated origins hide local variation, and ten destinations are unresolved. It names unfinished work (field calibration, the task study, public routing) and gives some methods, such as field walks and re-aggregation.
- Methodology — Design process — FULL CREDIT (0 pts deducted): The paper explains design revisions: separate area and route scales became one time scale, and the scatterplot became ranked pairs, each with a reason.
- Methodology — Implementation process — FULL CREDIT (0 pts deducted): The paper describes the Python precomputation, the Dijkstra routing, and the React shared state. It also covers Bootstrap's responsive layout, deck.gl for polygons, paths and points, MapLibre for the basemap, and the JSON reduction from 50.78 to 3.57 MB.
- Methodology — Data — FULL CREDIT (0 pts deducted): Section 3 gives the sources, counts, dates and processing for the tracts, blocks, SNAP stores, OSM and building footprints. The 80 m/min speed and the five representative origins are disclosed as assumptions with their derivation.
- Methodology — Dashboard integration — FULL CREDIT (0 pts deducted): Fig. 1 shows the full dashboard, and the text describes shared tract, origin, retailer, budget and wait state. It also describes how selecting a ranked row selects the tract and focuses the map.
- Methodology — Usage scenarios — FULL CREDIT (0 pts deducted): Section 5 has a subsection for each challenge, following tract 191 for C1 and tract 240 for C2 with figures and numbers.
- Methodology — Primary challenge design — DEDUCTION (-1 pts): The dumbbell display fits C2, the pipeline is explained, the marks are justified against Gleicher et al., and the interaction is described. The gray circles, green diamonds and ochre segments are never justified (no color-vision-safe or perceptual reasoning, no legend discussed in the text).
- Methodology — Primary challenge complexity — FULL CREDIT (0 pts deducted): The paper discusses the thousands of tracts (12-row pages, fitted versus fixed scale) and the network-selected-store computation. It also covers incomplete pairs (150 withheld and counted) and the signal-wait scenario.
- Methodology — Primary challenge evidence — FULL CREDIT (0 pts deducted): Fig. 2 and the tract 240 walkthrough show the gap ranking, and the paper compares it with the earlier scatterplot. It also plans a counterbalanced study to validate the new display.
- Methodology — Reachability challenge design — FULL CREDIT (0 pts deducted): The map routes over a pedestrian network from each tract's origins to their nearest SNAP stores, a clinic-like resource. It uses named 2020 census tracts with a reason, six sequential blue classes shared by fills and paths, and dark outlines that keep paths visible over same-color fills. The paper also describes toggles and click-a-store catchments.
- Methodology — Reachability challenge complexity — FULL CREDIT (0 pts deducted): The paper discusses 108,074 paths over 2,327 tracts (bounded to a selected tract and up to 20 catchment paths) and the cached 30-minute search. It also covers the signal-wait assumption, closures, the dated data snapshot and the payload reduction.
- Methodology — Reachability challenge evidence — FULL CREDIT (0 pts deducted): Fig. 1, Table 1 and the tract 191 walkthrough show the map at work, and the paper reports audits and a Valhalla comparison as validation.
- Repository — Raw or downloaded data committed, now or in git history, instead of being fetched from the source or copied from cloud storage when doing the analysis (-5 pts) — 5 raw or oversized data file(s) in the git history (the team's branches and tags but gh-pages) (14.3 MB in all; .git is 323.4 MB): public/data/la/atlas.json (12.1 MB, not on the graded commit but still in history); data/raw/walking_network.osm.json.gz (2.1 MB, not on the graded commit but still in history); data/raw/snap_retailers.geojson (40 KB, not on the graded commit but still in history); data/raw/city_boundary.geojson (40 KB, not on the graded commit but still in history); data/raw/snap_layer_metadata.json (12 KB, not on the graded commit but still in history)
- Repository — Demo integration — FULL CREDIT (0 pts deducted): The deployed page is one dashboard with the tract walking-time map, the paired direct-versus-network comparison and the borough chart, all sharing filters and the selected tract.
- Video — Title slide — FULL CREDIT (0 pts deducted): The first frames show a title slide reading "Foodprint NYC – Walking Access to Food Stores, DSCI554 Team 17".
- Video — Topic — DEDUCTION (-1 pts): The narration says the project explores how easily people can walk to stores in New York City, but it never says who the tool is for or why it matters.
- Video — Primary challenge — FULL CREDIT (0 pts deducted): The video shows the direct-versus-network comparison in the site, and the narration says it compares direct and street-network walking times and that points above the diagonal are longer street routes.
- Video — Reachability challenge — DEDUCTION (-1 pts): The video shows the tract map, selected-tract routes and store catchment. The narration never says how the map was built: walking routes over streets to the nearest store, or how each tract value is computed.
- Video — Integration — FULL CREDIT (0 pts deducted): The video moves from the map to the comparison chart and back to a selected tract's routes on the map, showing the displays in one dashboard.
- Video — Other features — FULL CREDIT (0 pts deducted): The video shows the walking-budget slider, the store catchment and the methods panel, and explains them.

## Suggestions

- Organization — Sections: Related Work is Weak: say how each cited map computes and encodes travel time, and compare each with Foodprint. Introduction, Design and Implementation, Results and Conclusion are Adequate: the Introduction could add the motivation, and the Design section reads as compressed fragments that would gain from a sentence of reasoning per decision. The Results scenarios could walk through the steps a user takes. The Conclusion could give a method for each unfinished item.
- Organization — Figure format: Fig. 1 panel (a) is too small to read its labels and legends. Enlarge it or crop it to the parts a reader needs (the map and its legend), so the dashboard layout is legible at print size.
- Purpose — Purpose: Your introduction does not say why walking access to food stores matters or what planners or residents would decide with it. One or two sentences of motivation would be enough.
- Purpose — Primary challenge statement: Your statement says dense scatterplots hinder ranking, but it does not say what must be computed for the paired encoding or why a stock chart cannot show it. For example, in the clinic accessibility map, the challenge is showing each area's travel time to its closest clinics. Those times are in no dataset, so they are computed by routing, and the routes share the areas' color scale, so the roads and areas must stay legible together.
- Purpose — Reachability challenge statement: Your statement says fills and routes must stay legible, but it does not explain that the tract times and route times are computed and that no stock map draws them. For example, in the clinic accessibility map, the challenge is showing each area's travel time to its closest clinics. Those times are in no dataset, so they are computed by routing, and the routes share the areas' color scale, so the roads and areas must stay legible together.
- Purpose — References: Related work on travel-time and accessibility maps with route or flow layers (isochrone, flow and service-access maps) needs works discussed for how they compute and encode travel time. Add visualization work on food-access or comparison of estimated versus actual distance, and research on walking-time modeling and pedestrian routing. Reference 8 should be separate entries for each tool.
- Methodology — Primary challenge design (color maps): Your paper does not justify the colors of the C2 display. Say why gray, green and ochre suit the circles, diamonds and segments, and whether they remain distinguishable for color-vision deficiency. A sentence or two is all it takes.
- Presentation — Length: the deck has 10 slides, too many for a 5-minute presentation and demo. Narrow it to about 8 slides for the 5 minutes, and keep the rest after the closing slide as backup for questions.

> *Note: The competitive adjustment normalizes scores relative to the top performing projects in the cohort.*