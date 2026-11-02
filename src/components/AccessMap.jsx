import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DeckGL } from "@deck.gl/react";
import { WebMercatorViewport } from "@deck.gl/core";
import {
  GeoJsonLayer,
  PathLayer,
  PolygonLayer,
  ScatterplotLayer,
  TextLayer,
} from "@deck.gl/layers";
import Map from "react-map-gl/maplibre";
import * as maplibregl from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { getCellMetrics, reconstructRouteDetails } from "../lib/analysis";
import "./AccessMap.css";

// Emit the module worker as a same-origin Vite asset instead of relying on
// MapLibre's package-relative URL after dependency optimization or bundling.
maplibregl.setWorkerUrl(maplibreWorkerUrl);

export const MAP_STORE_COLORS = {
  supermarket: "#176b5b",
  convenience: "#d57959",
};
export const MAP_TIME_COLORS = [
  "#236f61",
  "#76a994",
  "#b8d3bd",
  "#e7dfbb",
  "#dba58e",
];
export const MAP_LOST_ACCESS_COLOR = "#b5493a";
const GROUP_RGB = { supermarket: [23, 107, 91], convenience: [213, 121, 89] };
const TIME_RGB = [
  [35, 111, 97],
  [118, 169, 148],
  [184, 211, 189],
  [231, 223, 187],
  [219, 165, 142],
];
const DEFAULT_VIEW = {
  longitude: -118.481,
  latitude: 34.022,
  zoom: 12.45,
  pitch: 0,
  bearing: 0,
};
const BASEMAP_STYLE = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
    },
  },
  layers: [
    {
      id: "osm",
      type: "raster",
      source: "osm",
      paint: { "raster-saturation": -0.7, "raster-opacity": 0.7 },
    },
  ],
};

const rgba = (rgb, alpha = 177) => [...rgb, alpha];
const finite = (value) => typeof value === "number" && Number.isFinite(value);
const minutes = (value) =>
  finite(value) ? `${value.toFixed(1)} min` : "No network path";
const interpolate = (a, b, t) =>
  a.map((value, index) =>
    Math.round(value + (b[index] - value) * Math.max(0, Math.min(1, t))),
  );

export function getCellColor(metrics, mode, threshold = 15) {
  if (mode === "difference") {
    if (!finite(metrics.difference)) return [157, 164, 158, 115];
    const value = Math.max(-15, Math.min(15, metrics.difference));
    return rgba(
      value < 0
        ? interpolate([246, 242, 229], [25, 119, 100], -value / 15)
        : interpolate([246, 242, 229], [199, 101, 75], value / 15),
      195,
    );
  }
  if (mode === "choices") {
    const count = Math.max(0, Math.min(4, metrics.supermarketCount));
    return rgba(TIME_RGB[4 - count], 190);
  }
  if (mode === "impact") {
    if (metrics.lostAccess) return [181, 73, 58, 207];
    if (!finite(metrics.impactMinutes)) return [157, 164, 158, 115];
    if (metrics.impactMinutes < 0.1) return [222, 226, 214, 118];
    return rgba(
      interpolate(
        [240, 220, 176],
        [194, 91, 65],
        Math.min(15, metrics.impactMinutes) / 15,
      ),
      194,
    );
  }
  const time =
    mode === "convenience" ? metrics.convenienceTime : metrics.supermarketTime;
  if (!finite(time)) return [157, 164, 158, 115];
  // The same fixed bins serve both categories, so switching cannot change the scale.
  const color = TIME_RGB[Math.min(4, Math.floor(time / 5))];
  return rgba(color, time <= threshold ? 187 : 145);
}

function fitView(cells, element) {
  if (!cells?.length) return DEFAULT_VIEW;
  const longitudes = cells.map((cell) => cell.center[0]);
  const latitudes = cells.map((cell) => cell.center[1]);
  const width = element?.clientWidth || 900;
  const height = element?.clientHeight || 620;
  const fitted = new WebMercatorViewport({ width, height }).fitBounds(
    [
      [Math.min(...longitudes), Math.min(...latitudes)],
      [Math.max(...longitudes), Math.max(...latitudes)],
    ],
    { padding: Math.min(75, width / 7, height / 7) },
  );
  return {
    longitude: fitted.longitude,
    latitude: fitted.latitude,
    zoom: fitted.zoom,
    pitch: 0,
    bearing: 0,
    transitionDuration: 500,
  };
}

