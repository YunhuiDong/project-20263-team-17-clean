import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  Footprints,
  Info,
  Layers3,
  Leaf,
  MapPin,
  RotateCcw,
  Search,
  ShoppingBasket,
  Store,
  X,
} from "lucide-react";
import AccessMap, {
  MAP_TIME_COLORS,
  MAP_LOST_ACCESS_COLOR,
} from "./components/AccessMap.jsx";
import ComparisonChart from "./components/ComparisonChart.jsx";
import { getCellMetrics } from "./lib/analysis.js";

const n = (value) =>
  value === null || value === undefined || !Number.isFinite(value)
    ? "—"
    : value.toFixed(1);
const pct = (count, total) => (total ? Math.round((count / total) * 100) : 0);
const modeNames = {
  supermarket: "Walking time",
  convenience: "Walking time",
  difference: "Access difference",
  choices: "Nearby choices",
  impact: "Closure impact",
};

function MethodDialog({ data, onClose }) {
  useEffect(() => {
    const listener = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, [onClose]);
  return (
    <div className="dialog-shade" onClick={onClose}>
      <section
        className="method-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="method-title"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="icon-button close-dialog"
          onClick={onClose}
          aria-label="Close methodology"
        >
          <X size={22} />
        </button>
        <span className="eyebrow">BEHIND THE ATLAS</span>
        <h2 id="method-title">A walk through the method.</h2>
        <p className="dialog-intro">
          Foodprint compares geographic access to SNAP-authorized food
          retailers. Every map cell represents a sampled location, rather than a
          household or a population count.
        </p>
        <div className="method-grid">
          <article>
            <span className="step-number">01</span>
            <h3>Two kinds of destinations</h3>
            <p>
              “Supermarkets & large stores” combines USDA’s{" "}
              <code>Supermarket</code> and <code>Super Store</code> categories.
              “Convenience stores” uses <code>Convenience Store</code>.
              Pharmacies, restaurants, farmers markets and other grocery
              categories are excluded. SNAP coverage is a subset of all
              retailers; it does not measure prices, nutrition or inventory.
            </p>
          </article>
          <article>
            <span className="step-number">02</span>
            <h3>Computed walking access</h3>
            <p>
              Shortest paths are computed offline on an OpenStreetMap walking
              network, at an assumed constant 4.8 km/h. Cell centers and store
              coordinates connect to nearby network nodes. Those short
              connectors are estimates; entrances, crossings, slopes and opening
              hours are not individually verified.
            </p>
          </article>
          <article>
            <span className="step-number">03</span>
            <h3>Compare like with like</h3>
            <p>
              The same grid, network, speed and threshold are used for both
              store groups. The difference is supermarket time minus convenience
              time. Negative values favor supermarkets; positive values favor
              convenience stores. Nearby choice counts use network travel time,
              rather than a circular buffer.
            </p>
          </article>
          <article>
            <span className="step-number">04</span>
            <h3>Explore a closure</h3>
            <p>
              A hypothetical closure removes one destination and recomputes the
              nearest remaining store from the precomputed times. Routes and the
              threshold remain fixed. This is a what-if scenario, not a claim
              that a store is closed. A store’s catchment includes every cell
              within the threshold, even if another store is closer.
            </p>
          </article>
        </div>
        <div className="method-note">
          <Info size={19} />
          <p>
            City-edge effects: nearby stores outside Santa Monica are included
            by default. Land cells can include commercial, industrial and
            recreational areas. Coverage percentages describe sampled cells, not
            residents. Routes can cross the municipal boundary.
          </p>
        </div>
        <h3>Sources & reproducibility</h3>
        <ul className="source-list">
          <li>
            <a
              href="https://www.arcgis.com/home/item.html?id=8b260f9a10b0459aa441ad8588c2251c"
              target="_blank"
              rel="noreferrer"
            >
              USDA SNAP Retailer Locator ↗
            </a>{" "}
            — current authorized retailers; public download. The item does not
            specify a license identifier.
          </li>
          <li>
            <a
              href="https://gis.santamonica.gov/server/rest/services/City_Boundary/FeatureServer/0"
              target="_blank"
              rel="noreferrer"
            >
              City of Santa Monica boundary ↗
            </a>{" "}
            — analysis origins are clipped to the city.
          </li>
          <li>
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              OpenStreetMap contributors ↗
            </a>{" "}
            — walking network, © OSM contributors, ODbL. OpenStreetMap provides
            the map tiles.
          </li>
        </ul>
        <details>
          <summary>Dataset metadata and validation</summary>
          <pre>{JSON.stringify(data.meta, null, 2)}</pre>
        </details>
        <p className="small text-secondary mt-3 mb-0">
          The repository includes the data-building script, assumptions and
          reproducible checks. This atlas supports exploration; it does not
          establish food insecurity or a causal relationship.
        </p>
      </section>
    </div>
  );
}

export default function App() {
  const [data, setData] = useState(null),
    [network, setNetwork] = useState(null),
    [error, setError] = useState("");
  const [mode, setMode] = useState("difference"),
    [walkGroup, setWalkGroup] = useState("supermarket");
  const [threshold, setThreshold] = useState(15),
    [includeOutside, setIncludeOutside] = useState(true);
  const [selectedCellId, setSelectedCellId] = useState(null),
    [selectedStoreId, setSelectedStoreId] = useState(null);
  const [closedStoreId, setClosedStoreId] = useState(null),
    [scenarioEnabled, setScenarioEnabled] = useState(false);
  const [layers, setLayers] = useState({
    grid: true,
    stores: true,
    routes: true,
    catchment: true,
  });
  const [methodOpen, setMethodOpen] = useState(false),
    [query, setQuery] = useState("");
  useEffect(() => {
    const abort = new AbortController();
    Promise.all(
      ["analysis", "network"].map((name) =>
        fetch(`${import.meta.env.BASE_URL}data/${name}.json`, {
          signal: abort.signal,
        }).then((r) => {
          if (!r.ok) throw new Error(`Unable to load ${name} (${r.status}).`);
          return r.json();
        }),
      ),
    )
      .then(([d, g]) => {
        setData(d);
        setNetwork(g);
        const near = [...d.cells].sort(
          (a, b) =>
            (a.center[0] + 118.482) ** 2 +
            (a.center[1] - 34.021) ** 2 -
            ((b.center[0] + 118.482) ** 2 + (b.center[1] - 34.021) ** 2),
        );
        setSelectedCellId(near[0]?.id ?? null);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => abort.abort();
  }, []);
  const excludedStoreId = scenarioEnabled ? closedStoreId : null;
  const options = useMemo(
    () => ({ threshold, includeOutside, excludedStoreId }),
    [threshold, includeOutside, excludedStoreId],
  );
  const metrics = useMemo(
    () =>
      data
        ? data.cells.map((c) => ({
            ...getCellMetrics(c, data.stores, options),
            id: c.id,
          }))
        : [],
    [data, options],
  );
  const selectedCell = data?.cells.find((c) => c.id === selectedCellId);
  const selectedMetrics = metrics.find((c) => c.id === selectedCellId);
  const selectedStore = data?.stores.find((s) => s.id === selectedStoreId);
  const visibleStores = useMemo(
    () =>
      data?.stores.filter((s) => includeOutside || s.insideCity !== false) ??
      [],
    [data, includeOutside],
  );
  const superStores = visibleStores.filter((s) => s.group === "supermarket");
  const closedStore = data?.stores.find((s) => s.id === excludedStoreId);
  const summary = useMemo(
    () => ({
      superAccess: metrics.filter(
        (m) => m.supermarketTime !== null && m.supermarketTime <= threshold,
      ).length,
      convenienceAccess: metrics.filter(
        (m) => m.convenienceTime !== null && m.convenienceTime <= threshold,
      ).length,
      multi: metrics.filter((m) => m.supermarketCount >= 2).length,
      single: metrics.filter((m) => m.supermarketCount === 1).length,
      lost: metrics.filter((m) => m.lostSupermarketAccess).length,
    }),
    [metrics, threshold],
  );
  const ranked = useMemo(
    () =>
      [...metrics]
        .filter((m) =>
          excludedStoreId
            ? m.becameUnreachable || m.impactMinutes > 0
            : m.difference !== null,
        )
        .sort((a, b) =>
          excludedStoreId
            ? Number(b.becameUnreachable) - Number(a.becameUnreachable) ||
              (b.impactMinutes ?? 0) - (a.impactMinutes ?? 0)
            : Math.abs(b.difference) - Math.abs(a.difference),
        )
        .slice(0, 5),
    [metrics, excludedStoreId],
  );
  const storeResults = useMemo(
    () =>
      query.trim()
        ? visibleStores
            .filter((s) =>
              `${s.name} ${s.address}`
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .slice(0, 5)
        : [],
    [visibleStores, query],
  );
  function chooseCell(id) {
    setSelectedCellId(id);
    setSelectedStoreId(null);
  }
  function chooseStore(id) {
    setSelectedStoreId(id);
    setQuery("");
  }
  function toggleScenario(enabled) {
    setScenarioEnabled(enabled);
    if (enabled) {
      if (!superStores.some((s) => s.id === closedStoreId)) {
        const nearest = selectedMetrics?.supermarketIndex;
        setClosedStoreId(
          (nearest != null ? data.stores[nearest]?.id : null) ??
            superStores[0]?.id ??
            null,
        );
      }
      setMode("impact");
    } else if (mode === "impact") setMode("difference");
  }
  function reset() {
    setThreshold(15);
    setMode("difference");
    setWalkGroup("supermarket");
    setIncludeOutside(true);
    setScenarioEnabled(false);
    setClosedStoreId(null);
    setSelectedStoreId(null);
    setQuery("");
    setLayers({ grid: true, stores: true, routes: true, catchment: true });
  }
  function exportCsv() {
    const header = [
      "cell_id",
      "longitude",
      "latitude",
      "supermarket_minutes",
      "convenience_minutes",
      "difference_minutes",
      "supermarkets_within_threshold",
      "convenience_within_threshold",
      "closure_impact_minutes",
      "lost_supermarket_access",
      "baseline_supermarket_minutes",
      "became_unreachable",
      "threshold_minutes",
      "excluded_store_id",
      "include_outside_city",
    ];
    const rows = data.cells.map((c, i) => {
      const m = metrics[i];
      return [
        c.id,
        ...c.center,
        m.supermarketTime,
        m.convenienceTime,
        m.difference,
        m.supermarketCount,
        m.convenienceCount,
        m.impactMinutes,
        m.lostSupermarketAccess,
        m.baselineSupermarketTime,
        m.becameUnreachable,
        threshold,
        excludedStoreId ?? "",
        includeOutside,
      ];
    });
    const content = [header, ...rows]
      .map((row) => row.map((v) => (v == null ? "" : String(v))).join(","))
      .join("\n");
    const url = URL.createObjectURL(
      new Blob([content], { type: "text/csv;charset=utf-8;" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "foodprint-current-analysis.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  if (!data || !network)
    return (
      <div className="loading-screen">
        <div className="brand-mark">
          <Leaf size={28} />
        </div>
        <h1>Foodprint</h1>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button
              className="btn btn-primary"
              onClick={() => location.reload()}
            >
              Try again
            </button>
          </>
        ) : (
          <>
            <div className="loading-line" />
            <p>Preparing the Santa Monica walking atlas…</p>
            <span>Real destinations. Computed paths. Local choices.</span>
          </>
        )}
      </div>
    );
  const selectedStoreIndex = selectedStore
    ? data.stores.findIndex((s) => s.id === selectedStore.id)
    : -1;
  const catchmentCount = selectedStore
    ? data.cells.filter(
        (c) =>
          c.times[selectedStoreIndex] != null &&
          c.times[selectedStoreIndex] <= threshold,
      ).length
    : 0;
  const actualMode = mode === "walk" ? walkGroup : mode;
  return (
    <>
      <header className="app-header">
        <a
          className="brand"
          href="#"
          aria-label="Foodprint home"
          onClick={(e) => {
            e.preventDefault();
            reset();
          }}
        >
          <span className="brand-mark">
            <Leaf size={21} />
          </span>
          <span>
            foodprint<span className="brand-dot">.</span>
          </span>
        </a>
        <div className="header-divider" />
        <span className="header-description">THE FOOD ACCESS ATLAS</span>
        <nav className="header-nav">
          <button
            className="nav-active"
            onClick={() =>
              document
                .getElementById("explorer")
                .scrollIntoView({ behavior: "smooth" })
            }
          >
            Explore
          </button>
          <button onClick={() => setMethodOpen(true)}>
            Method & data <ArrowRight size={14} />
          </button>
        </nav>
        <span className="city-badge">
          <MapPin size={13} /> Santa Monica, CA
        </span>
      </header>
      <main className="app-main">
        <section className="intro-row">
          <div>
            <div className="eyebrow">
              <span className="live-dot" /> A CITY, SEEN ON FOOT
            </div>
            <h1>How far is your next food choice?</h1>
            <p>
              Explore walking access to supermarkets and convenience stores.
              <br className="desktop-break" /> Discover nearby alternatives, and
              what changes when one store is unavailable.
            </p>
          </div>
          <button className="btn export-button" onClick={exportCsv}>
            <ArrowDownToLine size={16} /> Export current analysis
          </button>
        </section>
        <section className="stats-row" aria-label="Current coverage statistics">
          <Stat
            icon={<ShoppingBasket size={18} />}
            value={`${pct(summary.superAccess, metrics.length)}%`}
            label={`${threshold}-min supermarket access`}
            suffix={`${superStores.filter((s) => s.id !== excludedStoreId).length} destinations · sampled cells`}
            color="teal"
          />
          <Stat
            icon={<Store size={18} />}
            value={`${pct(summary.convenienceAccess, metrics.length)}%`}
            label={`${threshold}-min convenience access`}
            suffix={`${visibleStores.filter((s) => s.group === "convenience" && s.id !== excludedStoreId).length} destinations · sampled cells`}
            color="coral"
          />
          <Stat
            icon={<Layers3 size={18} />}
            value={`${pct(summary.multi, metrics.length)}%`}
            label="Two or more supermarket choices"
            suffix={`Within a ${threshold}-minute walk`}
            color="olive"
          />
          <Stat
            icon={<Footprints size={18} />}
            value={excludedStoreId ? summary.lost : summary.single}
            label={
              excludedStoreId
                ? "Cells losing supermarket access"
                : "Cells with one supermarket choice"
            }
            suffix={
              excludedStoreId
                ? "Compared with all stores available"
                : "Within the selected walking threshold"
            }
            color="sand"
          />
        </section>
        <section
          className="explorer"
          id="explorer"
          aria-label="Food access map explorer"
        >
          <aside className="control-panel">
            <div className="panel-heading">
              <span className="eyebrow">MAKE IT YOUR WALK</span>
              <button
                className="icon-button"
                onClick={reset}
                aria-label="Reset all filters"
                title="Reset all filters"
              >
                <RotateCcw size={15} />
              </button>
            </div>
            <h2>Explore access</h2>
            <label className="control-label" htmlFor="walking-threshold">
              Walking budget{" "}
              <span>
                {threshold}
                <small> min</small>
              </span>
            </label>
            <input
              id="walking-threshold"
              className="form-range walk-range"
              type="range"
              min="5"
              max="30"
              step="5"
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
            />
            <div className="range-labels">
              <span>5 minutes</span>
              <span>30 minutes</span>
            </div>
            <p className="control-hint">
              Estimated at 4.8 km/h on the walking network.
            </p>
            <label className="control-label mt-4">Map view</label>
            <div className="view-options">
              {[["walk", Footprints, "Walking time"]].map(
                ([id, Icon, label]) => (
                  <button
                    key={id}
                    className={`view-option ${mode === id ? "selected" : ""}`}
                    onClick={() => setMode(id)}
                  >
                    <Icon size={16} />
                    {label}
                    {mode === id && <Check size={14} />}
                  </button>
                ),
              )}
              <button
                className={`view-option ${mode === "difference" ? "selected" : ""}`}
                onClick={() => setMode("difference")}
              >
                <Layers3 size={16} /> Access difference
                {mode === "difference" && <Check size={14} />}
              </button>
              <button
                className={`view-option ${mode === "choices" ? "selected" : ""}`}
                onClick={() => setMode("choices")}
              >
                <ShoppingBasket size={16} /> Nearby choices
                {mode === "choices" && <Check size={14} />}
              </button>
            </div>
            {mode === "walk" && (
              <div className="segmented mt-2">
                <button
                  className={walkGroup === "supermarket" ? "active" : ""}
                  onClick={() => setWalkGroup("supermarket")}
                >
                  Supermarket
                </button>
                <button
                  className={walkGroup === "convenience" ? "active" : ""}
                  onClick={() => setWalkGroup("convenience")}
                >
                  Convenience
                </button>
              </div>
            )}
            <div className={`scenario-box ${scenarioEnabled ? "enabled" : ""}`}>
              <div className="form-check form-switch">
                <input
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  id="closure-switch"
                  checked={scenarioEnabled}
                  onChange={(e) => toggleScenario(e.target.checked)}
                />
                <label className="form-check-label" htmlFor="closure-switch">
                  What if a store closes?
                </label>
              </div>
              <p>Explore a hypothetical loss of one supermarket.</p>
              {scenarioEnabled && (
                <>
                  <select
                    className="form-select form-select-sm"
                    aria-label="Temporarily unavailable store"
                    value={closedStoreId ?? ""}
                    onChange={(e) => {
                      setClosedStoreId(e.target.value);
                      setMode("impact");
                    }}
                  >
                    {superStores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <button
                    className={`scenario-view ${mode === "impact" ? "active" : ""}`}
                    onClick={() => setMode("impact")}
                  >
                    View closure impact <ArrowRight size={13} />
                  </button>
                </>
              )}
            </div>
            <div className="control-label layer-label">Visible layers</div>
            {[
              ["grid", "Access grid"],
              ["stores", "Store locations"],
              ["routes", "Walking routes"],
              ["catchment", "Selected store catchment"],
            ].map(([id, label]) => (
              <div className="form-check layer-check" key={id}>
                <input
                  className="form-check-input"
                  type="checkbox"
                  id={`layer-${id}`}
                  checked={layers[id]}
                  onChange={(e) =>
                    setLayers({ ...layers, [id]: e.target.checked })
                  }
                />
                <label className="form-check-label" htmlFor={`layer-${id}`}>
                  {label}
                </label>
              </div>
            ))}
            <div className="boundary-option form-check">
              <input
                className="form-check-input"
                type="checkbox"
                id="outside-stores"
                checked={includeOutside}
                onChange={(e) => {
                  setIncludeOutside(e.target.checked);
                  if (!e.target.checked) {
                    if (
                      data.stores.find((s) => s.id === closedStoreId)
                        ?.insideCity === false
                    ) {
                      setClosedStoreId(null);
                      setScenarioEnabled(false);
                      setMode("difference");
                    }
                    if (selectedStore?.insideCity === false)
                      setSelectedStoreId(null);
                  }
                }}
              />
              <label className="form-check-label" htmlFor="outside-stores">
                Include nearby stores outside city
              </label>
            </div>
            <button className="method-link" onClick={() => setMethodOpen(true)}>
              <Info size={14} /> Understand the data & assumptions
            </button>
          </aside>
          <div className="map-column">
            <div className="map-topbar">
              <div>
                <span className="map-title">
                  {modeNames[actualMode] ?? "Walking time"}
                </span>
                <span className="map-subtitle">
                  {actualMode === "difference"
                    ? "Supermarket time − convenience time"
                    : actualMode === "choices"
                      ? `Supermarkets within ${threshold} minutes`
                      : actualMode === "impact"
                        ? "Additional minutes to the nearest supermarket"
                        : `Minutes to the nearest ${actualMode === "convenience" ? "convenience store" : "supermarket"}`}
                </span>
              </div>
              <span className="map-tag">{metrics.length} sampled cells</span>
            </div>
            <div className="map-stage">
              <AccessMap
                data={data}
                network={network}
                mode={actualMode}
                threshold={threshold}
                excludedStoreId={excludedStoreId}
                includeOutside={includeOutside}
                selectedCellId={selectedCellId}
                selectedStoreId={selectedStoreId}
                layers={layers}
                onSelectCell={chooseCell}
                onSelectStore={chooseStore}
              />
              <div className="map-legend">
                <Legend mode={actualMode} />
              </div>
            </div>
            <div className="map-footer">
              <span>
                <span className="legend-dot supermarket" /> Supermarket & large
                store
              </span>
              <span>
                <span className="legend-dot convenience" /> Convenience store
              </span>
              <span className="map-footer-tip">
                Click a cell or store to explore
              </span>
            </div>
          </div>
          <aside className="detail-panel">
            <div className="store-search">
              <Search size={15} />
              <input
                aria-label="Search a store"
                placeholder="Find a store…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button onClick={() => setQuery("")} aria-label="Clear search">
                  <X size={13} />
                </button>
              )}
              {query && (
                <div className="search-results">
                  {storeResults.length ? (
                    storeResults.map((s) => (
                      <button key={s.id} onClick={() => chooseStore(s.id)}>
                        <strong>{s.name}</strong>
                        <small>{s.address}</small>
                      </button>
                    ))
                  ) : (
                    <p>No matching stores</p>
                  )}
                </div>
              )}
            </div>
            {selectedStore ? (
              <>
                <div className="detail-kicker">
                  <MapPin size={13} /> SELECTED STORE
                  <button
                    className="icon-button"
                    onClick={() => setSelectedStoreId(null)}
                    aria-label="Clear selected store"
                  >
                    <X size={14} />
                  </button>
                </div>
                <h3 className="store-title">{selectedStore.name}</h3>
                <p className="detail-address">{selectedStore.address}</p>
                <span className={`store-type-tag ${selectedStore.group}`}>
                  {selectedStore.type}
                </span>
                {selectedStore.insideCity === false && (
                  <p className="small text-secondary mt-2">
                    Nearby destination outside Santa Monica
                  </p>
                )}
                <div className="catchment-stat">
                  <strong>
                    {selectedStore.id === excludedStoreId
                      ? "0"
                      : catchmentCount}
                  </strong>
                  <span>cells within a {threshold}-minute walk</span>
                </div>
                <p className="detail-explanation">
                  {selectedStore.id === excludedStoreId
                    ? "This store is unavailable in the current hypothetical scenario."
                    : "The highlighted catchment includes every reachable cell within your walking budget, even when another store is closer."}
                </p>
                <div className="route-note">
                  <Footprints size={17} />
                  <p>
                    Up to 30 representative paths are shown for legibility. Thin
                    connectors estimate the link to the street network.
                  </p>
                </div>
                {selectedStore.group === "supermarket" && (
                  <button
                    className="btn detail-scenario-btn"
                    onClick={() => {
                      setClosedStoreId(selectedStore.id);
                      setScenarioEnabled(true);
                      setMode("impact");
                    }}
                  >
                    Test this store’s closure <ArrowRight size={15} />
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="detail-kicker">
                  <MapPin size={13} /> SELECTED LOCATION
                </div>
                <h3>Your neighborhood walk</h3>
                <p className="detail-address">
                  {selectedCell?.id}{" "}
                  <span>
                    · {selectedCell?.center[1].toFixed(4)},{" "}
                    {selectedCell?.center[0].toFixed(4)}
                  </span>
                </p>
                <NearestCard
                  group="supermarket"
                  label="Supermarket & large store"
                  metric={selectedMetrics}
                  data={data}
                  threshold={threshold}
                  onChoose={chooseStore}
                />
                <NearestCard
                  group="convenience"
                  label="Convenience store"
                  metric={selectedMetrics}
                  data={data}
                  threshold={threshold}
                  onChoose={chooseStore}
                />
                <div className="difference-callout">
                  {selectedMetrics?.difference == null ? (
                    <>
                      <strong>No complete comparison</strong>
                      <p>
                        One store group has no connected destination from this
                        cell.
                      </p>
                    </>
                  ) : (
                    <>
                      <strong>
                        {Math.abs(selectedMetrics.difference) < 0.5
                          ? "A similar walk"
                          : `${Math.abs(selectedMetrics.difference).toFixed(1)} min ${selectedMetrics.difference > 0 ? "longer" : "shorter"}`}
                      </strong>
                      <p>
                        {Math.abs(selectedMetrics.difference) < 0.5
                          ? "The two nearest store types are less than half a minute apart."
                          : `To the nearest supermarket, compared with the nearest convenience store.`}
                      </p>
                    </>
                  )}
                </div>
                {excludedStoreId && (
                  <div className="closure-detail">
                    <span className="eyebrow">HYPOTHETICAL CLOSURE</span>
                    <strong>
                      {selectedMetrics?.becameUnreachable
                        ? "No remaining route"
                        : `${n(selectedMetrics?.impactMinutes)} additional minutes`}
                    </strong>
                    <p>After removing {closedStore?.name}.</p>
                    {selectedMetrics?.lostSupermarketAccess && (
                      <span className="lost-badge">
                        Loses {threshold}-minute supermarket access
                      </span>
                    )}
                  </div>
                )}
                <div className="route-note">
                  <Footprints size={17} />
                  <p>
                    Two routes, one starting point. Select a store to explore
                    its full walking catchment.
                  </p>
                </div>
              </>
            )}
            <div className="scope-note">
              <Info size={14} />
              <span>
                SNAP-authorized retailers only.
                <br />
                Geographic access, not food affordability.
              </span>
            </div>
          </aside>
        </section>
        <section className="insights-row row g-4">
          <div className="col-lg-7">
            <article className="insight-card chart-card">
              <div className="section-top">
                <div>
                  <span className="eyebrow">BEYOND THE NEAREST STORE</span>
                  <h2>Same city. Different walks.</h2>
                </div>
                <span className="pill">LINKED TO MAP</span>
              </div>
              <p>
                Each dot is one sampled cell. Click a dot to inspect its routes.
              </p>
              <ComparisonChart
                cells={data.cells}
                stores={data.stores}
                threshold={threshold}
                excludedStoreId={excludedStoreId}
                includeOutside={includeOutside}
                selectedCellId={selectedCellId}
                onSelectCell={chooseCell}
              />
            </article>
          </div>
          <div className="col-lg-5">
            <article className="insight-card">
              <div className="section-top">
                <div>
                  <span className="eyebrow">TAKE A CLOSER LOOK</span>
                  <h2>
                    {excludedStoreId
                      ? "Where the closure matters"
                      : "Where access differs most"}
                  </h2>
                </div>
                <ArrowRight size={19} />
              </div>
              <p>
                {excludedStoreId
                  ? "The largest increases in supermarket walking time."
                  : "The largest gaps between the two nearest store types."}
              </p>
              <div className="table-responsive">
                <table className="table comparison-table">
                  <thead>
                    <tr>
                      <th>Location</th>
                      <th>Market</th>
                      <th>Convenience</th>
                      <th>{excludedStoreId ? "Impact" : "Gap"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranked.map((m) => (
                      <tr
                        key={m.id}
                        className={
                          m.id === selectedCellId ? "selected-row" : ""
                        }
                      >
                        <td>
                          <button onClick={() => chooseCell(m.id)}>
                            {m.id}
                            <ArrowRight size={12} />
                          </button>
                        </td>
                        <td>
                          {n(m.supermarketTime)}
                          <small> min</small>
                        </td>
                        <td>
                          {n(m.convenienceTime)}
                          <small> min</small>
                        </td>
                        <td>
                          <span
                            className={
                              (excludedStoreId
                                ? m.impactMinutes
                                : m.difference) > 0
                                ? "gap-coral"
                                : "gap-teal"
                            }
                          >
                            {excludedStoreId
                              ? "+"
                              : m.difference > 0
                                ? "+"
                                : ""}
                            {excludedStoreId && m.becameUnreachable
                              ? "No route"
                              : n(
                                  excludedStoreId
                                    ? m.impactMinutes
                                    : m.difference,
                                )}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!ranked.length && (
                  <p className="empty-ranking">
                    No connected cells show a time increase in this scenario.
                  </p>
                )}
              </div>
              <div className="reading-note">
                <span className="small-leaf">
                  <Leaf size={17} />
                </span>
                <p>
                  Being close to one store is different from having
                  alternatives. Try the{" "}
                  <button onClick={() => setMode("choices")}>
                    Nearby choices
                  </button>{" "}
                  view to explore that difference.
                </p>
              </div>
            </article>
          </div>
        </section>
        <footer className="page-footer">
          <div className="footer-brand">
            <Leaf size={16} /> foodprint<span> · DSCI 554 · Team 17</span>
          </div>
          <span>USDA SNAP + OpenStreetMap · Offline network analysis</span>
          <button onClick={() => setMethodOpen(true)}>
            Sources, assumptions & limitations <ArrowRight size={13} />
          </button>
        </footer>
      </main>
      {methodOpen && (
        <MethodDialog data={data} onClose={() => setMethodOpen(false)} />
      )}
    </>
  );
}
function Stat({ icon, value, label, suffix, color }) {
  return (
    <article className={`stat-card stat-${color}`}>
      <div className="stat-top">
        <span className="stat-icon">{icon}</span>
        <span className="stat-caption">CURRENT VIEW</span>
      </div>
      <strong className="stat-value">{value}</strong>
      <h2>{label}</h2>
      <p>{suffix}</p>
    </article>
  );
}
function NearestCard({ group, label, metric, data, threshold, onChoose }) {
  const index = metric?.[`${group}Index`],
    time = metric?.[`${group}Time`],
    store = index != null ? data.stores[index] : null,
    count = metric?.[`${group}Count`] ?? 0;
  return (
    <div className={`nearest-card ${group}`}>
      <div className="nearest-label">
        <span className={`legend-dot ${group}`} />
        {label}
      </div>
      <div className="nearest-time">
        {n(time)}
        <small> min walk</small>
        <span
          className={`within-badge${Number.isFinite(time) && time <= threshold ? "" : " outside-budget"}`}
        >
          {Number.isFinite(time) ? (
            time <= threshold ? (
              <><Check size={11} /> Within budget</>
            ) : (
              <><X size={11} /> Over budget</>
            )
          ) : (
            <><X size={11} /> No connected route</>
          )}
        </span>
      </div>
      <button
        className="nearest-store"
        disabled={!store}
        onClick={() => store && onChoose(store.id)}
      >
        {store?.name ?? "No connected destination"}
        {store && <ArrowRight size={13} />}
      </button>
      <div className="nearest-choices">
        <strong>{count}</strong> {count === 1 ? "choice" : "choices"} within{" "}
        {threshold} minutes
      </div>
    </div>
  );
}
function Legend({ mode }) {
  if (mode === "difference")
    return (
      <>
        <strong>Difference in walking time</strong>
        <div className="legend-gradient difference" />
        <div className="legend-ends">
          <span>Supermarket closer</span>
          <span>Convenience closer</span>
        </div>
        <small>
          −15 min <span>0</span> +15 min
        </small>
      </>
    );
  if (mode === "impact")
    return (
      <>
        <strong>Extra walking time after closure</strong>
        <div className="legend-gradient impact" />
        <div className="legend-ends">
          <span>No change</span>
          <span>+15 min or more</span>
        </div>
        <div className="legend-status">
          <i style={{ background: MAP_LOST_ACCESS_COLOR }} /> Loses access
          within budget
        </div>
      </>
    );
  if (mode === "choices")
    return (
      <>
        <strong>Supermarkets within walking budget</strong>
        <div className="legend-swatches">
          {[...MAP_TIME_COLORS].reverse().map((c, i) => (
            <span
              key={c}
              style={{ background: c, color: i === 4 ? "white" : "#294a39" }}
            >
              {i === 4 ? "4+" : i}
            </span>
          ))}
        </div>
      </>
    );
  return (
    <>
      <strong>Estimated walk to nearest store</strong>
      <div className="legend-swatches time">
        {[
          ["#236f61", "0–5"],
          ["#76a994", "5–10"],
          ["#b8d3bd", "10–15"],
          ["#e7dfbb", "15–20"],
          ["#dba58e", "20+"],
        ].map(([c, l]) => (
          <span key={c} style={{ background: c }}>
            {l}
          </span>
        ))}
      </div>
      <div className="legend-ends">
        <span>Minutes on the walking network</span>
      </div>
    </>
  );
}
