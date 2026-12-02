"use client";

type TrendPoint = {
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

type Metrics = {
  users: number;
  activeToday: number;
  activeMonth: number;
  jobs: number;
  openJobs: number;
  jobViews: number;
  applicationTotal: number;
  payments: number;
  successfulPayments: number;
  eventTypes: number;
  trackedEvents: number;
};

type ChartData = {
  trend: TrendPoint[];
  applications: Breakdown[];
  connections: ConnectionBreakdown[];
  events: EventBreakdown[];
  allEvents: EventBreakdown[];
  revenue: RevenueBreakdown[];
  paymentCount: number;
  successfulPayments: number;
};

type AccountExportRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  status: string;
  kycStatus: string;
  walletBalance: number;
  walletCurrency: string;
  createdAt: string;
  lastLoginAt: string;
};
type FlagExportRow = { id: string; key: string; enabled: boolean; payload: string };
type AuditExportRow = {
  id: string;
  action: string;
  entity: string;
  entityId: string;
  userId: string;
  ip: string;
  metadata: string;
  createdAt: string;
};
type PaymentExportRow = {
  id: string;
  provider: string;
  providerRef: string;
  method: string;
  status: string;
  reviewStatus: string;
  amountMinor: number;
  currency: string;
  userId: string;
  createdAt: string;
};

