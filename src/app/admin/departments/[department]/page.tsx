import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { AdminGoldBadge } from "@/components/verified-badge";
import { DepartmentAiInsight } from "@/components/department-ai-insight";
import { DepartmentActions } from "@/components/department-actions";
import { DepartmentInbox } from "@/components/department-inbox";
import { HrEmployerOnboarding } from "@/components/hr-employer-onboarding";
import { LegalContentManager } from "@/components/legal-content-manager";
import { Card } from "@/components/ui";
import { currentUser, requireDepartmentPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canAccessDepartment, DEPARTMENTS, isDepartmentId, type DepartmentId } from "@/lib/department-types";
import { parseJson } from "@/lib/json";
import { AuditActivity } from "@/components/audit-activity";
import { DirectConnectFeeSettings } from "@/components/direct-connect-fee-settings";
import { SocialLinksEditor } from "@/components/social-links-editor";
import { GuideEditor } from "@/components/guide-editor";
import { getDirectConnectBaseFee } from "@/lib/direct-connect-fee";
import { getSocialLinks } from "@/lib/social";
import { getGuidePairs } from "@/lib/guide-store";

export const dynamic = "force-dynamic";

type Point = { label: string; count: number };
type Breakdown = { label: string; count: number };

const DEPARTMENT_NAMES: Record<DepartmentId, string> = {
  finance: "Finance",
  "human-resources": "Human Resources",
  legal: "Legal",
  accounting: "Accounting",
  it: "IT",
};

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function makeTrend(dates: Date[]): Point[] {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  start.setDate(start.getDate() - 13);
  const counts = new Map<string, number>();
  const points = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const key = dayKey(date);
    counts.set(key, 0);
    return { key, label: date.toLocaleDateString("en", { month: "short", day: "numeric" }), count: 0 };
  });
  for (const date of dates) {
    const key = dayKey(date);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return points.map((point) => ({ label: point.label, count: counts.get(point.key) ?? 0 }));
}

function TrendChart({ points, label }: { points: Point[]; label: string }) {
  const max = Math.max(1, ...points.map((point) => point.count));
  const coords = points.map((point, index) => {
    const x = 28 + (index * 624) / Math.max(1, points.length - 1);
    const y = 172 - (point.count / max) * 142;
    return `${x},${y}`;
  }).join(" ");
  return (
    <Card>
      <h2 className="font-semibold">{label}</h2>
      <p className="mt-1 text-sm text-slate-500">Daily totals · trailing 14 days</p>
      <svg viewBox="0 0 680 220" role="img" aria-label={`${label} over the last 14 days`} className="mt-5 w-full">
        {[0, 1, 2, 3].map((line) => {
          const y = 30 + line * 47;
          return <g key={line}><line x1="28" y1={y} x2="652" y2={y} className="chart-grid-line" /><text x="2" y={y + 4} className="chart-axis-label">{Math.round((3 - line) * max / 3)}</text></g>;
        })}
        <polyline points={coords} fill="none" stroke="#0f766e" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((point, index) => {
          const x = 28 + (index * 624) / Math.max(1, points.length - 1);
          const y = 172 - (point.count / max) * 142;
          return <circle key={`${point.label}-${index}`} cx={x} cy={y} r="4" fill="var(--surface)" stroke="#0f766e" strokeWidth="2"><title>{`${point.label}: ${point.count}`}</title></circle>;
        })}
        {points.map((point, index) => {
          const x = 28 + (index * 624) / Math.max(1, points.length - 1);
          return <text key={point.label} x={x} y="202" textAnchor="middle" className="chart-axis-label">{index % 2 === 0 || index === points.length - 1 ? point.label : ""}</text>;
        })}
      </svg>
    </Card>
  );
}

