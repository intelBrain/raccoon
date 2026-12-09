"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { chartIndex, dayDelta, periodDelta, type XBreakdownRow, type XMetric } from "@/lib/x-analytics";

type Panel = { title: string; rows: XBreakdownRow[] };

const CHART = { width: 640, height: 220, padL: 52, padR: 18, padT: 18, padB: 36 };

export function XAnalytics({
  title = "Analytics",
  rangeLabel = "Last 14 days",
  points,
  metrics,
  panels = [],
  chartId,
}: {
  title?: string;
  rangeLabel?: string;
  points: string[];
  metrics: XMetric[];
  panels?: Panel[];
  chartId?: string;
}) {
  const seriesMetrics = metrics.filter((metric) => metric.series && metric.series.length === points.length);
  const [selectedId, setSelectedId] = useState(seriesMetrics[0]?.id ?? "");
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [shape, setShape] = useState<"bar" | "line">("line");
  const selected = seriesMetrics.find((metric) => metric.id === selectedId) ?? seriesMetrics[0];
  const series = selected?.series ?? [];
  const total = series.reduce((sum, count) => sum + count, 0);
  const peakIndex = series.reduce((best, count, index) => (count > series[best] ? index : best), 0);
  const scrubbing = activeIndex != null && activeIndex >= 0 && activeIndex < points.length;

  return (
    <section className="x-surface x-analytics" aria-label={title}>
      <header className="x-analytics-head">
        <h2>{title}</h2>
        <div className="x-analytics-tools">
          <p>{scrubbing ? points[activeIndex] : rangeLabel}</p>
          <div className="x-chart-switch" role="group" aria-label="Chart type">
            <button type="button" aria-pressed={shape === "line"} aria-label="Line chart" onClick={() => setShape("line")}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 11.5 6 7l3 2.5L14 4" /></svg>
            </button>
            <button type="button" aria-pressed={shape === "bar"} aria-label="Bar chart" onClick={() => setShape("bar")}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 13V8h3v5H2Zm4.5 0V3h3v10h-3ZM11 13V6h3v7h-3Z" /></svg>
            </button>
          </div>
        </div>
      </header>
      <div className="x-metrics">
        {metrics.map((metric) => {
          const selectable = Boolean(metric.series && metric.series.length === points.length);
          const on = selectable && metric.id === selected?.id;
          const dayValue = selectable && scrubbing ? metric.series?.[activeIndex] : undefined;
          const shown = dayValue != null ? dayValue.toLocaleString() : (metric.display ?? metric.value.toLocaleString());
          const body = (
            <>
              <span className="x-metric-label">{metric.label}</span>
              <strong>{shown}</strong>
              {selectable && scrubbing ? <Delta value={dayDelta(metric.series ?? [], activeIndex)} /> : selectable ? <Delta value={periodDelta(metric.series ?? [])} /> : metric.detail ? <p className="x-metric-detail" title={metric.detail}>{metric.detail}</p> : null}
            </>
          );
          if (!selectable) {
            return <div key={metric.id} className="x-metric is-static">{body}</div>;
          }
          return (
            <button key={metric.id} type="button" className={`x-metric${on ? " is-selected" : ""}`} aria-pressed={on} onClick={() => setSelectedId(metric.id)}>
              {body}
            </button>
          );
        })}
      </div>
      {selected && points.length > 0 ? (
        <InteractiveChart
          chartId={chartId}
          label={selected.label}
          points={points}
          series={series}
          total={total}
          peakIndex={peakIndex}
          shape={shape}
          activeIndex={activeIndex}
          onActive={setActiveIndex}
          rows={seriesMetrics.map((metric) => ({
            label: metric.label,
            value: scrubbing ? metric.series?.[activeIndex] ?? 0 : metric.value,
          }))}
        />
      ) : null}
      {panels.map((panel) => <Breakdown key={panel.title} title={panel.title} rows={panel.rows} />)}
    </section>
  );
}

function chartSummary(label: string, points: string[], series: number[], total: number, peakIndex: number) {
  if (!series.length || total === 0) return `${label}. No daily totals in this range.`;
  return `${label} for the last ${series.length} days. Total ${total.toLocaleString()}. Highest ${points[peakIndex] ?? "day"} with ${series[peakIndex].toLocaleString()}.`;
}

