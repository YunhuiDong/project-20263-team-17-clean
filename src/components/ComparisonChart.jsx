import { useMemo, useState } from "react";
import { getMetricsForCells } from "../lib/analysis";

const TEAL = "#147d72";
const CORAL = "#db775d";
const MUTED = "#83928a";

/** A linked, equal-scale scatterplot. Each mark is one origin grid, not a person. */
export default function ComparisonChart({
  cells = [],
  stores = [],
  threshold = 15,
  excludedStoreId = null,
  includeOutside = true,
  selectedCellId = null,
  onSelectCell,
}) {
  const [hovered, setHovered] = useState(null);
  const metrics = useMemo(
    () =>
      getMetricsForCells(cells, stores, {
        threshold,
        excludedStoreId,
        includeOutside,
      }),
    [cells, stores, threshold, excludedStoreId, includeOutside],
  );
  const points = metrics.filter(
    (value) => value.supermarketTime !== null && value.convenienceTime !== null,
  );
  const omitted = metrics.length - points.length;
  const selected = metrics.find((value) => value.id === selectedCellId);
  const focused = hovered
    ? metrics.find((value) => value.id === hovered)
    : selected;
  const longest = points.reduce(
    (max, point) => Math.max(max, point.supermarketTime, point.convenienceTime),
    threshold + 1,
  );
  const step = longest > 60 ? 20 : longest > 30 ? 10 : 5;
  const maxTime = Math.max(step * 2, Math.ceil(longest / step) * step);
  const ticks = Array.from(
    { length: Math.floor(maxTime / step) + 1 },
    (_, i) => i * step,
  );
  const plot = { left: 49, top: 18, width: 315, height: 196 };
  const sx = (value) => plot.left + (value / maxTime) * plot.width;
  const sy = (value) =>
    plot.top + plot.height - (value / maxTime) * plot.height;
  const color = (point) =>
    Math.abs(point.difference) < 0.1
      ? MUTED
      : point.difference < 0
        ? TEAL
        : CORAL;
  const activate = (event, id) => {
    if (!event || event.key === "Enter" || event.key === " ") {
      event?.preventDefault();
      onSelectCell?.(id);
    }
  };

  return (
    <div className="comparison-chart" style={{ width: "100%" }}>
      <div className="d-flex justify-content-between align-items-center gap-2 mb-1">
        <span style={{ fontSize: 13, fontWeight: 650, color: "#263f35" }}>
          Walk-time comparison
        </span>
        <span
          style={{
            fontSize: 10,
            color: "#7a887f",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {points.length} comparable grids
        </span>
      </div>
      <p
        style={{
          fontSize: 11,
          lineHeight: 1.5,
          color: "#78857d",
          margin: "0 0 3px",
        }}
      >
        Each point is a grid. Select one to inspect its routes.
      </p>
      <svg
        viewBox="0 0 390 260"
        role="group"
        aria-label="Interactive comparison of walking time to nearest supermarket on the horizontal axis and convenience store on the vertical axis"
        style={{ width: "100%", display: "block", overflow: "visible" }}
      >
        <rect
          x={plot.left}
          y={plot.top}
          width={plot.width}
          height={plot.height}
          rx="4"
          fill="#fafbf8"
        />
        <rect
          x={plot.left}
          y={sy(threshold)}
          width={sx(threshold) - plot.left}
          height={plot.top + plot.height - sy(threshold)}
          fill="#e7f1eb"
        />
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={sx(tick)}
              x2={sx(tick)}
              y1={plot.top}
              y2={plot.top + plot.height}
              stroke="#dfe5de"
              strokeWidth="0.7"
            />
            <line
              x1={plot.left}
              x2={plot.left + plot.width}
              y1={sy(tick)}
              y2={sy(tick)}
              stroke="#dfe5de"
              strokeWidth="0.7"
            />
            <text
              x={sx(tick)}
              y={plot.top + plot.height + 15}
              textAnchor="middle"
              fill="#819087"
              fontSize="9"
            >
              {tick}
            </text>
            <text
              x={plot.left - 9}
              y={sy(tick) + 3}
              textAnchor="end"
              fill="#819087"
              fontSize="9"
            >
              {tick}
            </text>
          </g>
        ))}
        <line
          x1={sx(0)}
          y1={sy(0)}
          x2={sx(maxTime)}
          y2={sy(maxTime)}
          stroke="#a6b2a6"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <line
          x1={sx(threshold)}
          x2={sx(threshold)}
          y1={plot.top}
          y2={plot.top + plot.height}
          stroke={TEAL}
          strokeOpacity="0.5"
          strokeDasharray="2 4"
        />
        <line
          x1={plot.left}
          x2={plot.left + plot.width}
          y1={sy(threshold)}
          y2={sy(threshold)}
          stroke={TEAL}
          strokeOpacity="0.5"
          strokeDasharray="2 4"
        />
        <text x={sx(threshold) + 4} y={plot.top + 10} fontSize="8" fill={TEAL}>
          {threshold} min
        </text>
        {points.map((point) => (
          <circle
            key={point.id}
            cx={sx(point.supermarketTime)}
            cy={sy(point.convenienceTime)}
            r={point.id === selectedCellId || point.id === hovered ? 5 : 2.6}
            fill={color(point)}
            fillOpacity={
              point.id === selectedCellId || point.id === hovered ? 1 : 0.42
            }
            stroke={point.id === selectedCellId ? "#fff" : "none"}
            strokeWidth="1.5"
            role="button"
            tabIndex={0}
            aria-label={`${point.id}: supermarket ${point.supermarketTime.toFixed(1)} minutes; convenience ${point.convenienceTime.toFixed(1)} minutes`}
            aria-pressed={point.id === selectedCellId}
            onMouseEnter={() => setHovered(point.id)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(point.id)}
            onBlur={() => setHovered(null)}
            onClick={() => onSelectCell?.(point.id)}
            onKeyDown={(event) => activate(event, point.id)}
            style={{ cursor: "pointer", outlineOffset: 2 }}
          >
            <title>{`${point.id} · Supermarket ${point.supermarketTime.toFixed(1)} min · Convenience ${point.convenienceTime.toFixed(1)} min`}</title>
          </circle>
        ))}
        {selected &&
          selected.supermarketTime !== null &&
          selected.convenienceTime !== null && (
            <circle
              cx={sx(selected.supermarketTime)}
              cy={sy(selected.convenienceTime)}
              r="7"
              fill="none"
              stroke="#294c3b"
              strokeWidth="1.4"
              pointerEvents="none"
            />
          )}
        <text
          x={plot.left + plot.width / 2}
          y="250"
          textAnchor="middle"
          fontSize="10"
          fill="#61776a"
        >
          To nearest supermarket · minutes
        </text>
        <text
          transform={`translate(12 ${plot.top + plot.height / 2}) rotate(-90)`}
          textAnchor="middle"
          fontSize="10"
          fill="#61776a"
        >
          To nearest convenience store · minutes
        </text>
      </svg>
      <div
        className="d-flex flex-wrap gap-3"
        style={{ fontSize: 10, color: "#6b7b71" }}
      >
        <span>
          <i
            style={{
              display: "inline-block",
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: TEAL,
              marginRight: 5,
            }}
          />
          Supermarket closer
        </span>
        <span>
          <i
            style={{
              display: "inline-block",
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: CORAL,
              marginRight: 5,
            }}
          />
          Convenience closer
        </span>
      </div>
      <div
        aria-live="polite"
        style={{
          minHeight: 32,
          paddingTop: 8,
          fontSize: 11,
          lineHeight: 1.5,
          color: "#54695b",
        }}
      >
        {focused ? (
          <>
            <strong>{focused.id}</strong> · Supermarket{" "}
            {focused.supermarketTime === null
              ? "no route"
              : `${focused.supermarketTime.toFixed(1)} min`}{" "}
            / Convenience{" "}
            {focused.convenienceTime === null
              ? "no route"
              : `${focused.convenienceTime.toFixed(1)} min`}
          </>
        ) : (
          <span style={{ color: "#829087" }}>
            The diagonal marks equal walking time.
          </span>
        )}
      </div>
      {omitted > 0 && (
        <p
          style={{
            margin: "3px 0 0",
            fontSize: 10,
            lineHeight: 1.5,
            color: "#986d4b",
          }}
        >
          {omitted} of {metrics.length} grids have no computed route to at least
          one type and are not plotted. Coverage statistics still include them.
        </p>
      )}
    </div>
  );
}