function BreakdownChart({ items, label }: { items: Breakdown[]; label: string }) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const colors = ["#0f766e", "#6366f1", "#f59e0b", "#0ea5e9", "#8b5cf6", "#ec4899"];
  return (
    <Card>
      <h2 className="font-semibold">{label}</h2>
      <p className="mt-1 text-sm text-slate-500">{total.toLocaleString()} records</p>
      <div className="mt-5 space-y-4">
        {items.map((item, index) => {
          const percent = total ? Math.round((item.count / total) * 100) : 0;
          return (
            <div key={item.label}>
              <div className="flex justify-between gap-3 text-sm">
                <span className="capitalize">{item.label.replaceAll("_", " ")}</span>
                <span className="tabular-nums text-slate-500">{item.count.toLocaleString()} · {percent}%</span>
              </div>
              <div className="activity-track mt-2" role="progressbar" aria-label={`${item.label} share`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                <div className="activity-fill" style={{ width: `${percent}%`, background: colors[index % colors.length] }} />
              </div>
            </div>
          );
        })}
        {items.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No records to chart yet.</p> : null}
      </div>
    </Card>
  );
}

function Metric({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <Card className="workspace-stat">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{value.toLocaleString()}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </Card>
  );
}

function AdminLink() {
  return (
    <Link className="admin-action-button" href="/admin/departments">
      Back to departments
    </Link>
  );
}

