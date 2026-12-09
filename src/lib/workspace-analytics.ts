import { TREND_YEAR_DAYS, dailyTrend, metricFromSeries, type XBreakdownRow, type XMetric } from "./x-analytics.ts";

export function recordLabel(value: string) {
  const cleaned = value.trim().replaceAll("_", " ").replace(/\s+/g, " ");
  if (!cleaned) return "Unspecified";
  return cleaned.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

export function breakdownRows(labels: string[], order: string[] = []): XBreakdownRow[] {
  const counts = new Map<string, number>();
  for (const label of labels) {
    const name = label.trim() || "Unspecified";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const rank = (label: string) => {
    const index = order.indexOf(label);
    return index === -1 ? order.length : index;
  };
  return [...counts].map(([label, count]) => ({ label, count })).sort((left, right) => {
    const placed = rank(left.label) - rank(right.label);
    if (placed !== 0) return placed;
    return right.count - left.count || left.label.localeCompare(right.label);
  });
}

export function activityChart(
  series: { id: string; label: string; dates: Array<Date | null | undefined> }[],
  days = TREND_YEAR_DAYS,
  now = new Date(),
) {
  const trends = series.map((item) => ({
    ...item,
    points: dailyTrend(item.dates.filter((date): date is Date => date instanceof Date), days, now),
  }));
  const points = trends[0]?.points ?? dailyTrend([], days, now);
  const metrics: XMetric[] = trends.map((item) => metricFromSeries(item.id, item.label, item.points));
  return { points: points.map((point) => point.label), metrics };
}
