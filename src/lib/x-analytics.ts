export type TrendPoint = { label: string; count: number };

export type XMetric = {
  id: string;
  label: string;
  value: number;
  detail?: string;
  display?: string;
  series?: number[];
};

export type XBreakdownRow = { label: string; count: number };

export const TREND_YEAR_DAYS = 365;
export const TREND_WINDOW_DAYS = 30;

export function windowStart(length: number, offset: number, size = TREND_WINDOW_DAYS) {
  const span = Math.min(size, Math.max(0, length));
  const max = Math.max(0, length - span);
  const start = Math.min(max, Math.max(0, Math.trunc(offset)));
  return { start, end: start + span, max, span };
}

export function trendWindowStart(days = TREND_WINDOW_DAYS, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - (days - 1));
  return start;
}

export function dailyTrend(dates: Date[], days = TREND_WINDOW_DAYS, now = new Date()): TrendPoint[] {
  const start = trendWindowStart(days, now);
  const counts = new Map<string, number>();
  const points = Array.from({ length: days }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    counts.set(key, 0);
    return {
      key,
      label: date.toLocaleDateString("en", { month: "short", day: "numeric" }),
      count: 0,
    };
  });
  for (const date of dates) {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return points.map((point) => ({ label: point.label, count: counts.get(point.key) ?? 0 }));
}

/** Percent change of the latest half of a series against the half before it. */
export function periodDelta(values: number[]): number | null {
  if (values.length < 2) return null;
  const mid = Math.floor(values.length / 2);
  const previous = values.slice(0, mid).reduce((sum, value) => sum + value, 0);
  const current = values.slice(mid).reduce((sum, value) => sum + value, 0);
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

/** Map a pointer x, in the chart's viewBox, to a day column. Anywhere on the chart selects a day. */
export function chartIndex(x: number, count: number, padL: number, innerW: number, width: number): number | null {
  if (count <= 0 || !Number.isFinite(x) || x < 0 || x > width) return null;
  const slot = innerW / count;
  const clamped = Math.min(padL + innerW - 0.001, Math.max(padL, x));
  return Math.min(count - 1, Math.max(0, Math.floor((clamped - padL) / slot)));
}

/** Percent change of one day against the day before it. */
export function dayDelta(values: number[], index: number): number | null {
  if (index <= 0 || index >= values.length) return null;
  const previous = values[index - 1];
  const current = values[index];
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

export function metricFromSeries(id: string, label: string, points: TrendPoint[]): XMetric {
  return {
    id,
    label,
    value: points.reduce((sum, point) => sum + point.count, 0),
    series: points.map((point) => point.count),
  };
}