function InteractiveChart({
  chartId,
  label,
  points,
  series,
  total,
  peakIndex,
  shape,
  activeIndex,
  onActive,
  rows,
}: {
  chartId?: string;
  label: string;
  points: string[];
  series: number[];
  total: number;
  peakIndex: number;
  shape: "bar" | "line";
  activeIndex: number | null;
  onActive: (index: number | null) => void;
  rows: Array<{ label: string; value: number }>;
}) {
  const [pinned, setPinned] = useState<number | null>(null);
  const hoverFrame = useRef(0);
  const max = Math.max(1, ...series);
  const innerW = CHART.width - CHART.padL - CHART.padR;
  const innerH = CHART.height - CHART.padT - CHART.padB;
  const slot = series.length ? innerW / series.length : 0;
  const gap = series.length > 1 ? Math.min(5, slot * 0.28) : 0;
  const barW = Math.max(1, slot - gap);
  const active = activeIndex != null && activeIndex < series.length ? activeIndex : null;

  function indexFrom(event: PointerEvent<SVGSVGElement> | MouseEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const x = ((event.clientX - rect.left) / rect.width) * CHART.width;
    return chartIndex(x, series.length, CHART.padL, innerW, CHART.width);
  }

  useEffect(() => () => {
    if (hoverFrame.current) cancelAnimationFrame(hoverFrame.current);
  }, []);

  function move(index: number | null) {
    const next = index ?? pinned;
    if (hoverFrame.current) cancelAnimationFrame(hoverFrame.current);
    hoverFrame.current = requestAnimationFrame(() => {
      hoverFrame.current = 0;
      onActive(next);
    });
  }

  const coords = series.map((count, index) => ({
    x: CHART.padL + index * slot + slot / 2,
    y: CHART.padT + innerH - (count / max) * innerH,
  }));
  const linePath = coords.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  const areaPath = coords.length > 1
    ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)} ${CHART.padT + innerH} L${coords[0].x.toFixed(1)} ${CHART.padT + innerH} Z`
    : "";

  const tipLeft = active == null ? 0 : ((CHART.padL + active * slot + slot / 2) / CHART.width) * 100;

  return (
    <div id={chartId} className="x-chart">
      <div className="x-plot">
        <svg
          viewBox={`0 0 ${CHART.width} ${CHART.height}`}
          className="x-chart-svg"
          role="group"
          tabIndex={0}
          aria-label={chartSummary(label, points, series, total, peakIndex)}
          onPointerMove={(event) => move(indexFrom(event))}
          onPointerLeave={() => {
            if (hoverFrame.current) cancelAnimationFrame(hoverFrame.current);
            hoverFrame.current = 0;
            onActive(pinned);
          }}
          onClick={(event) => {
            const index = indexFrom(event);
            if (index == null) return;
            const next = pinned === index ? null : index;
            setPinned(next);
            onActive(next);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setPinned(null);
              onActive(null);
              return;
            }
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const start = pinned ?? active ?? 0;
            const next = event.key === "ArrowRight" ? Math.min(series.length - 1, start + 1) : Math.max(0, start - 1);
            setPinned(next);
            onActive(next);
          }}
        >
          <line className="x-axis-line" x1={CHART.padL} y1={CHART.padT} x2={CHART.padL} y2={CHART.padT + innerH} />
          <line className="x-axis-line" x1={CHART.padL} y1={CHART.padT + innerH} x2={CHART.width - CHART.padR} y2={CHART.padT + innerH} />
          <circle className="x-origin" cx={CHART.padL} cy={CHART.padT + innerH} r={2.6} />
          <polygon className="x-axis-arrow" points={`${CHART.padL - 4},${CHART.padT + 7} ${CHART.padL},${CHART.padT - 1} ${CHART.padL + 4},${CHART.padT + 7}`} />
          <polygon className="x-axis-arrow" points={`${CHART.width - CHART.padR - 7},${CHART.padT + innerH - 4} ${CHART.width - CHART.padR + 1},${CHART.padT + innerH} ${CHART.width - CHART.padR - 7},${CHART.padT + innerH + 4}`} />
          <text className="x-axis" transform={`rotate(-90 14 ${CHART.padT + innerH / 2})`} x={14} y={CHART.padT + innerH / 2} textAnchor="middle">Value</text>
          <text className="x-axis" x={CHART.width - 4} y={CHART.height - 8} textAnchor="end">Day</text>
          {[...new Set(max <= 2 ? [max, 0] : [max, Math.round(max / 2), 0])].map((tick) => {
            const y = CHART.padT + innerH - (tick / max) * innerH;
            return (
              <g key={tick}>
                <line x1={CHART.padL} y1={y} x2={CHART.width - CHART.padR} y2={y} className="x-grid" />
                <text x={CHART.padL - 6} y={y + 3} textAnchor="end" className="x-axis">{compact(tick)}</text>
              </g>
            );
          })}
          {shape === "line" && areaPath ? <path className="x-area" d={areaPath} /> : null}
          {shape === "line" && linePath ? <path className="x-line" d={linePath} /> : null}
          {series.map((count, index) => {
            const barH = (count / max) * innerH;
            const x = CHART.padL + index * slot + (slot - barW) / 2;
            const showLabel = index === 0 || index === series.length - 1 || index === Math.round((series.length - 1) / 2) || index === active;
            const dim = active != null && index !== active;
            const pointX = CHART.padL + index * slot + slot / 2;
            return (
              <g key={`${points[index]}-${index}`}>
                <line className="x-grid" x1={pointX} y1={CHART.padT} x2={pointX} y2={CHART.padT + innerH} />
                {shape === "bar" && count > 0 ? (
                  <rect className={`x-bar${dim ? " is-dim" : ""}${index === active ? " is-on" : ""}`} x={x} y={CHART.padT + innerH - Math.max(barH, 2)} width={barW} height={Math.max(barH, 2)} rx={Math.min(3, barW / 2)} />
                ) : null}
                {showLabel ? <text x={pointX} y={CHART.padT + innerH + 16} textAnchor="middle" className="x-axis">{points[index]}</text> : null}
              </g>
            );
          })}
          {shape === "line" ? coords.map((point, index) => (
            <circle key={`point-${points[index]}`} className={`x-point${index === active ? " is-on" : ""}`} cx={point.x} cy={point.y} r={index === active ? 4.5 : 2.5} />
          )) : null}
          {active != null ? (
            <>
              <line className="x-cursor" x1={CHART.padL + active * slot + slot / 2} y1={CHART.padT} x2={CHART.padL + active * slot + slot / 2} y2={CHART.padT + innerH} />
              <line className="x-cursor" x1={CHART.padL} y1={coords[active]?.y ?? CHART.padT} x2={CHART.width - CHART.padR} y2={coords[active]?.y ?? CHART.padT} />
            </>
          ) : null}
          <rect className="x-hit" x={0} y={0} width={CHART.width} height={CHART.height} />
        </svg>
        {active != null ? (
          <div className="x-tip" style={{ left: `${Math.min(86, Math.max(14, tipLeft))}%` }} role="status">
            <p>({points[active]}, {series[active].toLocaleString()})</p>
            <strong>{label}</strong>
            <span>{pinned === active ? "Kept on the plane" : "Move to another point"}</span>
          </div>
        ) : null}
      </div>
      <p className="x-caption">
        {active != null
          ? `${points[active]} · ${series[active].toLocaleString()} ${label.toLowerCase()}. Click the same day again, or press Escape, to return to the full range.`
          : total === 0
            ? `No ${label.toLowerCase()} in the last ${points.length} days. Move across the chart to inspect a day.`
            : `Move or click anywhere on the chart. The numbers above follow that day. The change compares the latest ${series.length - Math.floor(series.length / 2)} days with the previous ${Math.floor(series.length / 2)} days.`}
      </p>
      {active != null ? (
        <div className="x-day">
          <h3>{points[active]}</h3>
          <ul>
            {rows.map((row) => (
              <li key={row.label}><span>{row.label}</span><strong>{row.value.toLocaleString()}</strong></li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function compact(value: number) {
  if (value >= 1_000_000) return `${Math.round(value / 100_000) / 10}M`;
  if (value >= 1_000) return `${Math.round(value / 100) / 10}K`;
  return String(Math.round(value));
}

function Delta({ value }: { value: number | null }) {
  if (value == null) return <p className="x-delta is-flat">—</p>;
  if (value === 0) return <p className="x-delta is-flat">0%</p>;
  const up = value > 0;
  return (
    <p className={`x-delta ${up ? "is-up" : "is-down"}`}>
      <span className="x-sr">{up ? "Up" : "Down"} </span>
      {up ? "↑" : "↓"} {Math.abs(value)}%
    </p>
  );
}

function prettyLabel(value: string) {
  const text = value.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Breakdown({ title, rows }: { title: string; rows: XBreakdownRow[] }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  const max = Math.max(1, ...rows.map((row) => row.count));
  return (
    <div className="x-panel">
      <div className="x-panel-head">
        <h3>{title}</h3>
        <p>{total.toLocaleString()}</p>
      </div>
      {rows.length === 0 ? <p className="x-caption">No records yet.</p> : (
        <div className="x-rows">
          {rows.map((row) => {
            const share = total ? Math.round((row.count / total) * 100) : 0;
            const label = prettyLabel(row.label);
            return (
              <div key={row.label}>
                <div className="x-row">
                  <span>{label}</span>
                  <span className="x-row-value">{row.count.toLocaleString()}</span>
                  <span className="x-row-share">{share}%</span>
                </div>
                <div className="x-track" role="presentation">
                  <div className="x-fill" style={{ width: `${Math.max(row.count ? 2 : 0, (row.count / max) * 100)}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