function evenlySpaced(items, limit) {
  if (items.length <= limit) return items;
  return Array.from(
    { length: limit },
    (_, i) => items[Math.floor((i * (items.length - 1)) / (limit - 1))],
  );
}

export default function AccessMap({
  data,
  network,
  mode = "supermarket",
  threshold = 15,
  excludedStoreId = null,
  includeOutside = true,
  selectedCellId = null,
  selectedStoreId = null,
  layers: visibility = {
    grid: true,
    stores: true,
    routes: true,
    catchment: true,
  },
  onSelectCell,
  onSelectStore,
}) {
  const containerRef = useRef(null);
  const [viewState, setViewState] = useState(DEFAULT_VIEW);
  const [hover, setHover] = useState(null);
  const [basemapError, setBasemapError] = useState(false);
  const [renderError, setRenderError] = useState(false);
  const stores = data?.stores || [];
  const cells = data?.cells || [];

  useEffect(() => {
    setViewState(fitView(data?.cells, containerRef.current));
  }, [data]);

  const options = useMemo(
    () => ({ threshold, excludedStoreId, includeOutside }),
    [threshold, excludedStoreId, includeOutside],
  );
  const processedCells = useMemo(
    () =>
      cells.map((cell) => ({
        ...cell,
        metrics: getCellMetrics(cell, stores, options),
      })),
    [cells, stores, options],
  );
  const selectedCell = useMemo(
    () => processedCells.find((cell) => cell.id === selectedCellId),
    [processedCells, selectedCellId],
  );
  const selectedStoreIndex = stores.findIndex(
    (store) => store.id === selectedStoreId,
  );
  const selectedStore = stores[selectedStoreIndex];
  const selectedStoreVisible =
    selectedStore && (includeOutside || selectedStore.insideCity);
  const selectedStoreActive =
    selectedStoreVisible && selectedStore.id !== excludedStoreId;
  const visibleStores = useMemo(
    () =>
      stores
        .map((store, index) => ({ ...store, storeIndex: index }))
        .filter((store) => includeOutside || store.insideCity),
    [stores, includeOutside],
  );
  const catchmentCells = useMemo(
    () =>
      selectedStoreActive
        ? processedCells.filter(
            (cell) =>
              finite(cell.times[selectedStoreIndex]) &&
              cell.times[selectedStoreIndex] <= threshold,
          )
        : [],
    [processedCells, selectedStoreIndex, selectedStoreActive, threshold],
  );

  const routes = useMemo(() => {
    if (!network || !visibility.routes) return [];
    let requests = [];
    if (selectedStoreActive) {
      requests = evenlySpaced(catchmentCells, 30).map((cell) => ({
        cell,
        index: selectedStoreIndex,
        representative: true,
      }));
    } else if (selectedCell) {
      const indices = [
        selectedCell.metrics.supermarketIndex,
        selectedCell.metrics.convenienceIndex,
      ];
      requests = indices
        .filter((index) => Number.isInteger(index) && index >= 0)
        .map((index) => ({ cell: selectedCell, index, representative: false }));
    }
    return requests
      .map(({ cell, index, representative }) => {
        const details = reconstructRouteDetails(cell, index, stores, network);
        return details
          ? { ...details, cell, store: stores[index], representative }
          : null;
      })
      .filter(Boolean);
  }, [
    network,
    visibility.routes,
    selectedCell,
    selectedStoreActive,
    selectedStoreIndex,
    catchmentCells,
    stores,
  ]);

  const routeLinks = useMemo(
    () =>
      routes.flatMap((route) =>
        (route.connectors || []).map((path) => ({
          ...route,
          path,
          connector: true,
        })),
      ),
    [routes],
  );
  const boundary = useMemo(() => {
    if (!data?.boundary) return null;
    return data.boundary.type === "Feature" ||
      data.boundary.type === "FeatureCollection"
      ? data.boundary
      : { type: "Feature", properties: {}, geometry: data.boundary };
  }, [data]);

  const deckLayers = useMemo(
    () =>
      [
        new PolygonLayer({
          id: "access-grid",
          data: processedCells,
          visible: visibility.grid !== false,
          getPolygon: (cell) => cell.polygon,
          getFillColor: (cell) => getCellColor(cell.metrics, mode, threshold),
          getLineColor: [255, 255, 249, 80],
          getLineWidth: 0.5,
          lineWidthUnits: "pixels",
          lineWidthMinPixels: 0.35,
          pickable: true,
          onClick: ({ object }) => object && onSelectCell?.(object.id),
          updateTriggers: {
            getFillColor: [mode, threshold, excludedStoreId, includeOutside],
          },
          parameters: { depthTest: false },
        }),
        new GeoJsonLayer({
          id: "city-boundary",
          data: boundary,
          filled: false,
          stroked: true,
          getLineColor: [77, 104, 92, 205],
          getLineWidth: 1.4,
          lineWidthUnits: "pixels",
          pickable: false,
        }),
        new PolygonLayer({
          id: "store-catchment",
          data: catchmentCells,
          visible:
            visibility.catchment !== false && Boolean(selectedStoreActive),
          getPolygon: (cell) => cell.polygon,
          getFillColor: selectedStore
            ? [...GROUP_RGB[selectedStore.group], 35]
            : [0, 0, 0, 0],
          getLineColor: selectedStore
            ? [...GROUP_RGB[selectedStore.group], 160]
            : [0, 0, 0, 0],
          getLineWidth: 0.9,
          lineWidthUnits: "pixels",
          pickable: false,
        }),
        new PathLayer({
          id: "network-route-underlay",
          data: routes,
          getPath: (route) => route.networkPath,
          getColor: [255, 255, 247, 230],
          widthUnits: "pixels",
          getWidth: (route) => (route.representative ? 3 : 6),
          capRounded: true,
          jointRounded: true,
          pickable: false,
        }),
        new PathLayer({
          id: "network-routes",
          data: routes,
          getPath: (route) => route.networkPath,
          getColor: (route) => [
            ...GROUP_RGB[route.store.group],
            route.representative ? 130 : 245,
          ],
          widthUnits: "pixels",
          getWidth: (route) => (route.representative ? 1.6 : 3.5),
          capRounded: true,
          jointRounded: true,
          pickable: true,
        }),
        new PathLayer({
          id: "estimated-endpoint-links",
          data: routeLinks,
          getPath: (route) => route.path,
          getColor: (route) => [...GROUP_RGB[route.store.group], 135],
          widthUnits: "pixels",
          getWidth: 1.3,
          pickable: true,
        }),
        new PolygonLayer({
          id: "selected-grid",
          data: selectedCell ? [selectedCell] : [],
          getPolygon: (cell) => cell.polygon,
          getFillColor: [255, 255, 255, 26],
          getLineColor: [38, 58, 49, 255],
          getLineWidth: 2.8,
          lineWidthUnits: "pixels",
          pickable: false,
        }),
        new ScatterplotLayer({
          id: "store-points",
          data: visibleStores,
          visible: visibility.stores !== false,
          getPosition: (store) => store.coordinates,
          getFillColor: (store) =>
            store.id === excludedStoreId
              ? [130, 133, 125, 220]
              : [...GROUP_RGB[store.group], 250],
          getRadius: (store) => (store.id === selectedStoreId ? 9 : 6),
          radiusUnits: "pixels",
          stroked: true,
          getLineColor: [255, 255, 248],
          getLineWidth: 2,
          lineWidthUnits: "pixels",
          pickable: true,
          onClick: ({ object }) => object && onSelectStore?.(object.id),
          updateTriggers: {
            getFillColor: [excludedStoreId],
            getRadius: [selectedStoreId],
          },
        }),
        new ScatterplotLayer({
          id: "selected-store-ring",
          data: selectedStoreVisible ? [selectedStore] : [],
          getPosition: (store) => store.coordinates,
          filled: false,
          stroked: true,
          getLineColor:
            selectedStore?.id === excludedStoreId
              ? [130, 133, 125]
              : selectedStore
                ? GROUP_RGB[selectedStore.group]
                : [0, 0, 0],
          getRadius: 14,
          radiusUnits: "pixels",
          getLineWidth: 1.4,
          lineWidthUnits: "pixels",
          pickable: false,
        }),
        new TextLayer({
          id: "closed-store-label",
          data: visibleStores.filter((store) => store.id === excludedStoreId),
          getPosition: (store) => store.coordinates,
          getText: () => "×",
          getColor: [255, 255, 255],
          getSize: 16,
          sizeUnits: "pixels",
          fontFamily: "Arial, sans-serif",
          fontWeight: 700,
          getTextAnchor: "middle",
          getAlignmentBaseline: "center",
          pickable: false,
        }),
        new ScatterplotLayer({
          id: "selected-origin",
          data: selectedCell ? [selectedCell] : [],
          getPosition: (cell) => cell.center,
          getFillColor: [38, 58, 49],
          getRadius: 4.5,
          radiusUnits: "pixels",
          stroked: true,
          getLineColor: [255, 255, 248],
          getLineWidth: 2,
          lineWidthUnits: "pixels",
          pickable: false,
        }),
      ].filter(Boolean),
    [
      processedCells,
      mode,
      threshold,
      excludedStoreId,
      includeOutside,
      visibility,
      boundary,
      catchmentCells,
      selectedStore,
      selectedStoreVisible,
      selectedStoreActive,
      routes,
      routeLinks,
      selectedCell,
      visibleStores,
      selectedStoreId,
      onSelectCell,
      onSelectStore,
    ],
  );

  const onHover = useCallback((info) => {
    if (!info.object) {
      setHover(null);
      return;
    }
    setHover({
      x: info.x,
      y: info.y,
      object: info.object,
      layerId: info.layer?.id,
    });
  }, []);

  const hoverStore = hover?.layerId === "store-points" ? hover.object : null;
  const hoverCell =
    hover?.layerId?.startsWith("access-grid") || hover?.object?.metrics
      ? hover?.object
      : null;
  const hoverRoute =
    hover?.layerId === "network-routes" ||
    hover?.layerId === "estimated-endpoint-links"
      ? hover.object
      : null;

  return (
    <div
      className="am-map"
      ref={containerRef}
      aria-label="Interactive Santa Monica food access map"
    >
      <DeckGL
        viewState={viewState}
        onViewStateChange={({ viewState: next }) => setViewState(next)}
        controller={{
          dragRotate: false,
          touchRotate: false,
          maxZoom: 18,
          minZoom: 10,
        }}
        layers={deckLayers}
        onHover={onHover}
        onError={(error) => {
          console.error("[Foodprint map rendering]", error);
          setRenderError(true);
        }}
        getCursor={({ isDragging, isHovering }) =>
          isDragging ? "grabbing" : isHovering ? "pointer" : "grab"
        }
      >
        <Map
          mapStyle={BASEMAP_STYLE}
          mapLib={maplibregl}
          reuseMaps
          attributionControl={false}
          onError={(event) => {
            if (
              event.sourceId === "osm" ||
              /tile\.openstreetmap\.org|(?:load|fetch).*tile|tile.*(?:load|fetch)/i.test(
                event.error?.message || "",
              )
            )
              setBasemapError(true);
          }}
          onSourceData={(event) => {
            if (event.sourceId === "osm" && event.isSourceLoaded)
              setBasemapError(false);
          }}
        />
      </DeckGL>

      <div className="am-map-label">
        <span className="am-place-dot" />
        SANTA MONICA<span className="am-map-label-sub">CALIFORNIA</span>
      </div>
      <div className="am-map-controls" aria-label="Map controls">
        <button
          type="button"
          title="Zoom in"
          aria-label="Zoom in"
          onClick={() =>
            setViewState((value) => ({
              ...value,
              zoom: Math.min(value.zoom + 0.75, 18),
              transitionDuration: 200,
            }))
          }
        >
          +
        </button>
        <button
          type="button"
          title="Zoom out"
          aria-label="Zoom out"
          onClick={() =>
            setViewState((value) => ({
              ...value,
              zoom: Math.max(value.zoom - 0.75, 10),
              transitionDuration: 200,
            }))
          }
        >
          −
        </button>
        <button
          type="button"
          className="am-reset"
          title="Reset map view"
          aria-label="Reset map view"
          onClick={() => setViewState(fitView(cells, containerRef.current))}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          >
            <path d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6" />
          </svg>
        </button>
      </div>
      {(basemapError || renderError) && (
        <div className="am-map-warning" role="status">
          {renderError
            ? "The map could not initialize. Try reloading in a WebGL-capable browser."
            : "Basemap tiles are unavailable. The computed analysis layers remain interactive."}
        </div>
      )}
      {selectedStoreVisible && (
        <div className="am-catchment-note">
          <span
            style={{
              background:
                selectedStore.id === excludedStoreId
                  ? "#82857d"
                  : MAP_STORE_COLORS[selectedStore.group],
            }}
          />
          {selectedStore.id === excludedStoreId
            ? "Selected store is unavailable in this scenario"
            : `${threshold}-minute catchment · ${catchmentCells.length} grid origins`}
        </div>
      )}
      {routes.length > 0 && (
        <div className="am-route-note">
          {routes.some((route) => route.representative)
            ? `${routes.length} representative network routes`
            : "Selected origin · shortest network routes"}
          <span>Thin endpoint links are estimated.</span>
        </div>
      )}
      {!selectedCell && !selectedStore && (
        <div className="am-map-hint">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="m5 3 14 9-7 1-3 7-4-17Z" />
          </svg>
          Click a grid to compare walks, or a store to explore its catchment.
        </div>
      )}
      <div className="am-attribution">
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap contributors
        </a>
      </div>

      {hover && (
        <div
          className="am-tooltip"
          style={{
            left: Math.min(
              hover.x + 15,
              Math.max(8, (containerRef.current?.clientWidth || 900) - 246),
            ),
            top: Math.min(
              hover.y + 15,
              Math.max(8, (containerRef.current?.clientHeight || 620) - 180),
            ),
          }}
        >
          {hoverStore && (
            <>
              <span className="am-tooltip-eyebrow">
                {hoverStore.group === "supermarket"
                  ? "Supermarket / super store"
                  : "Convenience store"}
              </span>
              <strong>{hoverStore.name}</strong>
              <span>{hoverStore.address}</span>
              <small>
                {hoverStore.id === excludedStoreId
                  ? "Unavailable in this scenario"
                  : hoverStore.insideCity
                    ? "Inside Santa Monica"
                    : "Nearby boundary destination"}{" "}
                · Click for catchment
              </small>
            </>
          )}
          {hoverCell && (
            <>
              <span className="am-tooltip-eyebrow">GRID {hoverCell.id}</span>
              <div className="am-tooltip-row">
                <span>Nearest supermarket</span>
                <b>{minutes(hoverCell.metrics.supermarketTime)}</b>
              </div>
              <div className="am-tooltip-row">
                <span>Nearest convenience</span>
                <b>{minutes(hoverCell.metrics.convenienceTime)}</b>
              </div>
              <div className="am-tooltip-row">
                <span>Supermarket choices</span>
                <b>
                  {hoverCell.metrics.supermarketCount} within {threshold} min
                </b>
              </div>
              {mode === "impact" && (
                <div className="am-tooltip-row">
                  <span>Closure impact</span>
                  <b>{minutes(hoverCell.metrics.impactMinutes)}</b>
                </div>
              )}
              <small>Click to inspect the routes</small>
            </>
          )}
          {hoverRoute && (
            <>
              <span className="am-tooltip-eyebrow">
                {hoverRoute.connector
                  ? "Estimated endpoint connection"
                  : "Shortest walking route"}
              </span>
              <strong>{hoverRoute.store.name}</strong>
              <span>
                {minutes(hoverRoute.cell.times[hoverRoute.storeIndex])} from
                grid {hoverRoute.cell.id}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
