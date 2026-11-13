# FEEDBACK

**Raw Score:** 82.5

**Competitive Adjustment:** +10.5

**Final Adjusted Score:** 93

---

## 1. Paper: Organization & Presentation (15 pts)
- Figures not properly formatted or lacking a caption (-0.5 pts)

## 2. Paper: Purpose & Contribution (20 pts)
- Visualization contributions are not clearly articulated, each tied to the challenge it answers (-2 pts)
- Primary challenge is not stated in the introduction as a visualization challenge, with why it is difficult (-1 pts)
- Reachability challenge is not stated in the introduction as a visualization challenge, with why it is difficult (-1 pts)
- References are missing or not cited in LNCS format; related work must cite visualization work on the reachability challenge and on the primary challenge, and research on the primary application's topic (-1 pts)
- Limitations and future work are not thoughtfully discussed, including what was planned but not finished (-1 pts)

## 3. Paper: Methodology & Implementation (20 pts)
- The design process is not well explained and justified (-1 pts)
- The implementation process is not well explained and justified, including the tools used to build the custom visualizations (e.g., deck.gl, D3) and how Vue/React and Bootstrap facilitate the display (-1 pts)
- The displays are not integrated into a custom dashboard: both challenges' views combined in one coordinated app (linked views, shared controls, Vue/React and Bootstrap layout), described and shown (-1 pts)
- Primary challenge design: the display does not fit the challenge, or the paper does not explain and justify it (pipeline, marks and encodings for the data types, color maps, legibility at the data's scale, interaction), -1 pt per element missing or weak (-2 pts).
- Primary challenge: Results do not show that the design addresses the challenge (figures, comparisons, measurements, integration in the app or dashboard), or a new display's validation is not discussed (-1 pts)

## 4. Project Repository (15 pts)
- Raw or downloaded data committed, now or in git history, instead of being fetched from the source or copied from cloud storage when doing the analysis (-5 pts)

## 5. Video Demo (15 pts)
- Video does not explain the topic, its purpose, and who it is for (-1 pts)

## 6. Presentation (15 pts)
✅ Good job!

## Grade details

- Graded commit: 9ac6cecb (2026-11-10 03:36)
- Step 1 Sections — FULL CREDIT (0 pts deducted): All required sections appear in the right order (Abstract, Introduction, Related Work, Data, Design and Implementation, Usage Scenarios and Results, Conclusion) with no unnecessary sub-subsections.
- Step 1 Abstract length — FULL CREDIT (0 pts deducted): The abstract is about 154 words, within the 150–250 range.
- Step 1 Keywords — FULL CREDIT (0 pts deducted): A Keywords line follows the abstract.
- Step 1 Roadmap — FULL CREDIT (0 pts deducted): The introduction ends with a sentence on what Sections 2–5 cover.
- Step 1 Prose — FULL CREDIT (0 pts deducted): All sections are written in paragraphs, with no bullet lists carrying content.
- Step 1 Formatting — FULL CREDIT (0 pts deducted): The manuscript uses the LNCS single-column layout with running section numbers and the LNCS reference style.
- Step 1 Outline — FULL CREDIT (0 pts deducted): The headings follow the standard outline.
- Step 1 Figures and tables — FULL CREDIT (0 pts deducted): The paper has two figures and one table.
- Step 1 Placement — FULL CREDIT (0 pts deducted): Figs. 1 and 2 and Table 1 sit at the top of the page near their first reference.
- Step 1 Figure format — DEDUCTION (-0.5 pts): Fig. 1 is captioned and referenced, but its two map panels are shrunk so far that the blue tract classes and purple path colors cannot be told apart at print size.
- Step 1 Table format — FULL CREDIT (0 pts deducted): Table 1 has a numbered caption above it, no vertical rules, clear headers and aligned numbers, and is referenced as Table 1.
- Step 2 Purpose — FULL CREDIT (0 pts deducted): The introduction says Foodprint supports residents, community researchers and planners comparing NYC SNAP access, and why walkable access differs from proximity.
- Step 2 Contributions — DEDUCTION (-2 pts): The introduction never states visualization contributions. It only says what C1 and C2 "keep legible" or "explain", with no new design named for each challenge.
- Step 2 Primary challenge statement — DEDUCTION (-1 pts): The introduction says "C2 (primary) explains proximity–access differences". That names a topic, not a visualization problem, and does not explain why it is hard to show (scale, what must be computed, why a stock chart fails).
- Step 2 Reachability challenge statement — DEDUCTION (-1 pts): "C1 keeps tract averages and paths legible" and "drawing every route can obscure tract values" hint at the problem. The difficulty (routing every origin to every store, merging routes, the number of tracts and paths) is not explained.
- Step 2 References — DEDUCTION (-1 pts): Only Stewart and Zegras [9] relates to visualizing accessibility, and no scholarly visualization work on paired or detour comparison is discussed (Brehmer and Munzner [3] is a generic task typology). The topic research (Apparicio [1,2], Virkler [12]) is covered, and each work is compared with the project.
- Step 2 Limitations and future work — DEDUCTION (-1 pts): The Conclusion lists limits and some effects (relocated origins, inferred store approaches, closures changing nearest stores). Future work is one sentence ("Field checks, alternative origins and task evaluation remain needed") with no plan for how to do it.
- Step 3 Design process — DEDUCTION (-1 pts): The paper gives some encoding rationale (ranking avoids scatterplot overlap), but it shows no alternatives considered, sketches or design iterations, so the choices are not traced through a design process.
- Step 3 Implementation process — DEDUCTION (-1 pts): The routing pipeline is described well. deck.gl, MapLibre, React and Bootstrap appear only in one "Data delivery" sentence, with no explanation of what each draws or how React and Bootstrap support the views, and Gen AI use is not described.
- Step 3 Data — FULL CREDIT (0 pts deducted): The Data section gives sources, snapshot dates, counts, the block-to-origin clustering and simplification. The assumed 80 m/min speed and waits are disclosed, and the Verification paragraph checks the routes.
- Step 3 Dashboard integration — DEDUCTION (-1 pts): The paper shows the two views only separately (Figs. 1 and 2) and has no overview of the whole app. It does not describe the layout or the shared selection and controls that link the map and the comparison.
- Step 3 Usage scenarios — FULL CREDIT (0 pts deducted): Sections 5.1 and 5.2 give concrete cases (tract 191 and its catchment, tract 240's 16.44-minute gap) with the findings they show.
- Step 3 Primary challenge design — DEDUCTION (-2 pts): The ranked dumbbell display (Fig. 2) fits the challenge and its marks and interaction are justified. How the "direct" baseline minutes are computed is not stated, and the colors used in the comparison are not discussed or justified.
- Step 3 Primary challenge complexity — FULL CREDIT (0 pts deducted): The paper covers thousands of tracts (ranking and paging), pairs missing or incomplete (150) and fitted versus fixed citywide axes.
- Step 3 Primary challenge evidence — DEDUCTION (-1 pts): Fig. 2 and the tract 240 example show the display at work. There is no comparison with an existing display for the same task and no plan to validate it ("walkthroughs show support, not measured usability gains").
- Step 3 Reachability challenge design — FULL CREDIT (0 pts deducted): The map is the required one: Dijkstra over the walking network to the nearest store, tract fills from population-weighted origins, six sequential blue classes with legend, and a justified walking mode and 15-minute budget. Routes follow streets with caps and halos, and Fig. 1 shows them.
- Step 3 Reachability challenge complexity — FULL CREDIT (0 pts deducted): The paper covers the scale (2,327 tracts, 1,043,505 OD pairs, 108,074 paths), what is precomputed, the signal-wait assumption, closures and the data dates.
- Step 3 Reachability challenge evidence — FULL CREDIT (0 pts deducted): Fig. 1, Table 1, the tract 191 and Rosemary catchment walkthrough, and the verification against Valhalla routes show the design working.
- Step 4 Raw or downloaded data committed, now or in git history, instead of being fetched from the source or copied from cloud storage when doing the analysis (-5 pts) — 44 raw or oversized data file(s) in the git history (all branches but gh-pages) (75.9 MB in all; .git is 316.5 MB): public/data/nyc/atlas.json (48.4 MB); public/data/la/atlas.json (12.1 MB, not on the graded commit but still in history); data/raw/nyc/snap_retailers_all_categories.geojson (4.5 MB, not on the graded commit but still in history); data/raw/nyc/populated_blocks.json (4.4 MB, not on the graded commit but still in history); data/raw/nyc/census_tracts.geojson (3.4 MB, not on the graded commit but still in history); data/raw/walking_network.osm.json.gz (2.1 MB, not on the graded commit but still in history); output/overleaf/Foodprint-LNCS-Working-Draft.zip (592 KB, not on the graded commit but still in history); data/raw/nyc/nyc_planning_2020_tract_ids.json (182 KB, not on the graded commit but still in history); ...
- Step 4 Demo integration — FULL CREDIT (0 pts deducted): The deployed page puts the reachability map, the paired comparison and the borough chart in one dashboard with shared tract selection and filters.
- Step 5 Title slide — FULL CREDIT (0 pts deducted): The video opens on a title slide showing "Foodprint NYC" and "DSCI554 Team 17".
- Step 5 Topic — DEDUCTION (-1 pts): The narration explains the topic (walking access to food stores in NYC) and what the product does, but never says who the tool is for.
- Step 5 Primary challenge — FULL CREDIT (0 pts deducted): The video shows the direct-versus-network comparison chart in the site and explains that points above the diagonal are longer street routes.
- Step 5 Reachability challenge — FULL CREDIT (0 pts deducted): The video shows the colored tract map and the routes from an origin, with the walking budget and modeled coverage explained.
- Step 5 Integration — FULL CREDIT (0 pts deducted): The video moves from the chart to a selected tract's routes on the map, showing the views working together.
- Step 5 Other features — FULL CREDIT (0 pts deducted): The video shows the store catchment, the 5-to-15-minute budget slider and the methods panel.

## Suggestions

- Step 1 Figure format: Re-export Fig. 1 larger (stack panels (a) and (b), or crop to the area of interest) so the tract classes and purple path colors are distinguishable at print size.
- Step 2 Contributions: Add a short list or paragraph in the introduction of what is new visually, for example "(1) a tract choropleth composed with capped nearest-store paths for C1, (2) a ranked direct-versus-network dumbbell linked to route evidence for C2". Each item should name the challenge it answers and what was built.
- Step 2 Primary challenge statement: Add a sentence such as "The primary challenge is showing, across thousands of tracts, where network walking time departs from straight-line proximity." Then say why it is hard (many tracts to rank, a network time computed per pair, why a scatterplot or bar chart overplots).
- Step 2 Reachability challenge statement: Set the challenge apart in its own sentence. Name it as keeping a fine tract choropleth and a dense route layer legible together, and explain why it is hard (routing every origin to every store, millions of OD pairs, many routes overlapping).
- Step 2 References: Add at least one more visualization work on accessibility or travel-time maps (isochrone, accessibility or flow maps). Add two or more works on visualizing paired or detour comparisons, or food-access maps, and say in Related Work what each lacks that Foodprint adds.
- Step 2 Limitations and future work: For each future item (field checks, alternative origins, task evaluation), say how you would do it: which data, which method, which users or tasks. Link each limitation to its effect on the maps.
- Step 3 Design process: Add a short paragraph on the alternatives you tried (for example a scatterplot versus the ranked dumbbell, or arcs versus street paths), with Figma sketches or iterations if you have them, and why you chose the final encodings.
- Step 3 Implementation process: Add two or three sentences saying what deck.gl draws (tract fills, paths), what MapLibre provides (basemap), and how React components and Bootstrap layout and shared state link the views. Add a sentence on how Gen AI was used, if it was.
- Step 3 Dashboard integration: Add a full-page screenshot of the app as a figure. Describe the layout and what shared selection or filters connect the map, the comparison and the borough chart.
- Step 3 Primary challenge design: State how the direct baseline minutes are computed (distance, speed, which store). Justify the colors and legend used in the C2 display, and add what is shown beyond the three rows in Fig. 2.
- Step 3 Primary challenge evidence: Add a validation discussion: a comparison with a plain scatterplot or table for the same detour-finding task, or a planned small task study with users, stating what you would measure.
- Step 5 Visibility: the video is unlisted, which is accepted only for the pre-submission. Make it public on YouTube for the final submission: an unlisted video then loses all the video points.
- Step 6 Length: the deck has 10 slides, too many for a 5-minute presentation and demo. Narrow it to about 8 slides for the 5 minutes, and keep the rest after the closing slide as backup for questions.

> *Note: The competitive adjustment normalizes scores relative to the top performing projects in the cohort.*