export function AdminAnalytics(props: {
  metrics: Metrics;
  generatedAt: string;
  accounts: AccountExportRow[];
  flags: FlagExportRow[];
  audits: AuditExportRow[];
  payments: PaymentExportRow[];
} & ChartData) {
  function downloadWorkbook() {
    const sheets: { name: string; rows: (string | number | boolean)[][] }[] = [
      {
        name: "Operations overview",
        rows: [
          ["Raccoon platform operations", "Value"],
          ["Report generated", new Intl.DateTimeFormat("en", {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
            timeZoneName: "short",
          }).format(new Date(props.generatedAt))],
          ["Total users", props.metrics.users],
          ["Active users today", props.metrics.activeToday],
          ["Active users in last 30 days", props.metrics.activeMonth],
          ["Total jobs", props.metrics.jobs],
          ["Open jobs", props.metrics.openJobs],
          ["Total job views", props.metrics.jobViews],
          ["Applications", props.metrics.applicationTotal],
          ["Payment transactions", props.metrics.payments],
          ["Successful payments", props.metrics.successfulPayments],
          ["Tracked event types", props.metrics.eventTypes],
          ["Tracked events, all time", props.metrics.trackedEvents],
        ],
      },
      {
        name: "Marketplace growth",
        rows: [["Date", "Signups", "Jobs posted", "Applications", "Activity events"], ...props.trend.map((row) => [row.date, row.signups, row.jobs, row.applications, row.activity])],
      },
      { name: "Application pipeline", rows: [["Pipeline stage", "Applications"], ...props.applications.map((row) => [row.stage, row.count])] },
      { name: "Connections", rows: [["Connection status", "Connections"], ...props.connections.map((row) => [row.status, row.count])] },
      { name: "Activity, 14 days", rows: [["Event", "Count"], ...props.events.map((row) => [row.name, row.count])] },
      { name: "All tracked events", rows: [["Event", "Count"], ...props.allEvents.map((row) => [row.name, row.count])] },
      {
        name: "Revenue by currency",
        rows: [["Currency", "Net amount (minor units; excludes refunded payments)", "Successful transactions"], ...props.revenue.map((row) => [row.currency, row.amountMinor, row.transactions])],
      },
      {
        name: "User accounts",
        rows: [
          ["User ID", "Name", "Email", "Role", "Department", "Status", "KYC status", "Wallet balance", "Wallet currency", "Created at", "Last login"],
          ...props.accounts.map((row) => [row.id, row.name, row.email, row.role, row.department, row.status, row.kycStatus, row.walletBalance, row.walletCurrency, row.createdAt, row.lastLoginAt]),
        ],
      },
      {
        name: "Feature flags",
        rows: [["Flag ID", "Key", "Enabled", "Payload"], ...props.flags.map((row) => [row.id, row.key, row.enabled, row.payload])],
      },
      {
        name: "Recent payment snapshot",
        rows: [
          ["Transaction ID", "Provider reference", "Provider", "Method", "Payment status", "Review status", "Amount (minor units)", "Currency", "User ID", "Created at"],
          ...props.payments.map((row) => [row.id, row.providerRef, row.provider, row.method, row.status, row.reviewStatus, row.amountMinor, row.currency, row.userId, row.createdAt]),
        ],
      },
      {
        name: "Recent audit activity",
        rows: [
          ["Audit ID", "Action", "Entity", "Entity ID", "Actor user ID", "IP address", "Metadata", "Created at"],
          ...props.audits.map((row) => [row.id, row.action, row.entity, row.entityId, row.userId, row.ip, row.metadata, row.createdAt]),
        ],
      },
    ];

    const escapeXml = (value: string) =>
      value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
    const worksheets = sheets.map(({ name, rows }) => {
      const body = rows.map((row, rowIndex) => {
        const cells = row.map((value, cellIndex) => {
          const numeric = typeof value === "number";
          const boolean = typeof value === "boolean";
          const style = rowIndex === 0
            ? ' ss:StyleID="Header"'
            : row[0] === "Report generated" && cellIndex === 1
              ? ' ss:StyleID="Timestamp"'
              : "";
          const type = numeric ? "Number" : boolean ? "Boolean" : "String";
          const serialized = numeric
            ? value
            : boolean
              ? value ? "1" : "0"
              : escapeXml(String(value));
          return `<Cell${style}><Data ss:Type="${type}">${serialized}</Data></Cell>`;
        }).join("");
        return `<Row>${cells}</Row>`;
      }).join("");
      return `<Worksheet ss:Name="${escapeXml(name)}"><Table>${body}</Table></Worksheet>`;
    }).join("");
    const workbook = `<?xml version="1.0" encoding="UTF-8"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0F766E" ss:Pattern="Solid"/></Style><Style ss:ID="Timestamp"><Font ss:FontName="Consolas"/></Style></Styles>${worksheets}</Workbook>`;
    const url = URL.createObjectURL(new Blob([workbook], { type: "application/vnd.ms-excel;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `raccoon-operations-${new Date().toISOString().slice(0, 10)}.xls`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <button type="button" className="admin-action-button" onClick={() => window.print()}>
        <DownloadIcon /> Export PDF
      </button>
      <button type="button" className="admin-action-button" onClick={downloadWorkbook}>
        <SheetIcon /> Export Excel
      </button>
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
  const maxTrend = Math.max(1, ...trend.flatMap((point) => [point.signups, point.jobs, point.applications]));
  const maxEvent = Math.max(1, ...events.map((event) => event.count));
  const totalEvents = events.reduce((total, event) => total + event.count, 0);
  const totalEventsAllTime = allEvents.reduce((total, event) => total + event.count, 0);
  const totalApplications = applications.reduce((total, stage) => total + stage.count, 0);
  const successRate = paymentCount === 0 ? 0 : Math.round((successfulPayments / paymentCount) * 100);
  const series = [
    { key: "signups" as const, color: "#0f766e", label: "Signups" },
    { key: "jobs" as const, color: "#6366f1", label: "Jobs" },
    { key: "applications" as const, color: "#f59e0b", label: "Applications" },
  ];

  return (
    <section aria-label="Platform analytics charts" className="grid gap-5 xl:grid-cols-2">
      <div className="surface-card analytics-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <ChartHeading title="Marketplace growth" subtitle="Daily activity · trailing 14 days" />
          <span className="chart-period-badge">14-day view</span>
        </div>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-500">
          {series.map((item) => <Legend key={item.key} color={item.color} label={item.label} />)}
        </div>
        <div className="chart-summary-row mt-4">
          {series.map((item) => (
            <div key={item.key} className="chart-summary-item">
              <span>{item.label}</span>
              <strong>{trend.reduce((total, point) => total + point[item.key], 0).toLocaleString()}</strong>
            </div>
          ))}
        </div>
        <svg viewBox="0 0 700 270" role="img" aria-label="Daily signups, jobs, and applications for the last 14 days" className="mt-3 w-full overflow-visible">
          {[0, 1, 2, 3].map((line) => {
            const y = 24 + line * 60;
            return <g key={line}><line x1="48" y1={y} x2="690" y2={y} className="chart-grid-line" /><text x="4" y={y + 4} className="chart-axis-label">{Math.round((3 - line) * maxTrend / 3)}</text></g>;
          })}
          {series.map(({ key, color, label }) => {
            const points = trend.map((item, index) => {
              const x = 48 + (index * 636) / Math.max(1, trend.length - 1);
              const y = 204 - (item[key] / maxTrend) * 180;
              return `${x},${y}`;
            }).join(" ");
            return (
              <g key={key}>
                <polyline points={points} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                {trend.map((item, index) => {
                  const x = 48 + (index * 636) / Math.max(1, trend.length - 1);
                  const y = 204 - (item[key] / maxTrend) * 180;
                  return (
                    <circle key={`${key}-${item.date}`} cx={x} cy={y} r="4" fill="var(--surface)" stroke={color} strokeWidth="2">
                      <title>{`${label} · ${item.label}: ${item[key]}`}</title>
                    </circle>
                  );
                })}
              </g>
            );
          })}
          {trend.map((point, index) => {
            const x = 48 + (index * 636) / Math.max(1, trend.length - 1);
            return <text key={point.date} x={x} y="244" textAnchor="middle" className="chart-axis-label">{index % 2 === 0 || index === trend.length - 1 ? point.label : ""}</text>;
          })}
        </svg>
      </div>

      <div className="surface-card analytics-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <ChartHeading title="Platform activity" subtitle="Most-used tracked events · last 14 days" />
          <span className="chart-period-badge">{totalEvents.toLocaleString()} events</span>
        </div>
        <p className="mt-2 text-xs text-slate-500">{totalEventsAllTime.toLocaleString()} tracked events all time across {allEvents.length} event types.</p>
        <div className="mt-5 space-y-4">
          {events.slice(0, 7).map((event, index) => (
            <div key={event.name} className="activity-bar-row">
              <div className="flex justify-between gap-4 text-sm">
                <span className="truncate font-medium">{event.name.replaceAll("_", " ")}</span>
                <span className="shrink-0 tabular-nums text-slate-500">{event.count.toLocaleString()} <span className="text-xs">· {totalEvents ? Math.round((event.count / totalEvents) * 100) : 0}%</span></span>
              </div>
              <div className="activity-track" role="progressbar" aria-label={`${event.name.replaceAll("_", " ")} share of events`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={totalEvents ? Math.round((event.count / totalEvents) * 100) : 0}>
                <div className="activity-fill" style={{ width: `${Math.max(2, (event.count / maxEvent) * 100)}%`, background: ["#0f766e", "#6366f1", "#f59e0b", "#0ea5e9", "#8b5cf6", "#ec4899", "#84cc16"][index] }} />
              </div>
            </div>
          ))}
          {events.length === 0 ? <p className="py-12 text-center text-sm text-slate-500">Activity will appear here as users use the platform.</p> : null}
        </div>
      </div>

      <div className="surface-card analytics-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <ChartHeading title="Application pipeline" subtitle="Current hiring stage · non-deleted jobs and seekers" />
          <span className="chart-period-badge">{totalApplications.toLocaleString()} applications</span>
        </div>
        <div className="mt-5 space-y-4">
          {applications.map((stage, index) => {
            const share = totalApplications ? Math.round((stage.count / totalApplications) * 100) : 0;
            return (
              <div key={stage.stage} className="activity-bar-row">
                <div className="flex justify-between gap-4 text-sm">
                  <span className="font-medium capitalize">{stage.stage.replaceAll("_", " ")}</span>
                  <span className="tabular-nums text-slate-500">{stage.count.toLocaleString()} <span className="text-xs">· {share}%</span></span>
                </div>
                <div className="activity-track" role="progressbar" aria-label={`${stage.stage.replaceAll("_", " ")} share of applications`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={share}>
                  <div className="activity-fill" style={{ width: `${share}%`, background: ["#0f766e", "#6366f1", "#f59e0b", "#0ea5e9", "#8b5cf6", "#ec4899"][index % 6] }} />
                </div>
              </div>
            );
          })}
          {totalApplications === 0 ? <p className="py-8 text-center text-sm text-slate-500">Applications from active jobs and seekers will appear here.</p> : null}
        </div>
      </div>

      <div className="surface-card analytics-card">
        <ChartHeading title="Connections & payments" subtitle="Current introduction status and successful payment rate" />
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Connections</p>
            <div className="mt-3 space-y-3">
              {connections.map((item) => (
                <div key={item.status} className="flex items-center justify-between gap-3 text-sm">
                  <span className="capitalize">{item.status.replaceAll("_", " ")}</span>
                  <span className="font-semibold tabular-nums">{item.count.toLocaleString()}</span>
                </div>
              ))}
              {connections.length === 0 ? <p className="text-sm text-slate-500">No connections yet.</p> : null}
            </div>
          </div>
          <div className="payment-success">
            <div className="payment-ring" style={{ background: `conic-gradient(#0f766e ${successRate * 3.6}deg, var(--border) 0deg)` }}>
              <div className="payment-ring-center"><span className="text-2xl font-semibold">{successRate}%</span><span className="text-[10px] text-slate-500">success</span></div>
            </div>
            <p className="mt-3 text-center text-xs text-slate-500">{successfulPayments.toLocaleString()} successful of {paymentCount.toLocaleString()} payments</p>
          </div>
        </div>
        <div className="mt-6 border-t border-slate-100 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Gross revenue by currency</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {revenue.map((item) => <span key={item.currency} className="revenue-chip">{item.currency} {(item.amountMinor / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="font-normal text-slate-500">· {item.transactions} payments</span></span>)}
            {revenue.length === 0 ? <p className="text-sm text-slate-500">Revenue appears after successful payments.</p> : null}
          </div>
        </div>
      </div>
    </section>
  );
}

function ChartHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return <div><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm text-slate-500">{subtitle}</p></div>;
}

function Legend({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />{label}</span>;
}

function DownloadIcon() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M10 2v10m0 0 4-4m-4 4L6 8M3 13v4h14v-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function SheetIcon() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4"><path d="M4 2.75h8l4 4v10.5H4V2.75Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="M12 2.75v4h4M7 10h6M7 13h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}