export default async function DepartmentDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ department: string }>;
  searchParams: Promise<{ updated?: string; error?: string }>;
}) {
  const { department } = await params;
  if (!isDepartmentId(department)) notFound();

  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/");
  try {
    await requireDepartmentPermission("departments:workspace", department);
  } catch (error) {
    if (error instanceof Error && error.message === "Forbidden") redirect("/admin/departments");
    if (error instanceof Error && error.message === "Not found") notFound();
    throw error;
  }
  const actionResult = await searchParams;

  let trend: Point[] = [];
  let breakdown: Breakdown[] = [];
  let metrics: Array<{ label: string; value: number; detail: string }> = [];
  let body: ReactNode;
  const now = new Date();
  const since = new Date(now.getTime() - 13 * 24 * 60 * 60 * 1000);

  if (department === "human-resources") {
    const [users, employers, documents, roleRows, kycRows, newUsers, baseFeeMinor] = await Promise.all([
      prisma.user.findMany({
        where: { deletedAt: null, role: { in: ["seeker", "employer"] } },
        select: {
          id: true, name: true, email: true, role: true, status: true, kycStatus: true, createdAt: true,
          seeker: { select: { resumePath: true, resumeFilename: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.user.findMany({
        where: { deletedAt: null, role: "employer", status: "active" },
        select: { id: true, name: true, email: true, employer: { select: { companyName: true } } },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      prisma.kycDocument.findMany({
        where: { status: "pending" },
        select: {
          id: true, kind: true, filename: true, status: true, createdAt: true, storagePath: true,
          owner: { select: { name: true, email: true, role: true } },
          employer: { select: { user: { select: { name: true, email: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.user.groupBy({ by: ["role"], where: { deletedAt: null, role: { in: ["seeker", "employer"] } }, _count: true }),
      prisma.user.groupBy({ by: ["kycStatus"], where: { deletedAt: null, role: { in: ["seeker", "employer"] } }, _count: true }),
      prisma.user.findMany({ where: { deletedAt: null, role: { in: ["seeker", "employer"] }, createdAt: { gte: since } }, select: { createdAt: true } }),
      getDirectConnectBaseFee(),
    ]);
    trend = makeTrend(newUsers.map((item) => item.createdAt));
    breakdown = roleRows.map((row) => ({ label: row.role, count: row._count }));
    metrics = [
      { label: "Job seekers", value: roleRows.find((row) => row.role === "seeker")?._count ?? 0, detail: "Active and suspended accounts" },
      { label: "Employers", value: roleRows.find((row) => row.role === "employer")?._count ?? 0, detail: "Employer accounts" },
      { label: "Accounts still unchecked", value: kycRows.find((row) => row.kycStatus === "pending")?._count ?? 0, detail: "New documents verify automatically · older pending files remain listed" },
      { label: "CVs on file", value: users.filter((item) => item.seeker?.resumePath).length, detail: "Among latest 100 accounts" },
    ];
    const [socialLinks, guidePairs] = await Promise.all([getSocialLinks(), getGuidePairs()]);
    body = (
      <>
        <Card id="raccoon-guide">
          <h2 className="font-semibold">Raccoon guide</h2>
          <p className="mt-1 text-sm text-slate-500">Questions and answers Aria checks first. Plain text, about two sentences each.</p>
          <div className="mt-4"><GuideEditor initial={guidePairs} /></div>
        </Card>
        <Card>
          <h2 className="font-semibold">Social media handles</h2>
          <p className="mt-1 text-sm text-slate-500">Public handles shown in the site footer.</p>
          <div className="mt-4"><SocialLinksEditor initialLinks={socialLinks} /></div>
        </Card>
        <DirectConnectFeeSettings initialFeeMinor={baseFeeMinor} />
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="font-semibold">User accounts and CVs</h2><p className="mt-1 text-sm text-slate-500">Seeker and employer status. CV downloads are audited.</p></div>
            <span className="text-xs text-slate-500">Latest 100 accounts</span>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-500"><tr><th className="py-3 pr-4">Account</th><th className="pr-4">Role</th><th className="pr-4">Identity review</th><th className="pr-4">Status</th><th className="pr-4">CV</th><th className="text-right">Action</th></tr></thead>
              <tbody>
                {users.map((account) => (
                  <tr key={account.id}>
                    <td className="py-3 pr-4"><span className="block font-medium">{account.name}</span><span className="text-xs text-slate-500">{account.email}</span></td>
                    <td className="pr-4 capitalize">{account.role}</td>
                    <td className="pr-4">
                      <span className="capitalize">{account.kycStatus}</span>
                      {account.role === "seeker" && account.kycStatus === "pending" ? (
                        <div className="mt-1 flex gap-2">
                          {["verified", "rejected"].map((decision) => (
                            <form key={decision} method="post" action="/api/admin/departments/human-resources/actions">
                              <input type="hidden" name="action" value="seeker-kyc" />
                              <input type="hidden" name="userId" value={account.id} />
                              <input type="hidden" name="status" value={decision} />
                              <button className="text-xs font-semibold capitalize text-sky-700 underline">{decision}</button>
                            </form>
                          ))}
                        </div>
                      ) : null}
                    </td>
                    <td className="pr-4 capitalize">{account.status}</td>
                    <td className="pr-4">{account.seeker?.resumePath ? <a className="text-sky-700 underline" href={`/api/admin/departments/human-resources/cvs/${account.id}`}>{account.seeker.resumeFilename || "Download CV"}</a> : "—"}</td>
                    <td className="text-right">
                      <form method="post" action="/api/admin/departments/human-resources/actions">
                        <input type="hidden" name="action" value="user-status" /><input type="hidden" name="userId" value={account.id} />
                        <input type="hidden" name="status" value={account.status === "active" ? "suspended" : "active"} />
                        <button className="font-medium text-sky-700">{account.status === "active" ? "Suspend" : "Restore"}</button>
                      </form>
                    </td>
                  </tr>
                ))}
                {users.length === 0 ? <tr><td colSpan={6} className="py-5 text-slate-500">No seeker or employer accounts yet.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <h2 className="font-semibold">KYC documents</h2>
          <p className="mt-1 text-sm text-slate-500">Pending verification files. Downloads are access-controlled and audited.</p>
          <div className="mt-4 space-y-3">
            {documents.map((document) => (
              <div key={document.id} className="admin-divider flex flex-wrap items-center justify-between gap-3 pt-3 text-sm">
                <div>
                  <p className="font-medium">{document.filename} · {document.kind}</p>
                  <p className="text-xs text-slate-500">
                    {document.owner?.name ?? document.employer?.user.name ?? "Account"} · {document.owner?.email ?? document.employer?.user.email ?? ""} · {document.createdAt.toLocaleDateString()}
                  </p>
                  {document.storagePath ? <a className="mt-1 inline-block text-xs font-medium text-sky-700 underline" href={`/api/admin/departments/human-resources/kyc-documents/${document.id}`}>Download document</a> : <span className="mt-1 block text-xs text-amber-700">File unavailable for this legacy record</span>}
                </div>
                <div className="flex gap-2">
                  {["approved", "rejected"].map((status) => (
                    <form key={status} method="post" action="/api/admin/departments/human-resources/actions">
                      <input type="hidden" name="action" value="kyc-status" /><input type="hidden" name="documentId" value={document.id} /><input type="hidden" name="status" value={status} />
                      <button className="text-sm font-semibold capitalize text-sky-800 underline">{status}</button>
                    </form>
                  ))}
                </div>
              </div>
            ))}
            {documents.length === 0 ? <p className="py-3 text-sm text-slate-500">No pending employer KYC documents.</p> : null}
          </div>
        </Card>
        <HrEmployerOnboarding />
        <DepartmentActions
          department={department}
          employers={employers.map((employer) => ({
            ...employer,
            companyName: employer.employer?.companyName ?? employer.name,
          }))}
        />
      </>
    );
  } else if (department === "finance" || department === "accounting") {
    const [payments, paymentRows, currencyRows, usersCount, userRows, accountRows, recentPayments] = await Promise.all([
      prisma.payment.findMany({
        select: { id: true, provider: true, method: true, status: true, reviewStatus: true, amountMinor: true, currency: true, createdAt: true, user: { select: { name: true, email: true } } },
        orderBy: { createdAt: "desc" }, take: 40,
      }),
      prisma.payment.groupBy({ by: ["status"], _count: true }),
      prisma.payment.groupBy({ by: ["currency"], where: { status: "succeeded" }, _sum: { amountMinor: true }, _count: true }),
      prisma.user.count({ where: { deletedAt: null, role: { in: ["seeker", "employer"] } } }),
      prisma.user.groupBy({ by: ["role"], where: { deletedAt: null, role: { in: ["seeker", "employer"] } }, _count: true }),
      prisma.user.findMany({
        where: { deletedAt: null, role: { in: ["seeker", "employer"] } },
        select: { id: true, name: true, email: true, role: true, status: true, kycStatus: true, createdAt: true },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.payment.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
    ]);
    trend = makeTrend(recentPayments.map((item) => item.createdAt));
    breakdown = paymentRows.map((row) => ({ label: row.status, count: row._count }));
    const paidCount = paymentRows.find((row) => row.status === "succeeded")?._count ?? 0;
    metrics = [
      { label: "User accounts", value: usersCount, detail: `${userRows.find((row) => row.role === "seeker")?._count ?? 0} seekers · ${userRows.find((row) => row.role === "employer")?._count ?? 0} employers` },
      { label: "Payments", value: paymentRows.reduce((sum, row) => sum + row._count, 0), detail: "All recorded payment attempts" },
      { label: "Successful", value: paidCount, detail: "Transactions marked successful" },
      { label: "Currencies", value: currencyRows.length, detail: currencyRows.map((row) => `${row.currency} ${(row._sum.amountMinor ?? 0).toLocaleString()}`).join(" · ") || "No successful payments" },
    ];
    body = (
      <>
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Payment ledger</h2><p className="mt-1 text-sm text-slate-500">Read-only provider result and separate administrative review flag. Refunds remain restricted to platform administrators.</p></div><span className="text-xs text-slate-500">Latest 40 payments</span></div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-500"><tr><th className="py-3 pr-4">Date</th><th className="pr-4">Account</th><th className="pr-4">Provider / method</th><th className="pr-4">Payment</th><th className="pr-4">Review flag</th><th className="text-right">Amount</th></tr></thead>
              <tbody>
                {payments.map((payment) => <tr key={payment.id}><td className="py-3 pr-4 whitespace-nowrap">{payment.createdAt.toLocaleString()}</td><td className="pr-4">{payment.user.name}<span className="block text-xs text-slate-500">{payment.user.email}</span></td><td className="pr-4 capitalize">{payment.provider} · {payment.method}</td><td className="pr-4 capitalize">{payment.status.replaceAll("_", " ")}</td><td className={`pr-4 ${payment.reviewStatus === "suspended" ? "font-semibold text-amber-700" : "text-slate-500"}`}>{payment.reviewStatus === "suspended" ? "On hold" : "Clear"}</td><td className="text-right tabular-nums">{payment.amountMinor.toLocaleString()} {payment.currency}</td></tr>)}
                {payments.length === 0 ? <tr><td colSpan={6} className="py-5 text-slate-500">No payments recorded.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <div><h2 className="font-semibold">User account directory</h2><p className="mt-1 text-sm text-slate-500">Latest account status and KYC state for finance reconciliation.</p></div>
          <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-slate-500"><tr><th className="py-3 pr-4">Account</th><th className="pr-4">Role</th><th className="pr-4">Status</th><th className="pr-4">KYC</th><th className="text-right">Created</th></tr></thead><tbody>
            {accountRows.map((account) => <tr key={account.id}><td className="py-3 pr-4">{account.name}<span className="block text-xs text-slate-500">{account.email}</span></td><td className="pr-4 capitalize">{account.role}</td><td className="pr-4 capitalize">{account.status}</td><td className="pr-4 capitalize">{account.kycStatus}</td><td className="text-right">{account.createdAt.toLocaleDateString()}</td></tr>)}
            {accountRows.length === 0 ? <tr><td colSpan={5} className="py-5 text-slate-500">No user accounts.</td></tr> : null}
          </tbody></table></div>
        </Card>
      </>
    );
    void currencyRows;
  } else if (department === "it") {
    const baseFeeMinor = await getDirectConnectBaseFee();
    const securityWindowStart = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const [logs, actions, adminCount, activeAdmins, recentLogs, failedLoginCount, failedLoginEvents] = await Promise.all([
      prisma.auditLog.findMany({ select: { id: true, action: true, entity: true, entityId: true, ip: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 200 }),
      prisma.auditLog.groupBy({ by: ["action"], _count: true, orderBy: { _count: { action: "desc" } }, take: 10 }),
      prisma.user.count({ where: { role: "admin", department: "it", deletedAt: null } }),
      prisma.user.count({ where: { role: "admin", department: "it", status: "active", deletedAt: null } }),
      prisma.auditLog.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
      prisma.auditLog.count({ where: { action: "auth.login.failed", createdAt: { gte: securityWindowStart } } }),
      prisma.auditLog.findMany({ where: { action: "auth.login.failed", createdAt: { gte: securityWindowStart } }, select: { ip: true }, orderBy: { createdAt: "desc" }, take: 1000 }),
    ]);
    trend = makeTrend(recentLogs.map((item) => item.createdAt));
    breakdown = actions.map((row) => ({ label: row.action, count: row._count }));
    const failuresByIp = new Map<string, number>();
    for (const item of failedLoginEvents) {
      if (item.ip) failuresByIp.set(item.ip, (failuresByIp.get(item.ip) ?? 0) + 1);
    }
    metrics = [
      { label: "IT administrators", value: adminCount, detail: "Assigned to the IT department" },
      { label: "Active IT admins", value: activeAdmins, detail: "Active administrator accounts" },
      { label: "Recorded actions", value: logs.length, detail: "Latest audit events loaded" },
      { label: "Failed sign-ins · 24h", value: failedLoginCount, detail: "Review repeated attempts" },
    ];
    const socialLinks = await getSocialLinks();
    body = (
      <>
        <Card>
          <h2 className="font-semibold">Social media handles</h2>
          <p className="mt-1 text-sm text-slate-500">Add or remove the public handles shown in the site footer.</p>
          <div className="mt-4"><SocialLinksEditor initialLinks={socialLinks} /></div>
        </Card>
        <DirectConnectFeeSettings initialFeeMinor={baseFeeMinor} />
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Security signals · last 24 hours</h2><p className="mt-1 text-sm text-slate-500">Failed credential checks are logged without storing submitted email addresses or passwords. Repeated failures warrant review but do not alone prove malicious activity.</p></div><span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800">{failedLoginCount} failed sign-ins</span></div>
          <ul className="mt-4 divide-y divide-slate-200/70 text-sm">
            {[...failuresByIp].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([ip, count]) => <li key={ip} className="flex justify-between gap-3 py-3"><span className="font-mono">{ip}</span><span className={count >= 5 ? "font-semibold text-rose-700" : "text-slate-500"}>{count} attempts{count >= 5 ? " · review" : ""}</span></li>)}
            {failuresByIp.size === 0 ? <li className="py-3 text-slate-500">No failed sign-ins with a recorded IP address in the last 24 hours.</li> : null}
          </ul>
        </Card>
        <Card>
          <AuditActivity rows={logs.slice(0, 60).map((row) => ({ id: row.id, action: row.action, entity: row.entity, entityId: row.entityId, ip: row.ip, createdAt: row.createdAt.toISOString() }))} />
        </Card>
        <Card><h2 className="font-semibold">Administrator accounts</h2><p className="mt-1 text-sm text-slate-500">Only the platform administrator can create or change department login credentials. IT can review security events but cannot manage other department accounts.</p><Link className="admin-action-button mt-4" href="/admin/departments">Manage department accounts</Link></Card>
      </>
    );
  } else {
    const legalLogs = await prisma.auditLog.findMany({
      where: { entity: "LegalWork" },
      select: { id: true, action: true, metadata: true, createdAt: true, user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const entries = legalLogs.map((row) => ({
      id: row.id,
      action: row.action.replace("legal.record.", ""),
      createdAt: row.createdAt,
      author: row.user?.name ?? "Administrator",
      data: parseJson<{ title?: string; category?: string; status?: string; summary?: string }>(row.metadata, {}),
    }));
    trend = makeTrend(legalLogs.map((item) => item.createdAt));
    breakdown = Object.entries(entries.reduce<Record<string, number>>((counts, entry) => {
      const key = entry.data.status || "open";
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    }, {})).map(([label, count]) => ({ label, count }));
    metrics = [
      { label: "Legal work records", value: legalLogs.length, detail: "Latest 100 records" },
      { label: "Open matters", value: entries.filter((entry) => (entry.data.status || "open") === "open").length, detail: "Records marked open" },
      { label: "Policy work", value: entries.filter((entry) => entry.data.category === "policy").length, detail: "Policies and policy reviews" },
      { label: "Compliance work", value: entries.filter((entry) => entry.data.category === "compliance").length, detail: "Compliance matters" },
    ];
    body = (
      <>
        <LegalContentManager />
        <DepartmentActions department={department} />
        <Card>
          <div><h2 className="font-semibold">Legal work register</h2><p className="mt-1 text-sm text-slate-500">Policies, compliance reviews, and legal matters are recorded with the administrator and timestamp.</p></div>
          <div className="mt-4 space-y-3">
            {entries.map((entry) => <article key={entry.id} className="admin-pair p-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">{entry.data.title || "Legal work item"}</h3><span className="text-xs text-slate-500">{entry.createdAt.toLocaleString()}</span></div><p className="mt-1 text-xs capitalize text-slate-500">{entry.data.category || "legal"} · {entry.data.status || "open"} · {entry.author}</p><p className="mt-3 whitespace-pre-wrap text-sm">{entry.data.summary}</p></article>)}
            {entries.length === 0 ? <p className="py-5 text-sm text-slate-500">No legal work records have been entered yet.</p> : null}
          </div>
        </Card>
      </>
    );
  }

  return (
    <main className="admin-dashboard dashboard-page mx-auto max-w-7xl">
      <header className="workspace-hero">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow-label">Raccoon · Department</p>
            <h1 className="mt-1 flex flex-wrap items-center gap-2 text-3xl font-semibold tracking-tight">{DEPARTMENT_NAMES[department]} <AdminGoldBadge /></h1>
            <p className="mt-2 text-sm text-slate-500">Updated {now.toLocaleString()}</p>
          </div>
          <AdminLink />
        </div>
        <nav className="department-switch flex w-full flex-wrap items-center gap-x-1 gap-y-1" aria-label="Department workspaces">
          <span className="dashboard-nav-label">Workspaces</span>
          {DEPARTMENTS.filter((item) => canAccessDepartment(user.department, item.id)).map((item) => (
            <Link
              key={item.id}
              href={`/admin/departments/${item.id}`}
              aria-current={item.id === department ? "page" : undefined}
              className="text-sm font-semibold"
            >
              {item.name}
            </Link>
          ))}
        </nav>
      </header>
      {actionResult.updated ? <p className="admin-notice is-ok" role="status">Department action completed.</p> : null}
      {actionResult.error ? <p className="admin-notice is-bad" role="alert">{actionResult.error}</p> : null}
      <nav className="dashboard-section-nav" aria-label={`${DEPARTMENT_NAMES[department]} dashboard sections`}>
        <Link href="#department-metrics">Overview</Link>
        <Link href="#department-analytics">Analytics</Link>
        <Link href="#department-insights">Insights</Link>
        <Link href="#department-inbox">Inbox</Link>
        <Link href="#department-records">Workspace</Link>
        {department === "human-resources" ? <Link href="#raccoon-guide">Raccoon guide</Link> : null}
        <a download href={`/api/reports/${department}?format=xlsx`}>Excel report</a>
        <a download href={`/api/reports/${department}?format=pdf`}>PDF report</a>
      </nav>
      <section id="department-metrics" aria-label={`${DEPARTMENT_NAMES[department]} metrics`} className="dashboard-group">
        <h2 className="dashboard-group-title">Overview</h2>
        <div className="dashboard-metrics-grid grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((metric) => <Metric key={metric.label} {...metric} />)}
        </div>
      </section>
      <section id="department-analytics" className="dashboard-group" aria-label={`${DEPARTMENT_NAMES[department]} analytics`}>
        <h2 className="dashboard-group-title">Analytics</h2>
        <div className="grid gap-5 xl:grid-cols-2">
          <TrendChart points={trend} label={department === "human-resources" ? "New user accounts" : department === "finance" || department === "accounting" ? "Payment activity" : department === "it" ? "System activity" : "Legal work activity"} />
          <BreakdownChart items={breakdown} label={department === "human-resources" ? "Accounts by role" : department === "finance" || department === "accounting" ? "Payments by status" : department === "it" ? "Most common audit actions" : "Legal records by status"} />
        </div>
      </section>
      <section id="department-insights" className="dashboard-group" aria-label="Department insights">
        <h2 className="dashboard-group-title">Insights</h2>
        <DepartmentAiInsight department={department} />
      </section>
      <section id="department-inbox" className="dashboard-group" aria-label={`${DEPARTMENT_NAMES[department]} inbox`}>
        <h2 className="dashboard-group-title">Inbox</h2>
        <DepartmentInbox department={department} />
      </section>
      <section id="department-records" className="dashboard-group" aria-label={`${DEPARTMENT_NAMES[department]} workspace tools`}>
        <h2 className="dashboard-group-title">Workspace</h2>
        {body}
      </section>
    </main>
  );
}
