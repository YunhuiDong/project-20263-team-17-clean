# FEEDBACK

**Raw Score:** 80

**Competitive Adjustment:** +7.5

**Final Adjusted Score:** 87.5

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
- The design process is not well explained and justified (-1 pts)
- The implementation process is not well explained and justified, including the tools used to build the custom visualizations (e.g., deck.gl, D3) and how Vue/React and Bootstrap facilitate the display (-1 pts)
- The displays are not integrated into a custom dashboard: both challenges' views combined in one coordinated app (linked views, shared controls, Vue/React and Bootstrap layout), described and shown (-1 pts)
- Primary challenge design: the display does not fit the challenge, or the paper does not explain and justify it (pipeline, marks and encodings for the data types, color maps, legibility at the data's scale, interaction), -1 pt per element missing or weak (-2 pts).
- Primary challenge: Results do not show that the design addresses the challenge (figures, comparisons, measurements, integration in the app or dashboard), or a new display's validation is not discussed (-1 pts)
- Reachability challenge design: the map is not the required travel-time accessibility map with flow lines, or the paper does not explain and justify it (clinic-like resources with routes from each area to its closest ones, named administrative boundaries justified for the use case, the choropleth's encoding and how travel time is calculated, the road type and its travel-time encoding with same-color conflicts handled, legibility and interaction), -1 pt per element missing or weak (-2 pts).

## Project Repository (15 pts)
- Raw or downloaded data committed, now or in git history, instead of being fetched from the source or copied from cloud storage when doing the analysis (-5 pts)

## Video Demo (15 pts)
- Video does not explain the topic, its purpose, and who it is for (-1 pts)

## Presentation (15 pts)
✅ Good job!

## Grade details

- Graded commit: 2c76fcb6 (2026-11-16 22:53)
- Organization — Sections — FULL CREDIT (0 pts deducted): All required sections appear in order (Abstract, Introduction, Related Work, Data, Design and Implementation, Usage Scenarios and Results, Conclusion), and the subsections in Section 5 are appropriately sized.
- Organization — Abstract length — FULL CREDIT (0 pts deducted): The abstract is about 158 words, within the 150–250 range.
- Organization — Keywords — FULL CREDIT (0 pts deducted): A Keywords line follows the abstract.
- Organization — Roadmap — FULL CREDIT (0 pts deducted): The introduction ends with a sentence saying what Sections 2–5 cover.
- Organization — Prose — FULL CREDIT (0 pts deducted): All sections are written in paragraphs, with no bullet lists carrying content.
- Organization — Formatting — FULL CREDIT (0 pts deducted): The paper uses the single-column LNCS layout with running section numbers and LNCS-style references.
- Organization — Outline — FULL CREDIT (0 pts deducted): The headings follow the standard outline, with C1 and C2 subsections in Results.
- Organization — Figures and tables — FULL CREDIT (0 pts deducted): The paper has two figures (Fig. 1 and Fig. 2) and one table (Table 1).
- Organization — Placement — FULL CREDIT (0 pts deducted): Figures and table sit at the top of pages near the text that references them.
- Organization — Figure format — FULL CREDIT (0 pts deducted): Both figures have numbered captions below them and are referenced as Fig. N, and the legends in Fig. 1 and the labels in Fig. 2 are legible.
- Organization — Table format — FULL CREDIT (0 pts deducted): Table 1 has a numbered caption above it, no vertical rules, clear headers, aligned numbers, and is referenced in the text.
- Purpose — Purpose — FULL CREDIT (0 pts deducted): The introduction says Foodprint supports residents, community researchers and planners comparing NYC SNAP access, and that walkable access differs from proximity.
- Purpose — Contributions — DEDUCTION (-2 pts): The introduction does not list the visualization contributions. It never says what is new in the visual design or interaction for each challenge, and the features appear only in later sections.
- Purpose — Primary challenge statement — DEDUCTION (-1 pts): The introduction says only that "C2 (primary) explains proximity–access differences." It does not frame this as a visualization problem, say what must be computed for the encodings, or explain why a stock chart would not work.
- Purpose — Reachability challenge statement — DEDUCTION (-1 pts): The introduction says "C1 … keeps tract averages and paths legible" and that "drawing every route can obscure tract values." It does not explain that the travel times are computed by routing, that no stock map draws them, or why the tract fills and routes are hard to keep legible together.
- Purpose — References — DEDUCTION (-1 pts): Only Stewart and Zegras [9] relates to accessibility and travel-time maps, and no reference covers how others have visualized food access or similar data. Related Work is a few sentences and does not compare these works with your map or name a gap.
- Purpose — Limitations and future work — DEDUCTION (-1 pts): The Conclusion notes useful limitations (inferred store approaches, timing, closures), but future work is one sentence ("Field checks, alternative origins and task evaluation remain needed"). It gives no plan for how any of these would be done.
- Methodology — Design process — DEDUCTION (-1 pts): The paper explains some encoding choices, such as ordered lightness and halos, but shows no alternatives considered, sketches or design iterations. It also does not say why these designs were chosen over other options.
- Methodology — Implementation process — DEDUCTION (-1 pts): The data pipeline is described, but deck.gl, MapLibre, React and Bootstrap appear only in one "Data delivery" sentence. The paper does not say what each draws or how they support the display (components, shared state, layout).
- Methodology — Data — FULL CREDIT (0 pts deducted): The Data section gives sources, counts, dates, the CRS, and cleaning and clustering steps. The assumed 80 m/min speed and wait times are disclosed as assumptions.
- Methodology — Dashboard integration — DEDUCTION (-1 pts): The paper shows the two displays only in isolation (Fig. 1 and Fig. 2). It has no overview of the whole app and does not describe how the views share state or layout.
- Methodology — Usage scenarios — FULL CREDIT (0 pts deducted): Sections 5.1 and 5.2 walk through concrete cases (tract 191 and tract 240) with findings, one subsection for each challenge.
- Methodology — Primary challenge design — DEDUCTION (-2 pts): The ranked dumbbell display fits the challenge, and the marks and paging are justified. The paper does not explain how the "direct" baseline is computed, and it does not discuss a color scale for C2.
- Methodology — Primary challenge complexity — FULL CREDIT (0 pts deducted): The paper discusses thousands of tracts, ranking and paging, incomplete pairs, and fixed versus page-fit axes.
- Methodology — Primary challenge evidence — DEDUCTION (-1 pts): Fig. 2 and the tract 240 example show the display at work. The paper does not compare it with an existing display, such as a scatterplot, or discuss a planned user or expert check.
- Methodology — Reachability challenge design — DEDUCTION (-2 pts): The map is close to the required one: SNAP stores are clinic-like destinations, routes are drawn along the walking network, and the tract averages are computed and explained. The paper does not say why tracts were chosen over other units. Its route layer uses a separate purple scale rather than the tract scale, and the routes are hard to read in the small Fig. 1.
- Methodology — Reachability challenge complexity — FULL CREDIT (0 pts deducted): The paper covers the counts of origins, destinations and paths, the 30-minute cache, signal-wait adjustments, closures, and data dates.
- Methodology — Reachability challenge evidence — FULL CREDIT (0 pts deducted): Fig. 1, Table 1 and the tract 191 walkthrough, together with the verification against Valhalla routes, show that the design addresses the challenge.
- Repository — Raw or downloaded data committed, now or in git history, instead of being fetched from the source or copied from cloud storage when doing the analysis (-5 pts) — 6 raw or oversized data file(s) in the git history (the team's branches and tags but gh-pages) (62.7 MB in all; .git is 316.7 MB): public/data/nyc/atlas.json (48.4 MB); public/data/la/atlas.json (12.1 MB, not on the graded commit but still in history); data/raw/walking_network.osm.json.gz (2.1 MB, not on the graded commit but still in history); data/raw/snap_retailers.geojson (40 KB, not on the graded commit but still in history); data/raw/city_boundary.geojson (40 KB, not on the graded commit but still in history); data/raw/snap_layer_metadata.json (12 KB, not on the graded commit but still in history)
- Repository — Demo integration — FULL CREDIT (0 pts deducted): The site puts the tract map, the paired comparison and the borough chart in one page with shared filters and linked selection.
- Video — Title slide — FULL CREDIT (0 pts deducted): The video opens with a slide titled "Foodprint NYC" and showing "DSCI554 Team 17".
- Video — Topic — DEDUCTION (-1 pts): The narration explains the topic and what the product does. It never says who the tool is for or why the question matters.
- Video — Primary challenge — FULL CREDIT (0 pts deducted): The video shows the direct-versus-network comparison chart in the site and explains what it reveals.
- Video — Reachability challenge — FULL CREDIT (0 pts deducted): The video shows the tract map, route inspection and the budget slider on the deployed site, and the methods panel explains the assumptions.
- Video — Integration — FULL CREDIT (0 pts deducted): The video moves from the comparison chart to selecting a tract and inspecting its routes on the map.
- Video — Other features — FULL CREDIT (0 pts deducted): The video shows the destination-group selector, the walking-budget increase and the methods panel.

## Suggestions

- Organization — Sections: Introduction and Related Work are Weak. The Introduction is two short paragraphs, so add the motivation, the two challenges and the contributions. Related Work is only a few sentences, so add groups of related work and how yours differs from each. Design and Implementation, Results and the Conclusion are Adequate: add the design rationale and tool roles to Design, and a fuller future-work plan to the Conclusion.
- Purpose — Contributions: Your introduction lists no visualization contributions. Add the visualization contributions, each tied to the challenge it answers and to what was built for it.
- Purpose — Primary challenge statement: Your introduction does not pose the primary challenge as a visualization problem, name the encodings whose values must be computed, or say why a stock chart does not show them. For example, in the clinic accessibility map, the challenge is showing each area's travel time to its closest clinics. Those times are in no dataset, so they are computed by routing, and the routes share the areas' color scale, so the roads and areas must stay legible together.
- Purpose — Reachability challenge statement: Your introduction does not say what must be computed for the map, why no stock map shows it, or why the tract fills and routes are hard to keep legible together. For example, in the clinic accessibility map, the challenge is showing each area's travel time to its closest clinics. Those times are in no dataset, so they are computed by routing, and the routes share the areas' color scale, so the roads and areas must stay legible together.
- Purpose — References: Add at least two works on accessibility or travel-time maps with a route or flow layer (such as isochrone, flow or service-access maps), and at least two on how others have visualized food-access or comparable data. Discuss each in a sentence or two, saying what it does, what it lacks, and what your project adds. Your research-topic group (food access, walking time) is covered and needs only the same comparison with your work.
- Purpose — Limitations and future work: The limitations are good, but future work is one sentence. For each item (field checks, alternative origins, task evaluation), say how it would be done, for example the method, the data, or the users and tasks of an evaluation.
- Methodology — Design process: Describe alternatives you considered (sketches or earlier versions) and why the final encodings fit the data and tasks better.
- Methodology — Implementation process: Add a few sentences on what deck.gl and MapLibre each draw and why they fit, and how React and Bootstrap support the display (components for each view, shared selection state, responsive layout). This small addition would be enough.
- Methodology — Dashboard integration: Add a figure of the whole app and a short description of how the map, comparison chart and borough view share filters and selection.
- Methodology — Primary challenge design (pipeline): The paper does not say how the direct baseline for each tract is computed. Describe the steps from the sources to what is drawn in the comparison display, and justify any simplifications.
- Methodology — Primary challenge design (color maps): The comparison display's color use is not discussed. Explain the color choices for the marks and groups, and why they suit the measures and are distinguishable.
- Methodology — Primary challenge evidence: Add a comparison of your ranked pairing against a stock display for the same task (for example a plain scatterplot), or a planned expert or user check.
- Methodology — Reachability challenge design (Units): The paper does not justify the choice of tracts over other units. For example, "tracts are the smallest units with reliable population counts for the area".
- Methodology — Reachability challenge design (Road layer): Your road layer does not follow the clinic accessibility map for the road encoding: in the clinic map, the roads from each area to its closest clinics are colored by travel time on the same scale as the areas, and stay visible where they cross an area of the same color. Also, Fig. 1 is too small to see how your routes read against the tract fills.
- Video — Visibility: the video is unlisted, which is accepted only for the pre-submission. Make it public on YouTube for the final submission: an unlisted video then loses all the video points.
- Presentation — Length: the deck has 10 slides, too many for a 5-minute presentation and demo. Narrow it to about 8 slides for the 5 minutes, and keep the rest after the closing slide as backup for questions.

> *Note: The competitive adjustment normalizes scores relative to the top performing projects in the cohort.*