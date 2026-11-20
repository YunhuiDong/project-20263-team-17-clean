# FEEDBACK

**Raw Score:** 81

**Competitive Adjustment:** +11

**Final Adjusted Score:** 92

---

## Paper: Organization & Presentation (15 pts)
✅ Good job!

## Paper: Purpose & Contribution (20 pts)
- Visualization contributions are not clearly articulated, each tied to the challenge it answers (-2 pts)
- Primary challenge is not stated in the introduction as a visualization challenge, with why it is difficult (-1 pts)
- Reachability challenge is not stated in the introduction as a visualization challenge, with why it is difficult (-1 pts)
- References are missing or not cited in LNCS format; related work must cite visualization work on the reachability challenge and on the primary challenge, and research on the primary application's topic (-1 pts)
- Limitations and future work are not thoughtfully discussed, including what was planned but not finished (-1 pts)

## Paper: Methodology & Implementation (20 pts)
- The implementation process is not well explained and justified, including the tools used to build the custom visualizations (e.g., deck.gl, D3) and how Vue/React and Bootstrap facilitate the display (-1 pts)
- The displays are not integrated into a custom dashboard: both challenges' views combined in one coordinated app (linked views, shared controls, Vue/React and Bootstrap layout), described and shown (-1 pts)
- Primary challenge design: the display does not fit the challenge, or the paper does not explain and justify it (pipeline, marks and encodings for the data types, color maps, legibility at the data's scale, interaction), -1 pt per element missing or weak (-2 pts).
- Primary challenge: Results do not show that the design addresses the challenge (figures, comparisons, measurements, integration in the app or dashboard), or a new display's validation is not discussed (-1 pts)
- Reachability challenge design: the map is not the required travel-time accessibility map with flow lines, or the paper does not explain and justify it (clinic-like resources with routes from each area to its closest ones, named administrative boundaries justified for the use case, the choropleth's encoding and how travel time is calculated, the road type and its travel-time encoding with same-color conflicts handled, legibility and interaction), -1 pt per element missing or weak (-1 pts).

## Project Repository (15 pts)
- Raw or downloaded data committed, now or in git history, instead of being fetched from the source or copied from cloud storage when doing the analysis (-5 pts)

## Video Demo (15 pts)
- Video does not explain the topic, its purpose, and who it is for (-1 pts)
- Video does not show the reachability map in the site and explain what was done and how it was built (-1 pts)

## Presentation (15 pts)
✅ Good job!

## Grade details

- Graded commit: 2c76fcb6 (2026-11-16 22:53)
- Organization — Sections — FULL CREDIT (0 pts deducted): All required sections appear in the right order, with a Data section and a Usage Scenarios and Results section added. There are no unnecessary sub-subsections.
- Organization — Abstract length — FULL CREDIT (0 pts deducted): The abstract is about 156 words, inside the 150–250 range.
- Organization — Keywords — FULL CREDIT (0 pts deducted): A Keywords line follows the abstract.
- Organization — Roadmap — FULL CREDIT (0 pts deducted): The introduction ends with a sentence saying what Sections 2–5 cover.
- Organization — Prose — FULL CREDIT (0 pts deducted): All sections are written in paragraphs, with no bullet or numbered lists carrying content.
- Organization — Formatting — FULL CREDIT (0 pts deducted): The paper uses the LNCS single-column layout, running section numbers and the LNCS reference style. Figures and the table fit within the margins.
- Organization — Outline — FULL CREDIT (0 pts deducted): The headings follow the standard outline: Introduction, Related Work, Data, Design and Implementation, Usage Scenarios and Results, Conclusion.
- Organization — Figures and tables — FULL CREDIT (0 pts deducted): The paper has two captioned figures (Fig. 1 and Fig. 2) and one captioned table (Table 1).
- Organization — Placement — FULL CREDIT (0 pts deducted): Fig. 1 and Fig. 2 sit at the top of page 3, right after Fig. 1 is first cited. Table 1 sits at the top of page 4, near its citation in Section 5.1.
- Organization — Figure format — FULL CREDIT (0 pts deducted): Both figures have numbered captions below them and are referenced in the text. Fig. 1's color keys and Fig. 2's labels can be read.
- Organization — Table format — FULL CREDIT (0 pts deducted): Table 1 has a numbered caption above it, no vertical rules, clear column headers and aligned numbers, and it is cited as "Table 1".
- Purpose — Purpose — FULL CREDIT (0 pts deducted): The introduction says Foodprint serves residents, community researchers and planners comparing NYC SNAP access. It gives the reason: streets separate proximity from walkable access.
- Purpose — Contributions — DEDUCTION (-2 pts): The introduction does not list what is new in the visual design or interaction. It only says C1 keeps tract averages and paths legible and C2 explains proximity–access differences. Each contribution should name the challenge it answers and what was built for it.
- Purpose — Primary challenge statement — DEDUCTION (-1 pts): "C2 (primary) explains proximity–access differences" names a topic but not a visualization problem. It does not say which encodings are needed, what must be computed for them, or why a stock chart cannot show them.
- Purpose — Reachability challenge statement — DEDUCTION (-1 pts): The introduction says C1 "keeps tract averages and paths legible" and that drawing every route can obscure tract values. It does not explain the computed encodings (tract travel times from routing, route times) or why no stock map draws them. Neither does it say why a fine tract choropleth and a dense path layer are hard to keep readable together.
- Purpose — References — DEDUCTION (-1 pts): Only Stewart and Zegras [9] is a visualization work close to the reachability map, and it gets one sentence. No visualization work on comparing direct versus network travel times is cited in Related Work. The Brehmer and Munzner typology [3] is a generic perception reference cited only in Section 4. Apparicio et al. [1,2], Graser [5] and Virkler [12] cover the topic research, but Related Work is only four sentences.
- Purpose — Limitations and future work — DEDUCTION (-1 pts): The Conclusion lists data caveats (relocated origins, inferred store approaches, closures, no guarantee of public entry). Future work is a single sentence ("Field checks, alternative origins and task evaluation remain needed") with no plan for how each would be done. The missing task evaluation is not turned into a concrete plan.
- Methodology — Design process — FULL CREDIT (0 pts deducted): The design choices are justified: ordered lightness for the tract classes, white halos for paths, caps on paths, and ranking instead of a scatterplot to avoid overlap.
- Methodology — Implementation process — DEDUCTION (-1 pts): The pipeline is described (OSM graph, Dijkstra, precomputation, data pruning). The paper never says what deck.gl or MapLibre draw or why they fit. It also does not say how React and Bootstrap support the display (components per view, shared selection state, layout). It does not mention Gen AI use. One or two sentences would fix this.
- Methodology — Data — FULL CREDIT (0 pts deducted): The Data section gives sources, snapshot dates, counts (2,327 tracts, 10,995 origins, 4,704 stores, 1,081,997 obstacles), processing and licenses. The estimated walking speed and signal waits are disclosed as assumptions.
- Methodology — Dashboard integration — DEDUCTION (-1 pts): The paper shows the C1 map (Fig. 1) and the C2 chart (Fig. 2) separately. It has no overview figure of the whole app. It does not describe how selecting a row links the chart to the map, or how the controls are shared.
- Methodology — Usage scenarios — FULL CREDIT (0 pts deducted): Section 5 has one subsection per challenge, each with a concrete walkthrough: tract 191's five nearest routes in 5.1, and tract 240's 16.44-minute gap in 5.2. Each reports findings.
- Methodology — Primary challenge design — DEDUCTION (-2 pts): The dumbbell display fits the mismatch question, its marks are explained (circles, diamonds and gap segments), and the paging, axis options and linked routes support legibility. The pipeline is thin: the paper never says how the "direct" minutes are computed. The colors in Fig. 2 and the green/rust retailer colors have no justification, no legend and no accessibility discussion.
- Methodology — Primary challenge complexity — FULL CREDIT (0 pts deducted): The paper handles scale with ranking and 12-row pages, handles gaps by counting 150 missing pairs, and separates tract means from single origins.
- Methodology — Primary challenge evidence — DEDUCTION (-1 pts): Fig. 2 and the tract 240 case show the display at work. The paper gives no validation of the display itself, such as a comparison with a standard scatterplot or expert feedback. The Conclusion says task evaluation is still needed.
- Methodology — Reachability challenge design — DEDUCTION (-1 pts): The map is the required type: SNAP retailers as clinic-like destinations, walking routes over the OSM network, and routes from tract origins to their nearest stores, shown for a selected tract (Fig. 1b). The routing and tract-mean calculation, sequential blue classes and legend, halos and caps, and catchment interaction are all explained. The paper names the 2020 census tracts but never justifies the choice of tracts for its users and decisions (the reasoning appears only on the website).
- Methodology — Reachability challenge complexity — FULL CREDIT (0 pts deducted): The paper discusses 10,995 origins, 4,704 stores and 1,043,505 OD pairs, precomputation of 18 scenarios, caps on paths, wait assumptions, closures and snapshot dates, and data size reduction.
- Methodology — Reachability challenge evidence — FULL CREDIT (0 pts deducted): Results give Fig. 1, Table 1, the tract 191 case and a verification paragraph (OD checks, Valhalla comparison, sensitivity to 5–30 minutes and waits).
- Repository — Raw or downloaded data committed, now or in git history, instead of being fetched from the source or copied from cloud storage when doing the analysis (-5 pts) — 6 raw or oversized data file(s) in the git history (the team's branches and tags but gh-pages) (62.7 MB in all; .git is 316.6 MB): public/data/nyc/atlas.json (48.4 MB); public/data/la/atlas.json (12.1 MB, not on the graded commit but still in history); data/raw/walking_network.osm.json.gz (2.1 MB, not on the graded commit but still in history); data/raw/snap_retailers.geojson (40 KB, not on the graded commit but still in history); data/raw/city_boundary.geojson (40 KB, not on the graded commit but still in history); data/raw/snap_layer_metadata.json (12 KB, not on the graded commit but still in history)
- Repository — Demo integration — FULL CREDIT (0 pts deducted): The deployed page puts the tract walking-time map, the paired comparison chart linked to a route panel, and the borough bars in one dashboard with shared filters.
- Video — Title slide — FULL CREDIT (0 pts deducted): The video opens on a slide titled "Foodprint NYC – Walking Access to Food Stores" with "DSCI554 Team 17".
- Video — Topic — DEDUCTION (-1 pts): The narration says people's ability to walk to stores in New York City and links citywide patterns to local routes. It never says who the tool is for or why the question matters.
- Video — Primary challenge — FULL CREDIT (0 pts deducted): The video shows the direct-versus-network chart in the site. The narration explains that points above the diagonal mean longer street routes.
- Video — Reachability challenge — DEDUCTION (-1 pts): The video shows the tract map, the route inspection and the budget slider. The narration does not explain how the map was built: routing to the nearest store over the walking network, the walking mode and 15-minute budget, or the route layer.
- Video — Integration — FULL CREDIT (0 pts deducted): The video moves from the map to the comparison chart and back to the selected tract's local routes and the catchment, showing the views linked.
- Video — Other features — FULL CREDIT (0 pts deducted): The video shows the destination catchment, the budget slider and the methods panel, and it explains them.

## Suggestions

- Purpose — Contributions: Add a short list at the end of the introduction. Each item should name the challenge and the display built for it, for example "(1) a tract choropleth with selectively drawn nearest-store routes that stay readable together (C1); (2) a ranked dumbbell chart of direct versus network minutes linked to route evidence (C2)".
- Purpose — Primary challenge statement: Frame C2 as a display problem. Each tract's mark position is its direct minutes and its network minutes, and the gap is computed by routing, because no dataset contains it. No stock chart shows thousands of tracts, their detour gap and their link to the underlying route, and the display must stay readable at that count.
- Purpose — Reachability challenge statement: Say that each tract's color is its population-weighted walking time to the nearest stores, which no dataset provides, so you route over the pedestrian network. The path layer carries its own times. No stock map draws these values, and a fine tract choropleth must stay legible under dense routes that overlap.
- Purpose — References: Add at least two visualization works on travel-time or accessibility choropleths with route layers, and at least two on visualizing detour or proximity-versus-access gaps. For each, say in a sentence how it computes or encodes travel time and what your map adds. Expand Related Work beyond four sentences.
- Purpose — Limitations and future work: Pair each caveat in the Conclusion with its effect on what the maps show. Turn "field checks, alternative origins and task evaluation" into a plan: for example a small user study comparing the C2 chart with a plain scatterplot, and a second origin sampling scheme to test sensitivity.
- Methodology — Implementation process: Add one or two sentences: what deck.gl draws (tract fills, paths, catchments) and why it fits, and how React components and shared selected-tract state plus Bootstrap's layout link the map and chart. Mention Gen AI use if any.
- Methodology — Dashboard integration: Add an overview figure of the whole app. Describe how selecting a chart row updates the map, the route panel and the filters, and how the shared controls (budget, wait scenario, retailer group) apply to both views.
- Methodology — Primary challenge design: Explain how direct minutes are computed (straight-line distance to which store, at what speed). Justify the colors and marks in Fig. 2 (green/rust groups, brown segments), add a legend, and say whether they are colorblind-safe.
- Methodology — Primary challenge evidence: Add a validation discussion for the C2 display, done or planned: a side-by-side comparison with a standard scatterplot or table for the same task, or feedback from a few planners.
- Methodology — Reachability challenge design (Units): The clinic map names its units (e.g., 2020 census block groups) and says why that level shows the differences its users act on. State that you use 2020 census tracts from TIGERweb and why tracts, rather than block groups, suit planners and residents.
- Video — Visibility: the video is unlisted, which is accepted only for the pre-submission. Make it public on YouTube for the final submission: an unlisted video then loses all the video points.
- Presentation — Length: the deck has 10 slides, too many for a 5-minute presentation and demo. Narrow it to about 8 slides for the 5 minutes, and keep the rest after the closing slide as backup for questions.

> *Note: The competitive adjustment normalizes scores relative to the top performing projects in the cohort.*