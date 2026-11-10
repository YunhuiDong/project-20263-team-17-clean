# Data delivery measurements

Measured 9 November 2026 (Los Angeles; 10 November UTC). MB means 1,000,000 bytes; gzip means an independent level-6 encoding unless stated otherwise. The previous deployment source is commit `5267ecf424cda3b68344b5ea32ea1fa04f275d43`.

| Data scope | Previous bytes | Optimized bytes | Reduction |
| --- | ---: | ---: | ---: |
| Initial model JSON, before local details | 50,776,865 | 3,567,013 | 93.0% |
| All runtime assets | 527,091,872 | 205,791,778 | 61.0% |
| Initial model JSON, gzip level 6 | 15,402,487 | 652,251 | 95.8% |

The optimized initial requests are `atlas.json` (3,035,200 bytes; 449,990 gzip) and `scenarios/15-0.json` (531,813 bytes; 202,261 gzip). Initial sizes exclude JavaScript, CSS, map tiles and selected-place details. The first selected tract also loads a small local detail file after the overview; it does not block the city overview. Across all 7,052 runtime files, independent gzip bodies total 72,756,573 bytes; a normal visit does not fetch them all. This sum is neither Git pack size nor a claim about the deployed server's compression.

The exporter removes `base.json`, source manifests and unconsumed analysis reports from the web deployment, drops unencoded attributes, and encodes rounded display paths/footprint rings. Citywide scenarios and sparse destination-removal contributions are computed offline; local OD rows and geometry load by selected tract/store. All budgets, waits and numerical model values remain available. See [runtime-data.md](runtime-data.md) for the schema and precision boundary.

## Browser diagnostic observations

Production Vite previews were inspected in Chrome 157 on the same Mac at a 1440 x 756 CSS-pixel viewport, DPR 2, without network/CPU throttling. The original source was copied into an ignored temporary directory with only a ready-frame console timer added. The optimized app exposes the equivalent report only with `?perf=1`; no telemetry is sent.

In first local navigations, the original atlas resource reported a 15,340,242-byte compressed HTTP body / 50,776,865-byte decoded body and the optimized overview plus scenario reported 652,251 / 3,567,013 bytes. These measured HTTP bodies differ from the common-level gzip comparison above because server compression settings differ. The console ready-frame samples were 7,335.2 ms before and 647.1 ms after. Baseline reload samples varied from 1,149.3 to 8,518.7 ms; one scenario-change sample was 5,694.8 ms despite a 42.4 ms data request. Browser tab visibility, animation-frame scheduling and other desktop activity were not controlled. These are diagnostic traces, not repeatable latency or interaction-speed claims; the paper therefore reports deterministic data sizes and design changes rather than a speedup factor.

`foodprint:overview` ends at an animation frame after overview/scenario React readiness. It does not certify that all map tiles, GPU layers or selected details have painted. `foodprint:scenario-interaction` starts in the budget/wait/closure handler and ends at a ready frame. Initial setup also produces a scenario measurement and must not be counted as a user interaction. To obtain publishable latency results, use controlled foreground runs with a declared cache policy and report multiple repetitions, external tiles separately, and the deployment network/device.

## Verification

- 48 JavaScript tests passed; 37 Python tests completed with 36 passing and the explicit raw-source integration check skipped because a normal clone has no raw inputs.
- Serialized validation checks all 1,043,505 sparse OD tuples, 108,074 paths / 6,784,017 vertices and 7,031 lazy detail chunks.
- Full-model reconstruction checks all 18 scenarios, 19 closure cases and 18 catchments, plus 18,783,090 per-contribution scenario masks.
- A separate comparison with the original frozen atlas checked all 10,995 origin records exactly; independent frontend checks compared 204,776 metric fields across four selected scenarios.
- Browser inspection retained default 94.7% / 88.5% coverage/alternatives, 92.6% supermarket coverage with 30-second waits, the Brooklyn tract 191 rejected-connector example, Rosemary's 20-tract catchment, closure/restore states and complete citywide method statistics.

The source/geometry/model checks establish consistency, not real-world walking accuracy or user-study evidence. The remaining 205.79 MB consists of derived, on-demand runtime data; no raw source archive is deployed.
