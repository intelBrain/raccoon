import { XAnalytics } from "@/components/x-analytics";
import { metricFromSeries, type TrendPoint } from "@/lib/x-analytics";

type TrendRow = {
  date: string;
  label: string;
  signups: number;
  jobs: number;
  applications: number;
  activity: number;
};

type Breakdown = { stage: string; count: number };
type ConnectionBreakdown = { status: string; count: number };
type EventBreakdown = { name: string; count: number };
type RevenueBreakdown = { currency: string; amountMinor: number; transactions: number };

type ChartData = {
  trend: TrendRow[];
  applications: Breakdown[];
  connections: ConnectionBreakdown[];
  events: EventBreakdown[];
  allEvents: EventBreakdown[];
  revenue: RevenueBreakdown[];
  paymentCount: number;
  successfulPayments: number;
};

export function AdminAnalytics() {
  return (
    <>
      <a className="admin-action-button" href="/api/reports/operations?format=pdf" download>
        <DownloadIcon /> Export PDF
      </a>
      <a className="admin-action-button" href="/api/reports/operations?format=xlsx" download>
        <SheetIcon /> Export Excel
      </a>
    </>
  );
}

export function AdminAnalyticsCharts({
  trend,
  applications,
  connections,
  events,
  allEvents,
  revenue,
  paymentCount,
  successfulPayments,
}: ChartData) {
  const signups = toPoints(trend, "signups");
  const jobs = toPoints(trend, "jobs");
  const applicationSeries = toPoints(trend, "applications");
  const activity = toPoints(trend, "activity");
  const successRate = paymentCount === 0 ? 0 : Math.round((successfulPayments / paymentCount) * 100);
  const eventTotal = events.reduce((total, event) => total + event.count, 0);
  const allEventTotal = allEvents.reduce((total, event) => total + event.count, 0);

  return (
    <XAnalytics
      points={trend.map((point) => point.label)}
      metrics={[
        metricFromSeries("signups", "Signups", signups),
        metricFromSeries("jobs", "Jobs", jobs),
        metricFromSeries("applications", "Applications", applicationSeries),
        metricFromSeries("activity", "Activity", activity),
        {
          id: "payment-success",
          label: "Payment success",
          value: successRate,
          display: `${successRate}%`,
          detail: `${successfulPayments.toLocaleString()} successful of ${paymentCount.toLocaleString()}`,
        },
        {
          id: "events-all",
          label: "Tracked events",
          value: allEventTotal,
          detail: `${allEvents.length.toLocaleString()} event types, all time`,
        },
      ]}
      panels={[
        {
          title: `Activity · ${eventTotal.toLocaleString()} in 14 days`,
          rows: events.slice(0, 7).map((event) => ({ label: event.name, count: event.count })),
        },
        {
          title: "Applications",
          rows: applications.map((stage) => ({ label: stage.stage, count: stage.count })),
        },
        {
          title: "Connections",
          rows: connections.map((item) => ({ label: item.status, count: item.count })),
        },
        {
          title: "Succeeded payments",
          rows: revenue.map((item) => ({
            label: `${item.currency} ${(item.amountMinor / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            count: item.transactions,
          })),
        },
      ]}
    />
  );
}

function toPoints(trend: TrendRow[], key: "signups" | "jobs" | "applications" | "activity"): TrendPoint[] {
  return trend.map((point) => ({ label: point.label, count: point[key] }));
}

function DownloadIcon() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M10 2v10m0 0 4-4m-4 4L6 8M3 13v4h14v-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function SheetIcon() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M4 2.75h8l4 4v10.5H4V2.75Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="M12 2.75v4h4M7 10h6M7 13h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}
