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
import { HomepageFeedbackEditor } from "@/components/homepage-feedback-editor";
import { PathwaySettingsForm } from "@/components/pathway-settings-form";
import { getPathwaySettings } from "@/lib/pathways-store";
import { FeedbackReview } from "@/components/feedback-review";
import { getDirectConnectBaseFee } from "@/lib/direct-connect-fee";
import { getHomepageFeedback } from "@/lib/homepage-feedback-store";
import { pendingFeedback } from "@/lib/platform-feedback";
import { getSocialLinks } from "@/lib/social";
import { getGuidePairs } from "@/lib/guide-store";
import { HeroPhotoManager } from "@/components/hero-photo-manager";
import { readHeroLibrary } from "@/lib/hero-photo-store";
import { XAnalytics } from "@/components/x-analytics";
import { OpsShell } from "@/components/ops-shell";
import { FinanceDashboard } from "@/components/ops-finance";
import { AccountsDashboard } from "@/components/ops-accounts";
import { ItDashboard } from "@/components/ops-it";
import { LegalDashboard } from "@/components/ops-legal";
import { oneParam } from "@/lib/admin-control";
import { dailyTrend, metricFromSeries, trendWindowStart, type XMetric } from "@/lib/x-analytics";

export const dynamic = "force-dynamic";

type Breakdown = { label: string; count: number };

function snapshotMetrics(rows: Array<{ label: string; value: number; detail: string }>): XMetric[] {
  return rows.map((row, index) => ({
    id: `total-${index}`,
    label: row.label,
    value: row.value,
    detail: row.detail,
  }));
}

const DEPARTMENT_NAMES: Record<DepartmentId, string> = {
  finance: "Finance",
  "human-resources": "Human Resources",
  legal: "Legal",
  accounting: "Accounting",
  it: "IT",
};

function accountTone(status: string): "good" | "pending" | "issue" | "neutral" {
  if (status === "active" || status === "verified" || status === "approved" || status === "succeeded" || status === "closed" || status === "resolved") return "good";
  if (status === "suspended" || status === "pending" || status === "refunded" || status === "refund_pending" || status === "open") return "pending";
  if (status === "blocked" || status === "rejected" || status === "failed") return "issue";
  return "neutral";
}

function StatusBadge({ value, label }: { value: string; label?: string }) {
  return <span className={`status-badge is-${accountTone(value)}`}>{label ?? value.replaceAll("_", " ")}</span>;
}

function AdminLink() {
  return (
    <Link className="quiet-link text-sm" href="/admin/departments">
      All departments
    </Link>
  );
}

export default async function DepartmentDashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ department: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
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
  const query = await searchParams;
  const actionResult = { updated: oneParam(query.updated), error: oneParam(query.error) };
  const board = { name: user.name, viewerDepartment: user.department, query };
  if (department === "finance") return <FinanceDashboard {...board} />;
  if (department === "accounting") return <AccountsDashboard {...board} />;
  if (department === "it") return <ItDashboard {...board} />;
  if (department === "legal") return <LegalDashboard {...board} />;

  let points: string[] = [];
  let charts: XMetric[] = [];
  let breakdown: Breakdown[] = [];
  let breakdownTitle = "Breakdown";
  let body: ReactNode;
  const now = new Date();
  const since = trendWindowStart(14, now);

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
      prisma.user.findMany({ where: { deletedAt: null, role: { in: ["seeker", "employer"] }, createdAt: { gte: since } }, select: { createdAt: true, role: true } }),
      getDirectConnectBaseFee(),
    ]);
    const accountTrend = dailyTrend(newUsers.map((item) => item.createdAt), 14, now);
    const seekerTrend = dailyTrend(newUsers.filter((item) => item.role === "seeker").map((item) => item.createdAt), 14, now);
    const employerTrend = dailyTrend(newUsers.filter((item) => item.role === "employer").map((item) => item.createdAt), 14, now);
    points = accountTrend.map((point) => point.label);
    breakdown = roleRows.map((row) => ({ label: row.role, count: row._count }));
    breakdownTitle = "Accounts by role";
    charts = [
      metricFromSeries("new-accounts", "New accounts", accountTrend),
      metricFromSeries("new-seekers", "New seekers", seekerTrend),
      metricFromSeries("new-employers", "New employers", employerTrend),
      ...snapshotMetrics([
        { label: "Job seekers", value: roleRows.find((row) => row.role === "seeker")?._count ?? 0, detail: "Active and suspended accounts" },
        { label: "Employers", value: roleRows.find((row) => row.role === "employer")?._count ?? 0, detail: "Employer accounts" },
        { label: "Accounts still unchecked", value: kycRows.find((row) => row.kycStatus === "pending")?._count ?? 0, detail: "New documents verify automatically · older pending files remain listed" },
        { label: "CVs on file", value: users.filter((item) => item.seeker?.resumePath).length, detail: "Among latest 100 accounts" },
      ]),
    ];
    const [socialLinks, guidePairs, heroLibrary, feedbackPosts, waitingFeedback, pathways] = await Promise.all([getSocialLinks(), getGuidePairs(), readHeroLibrary(), getHomepageFeedback(), pendingFeedback(), getPathwaySettings()]);
    body = (
      <>
        <Card id="homepage-photos">
          <h2 className="font-semibold">Homepage photos</h2>
          <p className="mt-1 text-sm text-slate-500">Add or remove the photos that play on the public homepage. JPEG, PNG, or WebP, up to 4 MB. A new photo joins the set. Removing one drops it.</p>
          <div className="mt-4">
            <HeroPhotoManager initialSlides={heroLibrary.slides} initialHidden={heroLibrary.hidden} />
          </div>
        </Card>
        <Card id="pathways">
          <h2 className="font-semibold">Students, teams, and first jobs</h2>
          <p className="mt-1 text-sm text-slate-500">Turn the student path, small teams, and junior-friendly labels on or off. Existing work stays in place.</p>
          <div className="mt-4"><PathwaySettingsForm settings={pathways} returnTo="/admin/departments/human-resources" /></div>
        </Card>
        <Card id="homepage-feedback">
          <h2 className="font-semibold">Homepage feedback</h2>
          <p className="mt-1 text-sm text-slate-500">Posts that replace the public counts. Plain text. Five stars is the highest. Ratings from talent and businesses appear here first.</p>
          <div className="mt-4 grid gap-4">
            <FeedbackReview initial={waitingFeedback.map((post) => ({ id: post.id, name: post.user.name, role: post.role, stars: post.stars, quote: post.quote }))} />
            <HomepageFeedbackEditor initial={feedbackPosts} />
          </div>
        </Card>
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
                      <StatusBadge value={account.kycStatus} />
                      {account.role === "seeker" && account.kycStatus === "pending" ? (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {["verified", "rejected"].map((decision) => (
                            <form key={decision} method="post" action="/api/admin/departments/human-resources/actions">
                              <input type="hidden" name="action" value="seeker-kyc" />
                              <input type="hidden" name="userId" value={account.id} />
                              <input type="hidden" name="status" value={decision} />
                              <button className={`row-submit ${decision === "rejected" ? "is-issue" : ""}`}>{decision === "verified" ? "Verify" : "Reject"}</button>
                            </form>
                          ))}
                        </div>
                      ) : null}
                    </td>
                    <td className="pr-4"><StatusBadge value={account.status} /></td>
                    <td className="pr-4">{account.seeker?.resumePath ? <a className="quiet-link" href={`/api/admin/departments/human-resources/cvs/${account.id}`}>{account.seeker.resumeFilename || "Download CV"}</a> : "—"}</td>
                    <td className="text-right">
                      <form method="post" action="/api/admin/departments/human-resources/actions">
                        <input type="hidden" name="action" value="user-status" /><input type="hidden" name="userId" value={account.id} />
                        <input type="hidden" name="status" value={account.status === "active" ? "suspended" : "active"} />
                        <button className={`row-submit ${account.status === "active" ? "is-issue" : ""}`}>{account.status === "active" ? "Suspend" : "Restore"}</button>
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
                  {document.storagePath ? <a className="quiet-link mt-1" href={`/api/admin/departments/human-resources/kyc-documents/${document.id}`}>Download document</a> : <span className="status-badge is-pending mt-1">File unavailable</span>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {["approved", "rejected"].map((status) => (
                    <form key={status} method="post" action="/api/admin/departments/human-resources/actions">
                      <input type="hidden" name="action" value="kyc-status" /><input type="hidden" name="documentId" value={document.id} /><input type="hidden" name="status" value={status} />
                      <button className={`row-submit ${status === "rejected" ? "is-issue" : ""}`}>{status === "approved" ? "Approve" : "Reject"}</button>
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
    const [payments, paymentRows, currencyRows, usersCount, userRows, accountRows, recentPayments, baseFeeMinor] = await Promise.all([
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
      prisma.payment.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true, status: true } }),
      getDirectConnectBaseFee(),
    ]);
    const paymentTrend = dailyTrend(recentPayments.map((item) => item.createdAt), 14, now);
    const paidTrend = dailyTrend(recentPayments.filter((item) => item.status === "succeeded").map((item) => item.createdAt), 14, now);
    points = paymentTrend.map((point) => point.label);
    breakdown = paymentRows.map((row) => ({ label: row.status, count: row._count }));
    breakdownTitle = "Payments by status";
    const paidCount = paymentRows.find((row) => row.status === "succeeded")?._count ?? 0;
    charts = [
      metricFromSeries("payments", "Payments", paymentTrend),
      metricFromSeries("succeeded", "Successful payments", paidTrend),
      ...snapshotMetrics([
        { label: "User accounts", value: usersCount, detail: `${userRows.find((row) => row.role === "seeker")?._count ?? 0} seekers · ${userRows.find((row) => row.role === "employer")?._count ?? 0} employers` },
        { label: "All payments", value: paymentRows.reduce((sum, row) => sum + row._count, 0), detail: "All recorded payment attempts" },
        { label: "Successful", value: paidCount, detail: "Transactions marked successful" },
        { label: "Currencies", value: currencyRows.length, detail: currencyRows.map((row) => `${row.currency} ${(row._sum.amountMinor ?? 0).toLocaleString()}`).join(" · ") || "No successful payments" },
      ]),
    ];
    body = (
      <>
        <DirectConnectFeeSettings initialFeeMinor={baseFeeMinor} />
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Payment ledger</h2><p className="mt-1 text-sm text-slate-500">Read-only provider result and separate administrative review flag. Refunds remain restricted to platform administrators.</p></div><span className="text-xs text-slate-500">Latest 40 payments</span></div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-500"><tr><th className="py-3 pr-4">Date</th><th className="pr-4">Account</th><th className="pr-4">Provider / method</th><th className="pr-4">Payment</th><th className="pr-4">Review flag</th><th className="text-right">Amount</th></tr></thead>
              <tbody>
                {payments.map((payment) => <tr key={payment.id}><td className="py-3 pr-4 whitespace-nowrap">{payment.createdAt.toLocaleString()}</td><td className="pr-4">{payment.user.name}<span className="block text-xs text-slate-500">{payment.user.email}</span></td><td className="pr-4 capitalize">{payment.provider} · {payment.method}</td><td className="pr-4"><StatusBadge value={payment.status} /></td><td className="pr-4"><StatusBadge value={payment.reviewStatus === "suspended" ? "suspended" : "active"} label={payment.reviewStatus === "suspended" ? "On hold" : "Clear"} /></td><td className="text-right tabular-nums">{payment.amountMinor.toLocaleString()} {payment.currency}</td></tr>)}
                {payments.length === 0 ? <tr><td colSpan={6} className="py-5 text-slate-500">No payments recorded.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <div><h2 className="font-semibold">User account directory</h2><p className="mt-1 text-sm text-slate-500">Latest account status and KYC state for finance reconciliation.</p></div>
          <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-slate-500"><tr><th className="py-3 pr-4">Account</th><th className="pr-4">Role</th><th className="pr-4">Status</th><th className="pr-4">KYC</th><th className="text-right">Created</th></tr></thead><tbody>
            {accountRows.map((account) => <tr key={account.id}><td className="py-3 pr-4">{account.name}<span className="block text-xs text-slate-500">{account.email}</span></td><td className="pr-4 capitalize">{account.role}</td><td className="pr-4"><StatusBadge value={account.status} /></td><td className="pr-4"><StatusBadge value={account.kycStatus} /></td><td className="text-right">{account.createdAt.toLocaleDateString()}</td></tr>)}
            {accountRows.length === 0 ? <tr><td colSpan={5} className="py-5 text-slate-500">No user accounts.</td></tr> : null}
          </tbody></table></div>
        </Card>
      </>
    );
    void currencyRows;
  } else if (department === "it") {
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
    const activityTrend = dailyTrend(recentLogs.map((item) => item.createdAt), 14, now);
    points = activityTrend.map((point) => point.label);
    breakdown = actions.map((row) => ({ label: row.action, count: row._count }));
    breakdownTitle = "Most common audit actions";
    const failuresByIp = new Map<string, number>();
    for (const item of failedLoginEvents) {
      if (item.ip) failuresByIp.set(item.ip, (failuresByIp.get(item.ip) ?? 0) + 1);
    }
    charts = [
      metricFromSeries("activity", "System activity", activityTrend),
      ...snapshotMetrics([
        { label: "IT administrators", value: adminCount, detail: "Assigned to the IT department" },
        { label: "Active IT admins", value: activeAdmins, detail: "Active administrator accounts" },
        { label: "Recorded actions", value: logs.length, detail: "Latest audit events loaded" },
        { label: "Failed sign-ins · 24h", value: failedLoginCount, detail: "Review repeated attempts" },
      ]),
    ];
    const socialLinks = await getSocialLinks();
    body = (
      <>
        <Card>
          <h2 className="font-semibold">Social media handles</h2>
          <p className="mt-1 text-sm text-slate-500">Add or remove the public handles shown in the site footer.</p>
          <div className="mt-4"><SocialLinksEditor initialLinks={socialLinks} /></div>
        </Card>
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Security signals · last 24 hours</h2><p className="mt-1 text-sm text-slate-500">Failed credential checks are logged without storing submitted email addresses or passwords. Repeated failures warrant review but do not alone prove malicious activity.</p></div><span className={`status-badge ${failedLoginCount > 0 ? "is-pending" : "is-good"}`}>{failedLoginCount} failed sign-ins</span></div>
          <ul className="mt-4 divide-y divide-slate-200/70 text-sm">
            {[...failuresByIp].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([ip, count]) => <li key={ip} className="flex items-center justify-between gap-3 py-3"><span className="font-mono">{ip}</span><span className={`status-badge ${count >= 5 ? "is-issue" : "is-neutral"}`}>{count} attempts{count >= 5 ? " · review" : ""}</span></li>)}
            {failuresByIp.size === 0 ? <li className="py-3 text-slate-500">No failed sign-ins with a recorded IP address in the last 24 hours.</li> : null}
          </ul>
        </Card>
        <Card>
          <AuditActivity rows={logs.slice(0, 60).map((row) => ({ id: row.id, action: row.action, entity: row.entity, entityId: row.entityId, ip: row.ip, createdAt: row.createdAt.toISOString() }))} />
        </Card>
        <Card><h2 className="font-semibold">Administrator accounts</h2><p className="mt-1 text-sm text-slate-500">Only the platform administrator can create or change department login credentials. IT can review security events but cannot manage other department accounts.</p><Link className="quiet-link mt-3 text-sm" href="/admin/departments">Manage department accounts</Link></Card>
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
    const recordTrend = dailyTrend(entries.map((entry) => entry.createdAt), 14, now);
    const openTrend = dailyTrend(entries.filter((entry) => (entry.data.status || "open") === "open").map((entry) => entry.createdAt), 14, now);
    points = recordTrend.map((point) => point.label);
    breakdown = Object.entries(entries.reduce<Record<string, number>>((counts, entry) => {
      const key = entry.data.status || "open";
      counts[key] = (counts[key] ?? 0) + 1;
      return counts;
    }, {})).map(([label, count]) => ({ label, count }));
    breakdownTitle = "Legal records by status";
    charts = [
      metricFromSeries("records", "Legal work", recordTrend),
      metricFromSeries("open", "Open records", openTrend),
      ...snapshotMetrics([
        { label: "Legal work records", value: legalLogs.length, detail: "Latest 100 records" },
        { label: "Open matters", value: entries.filter((entry) => (entry.data.status || "open") === "open").length, detail: "Records marked open" },
        { label: "Policy work", value: entries.filter((entry) => entry.data.category === "policy").length, detail: "Policies and policy reviews" },
        { label: "Compliance work", value: entries.filter((entry) => entry.data.category === "compliance").length, detail: "Compliance matters" },
      ]),
    ];
    body = (
      <>
        <LegalContentManager />
        <DepartmentActions department={department} />
        <Card>
          <div><h2 className="font-semibold">Legal work register</h2><p className="mt-1 text-sm text-slate-500">Policies, compliance reviews, and legal matters are recorded with the administrator and timestamp.</p></div>
          <div className="mt-4 space-y-3">
            {entries.map((entry) => <article key={entry.id} className="admin-pair p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{entry.data.title || "Legal work item"}</h3><StatusBadge value={entry.data.status || "open"} /></div><p className="mt-1 text-xs text-slate-500">{entry.data.category || "legal"} · {entry.author} · {entry.createdAt.toLocaleString()}</p><p className="mt-3 whitespace-pre-wrap text-sm">{entry.data.summary}</p></article>)}
            {entries.length === 0 ? <p className="py-5 text-sm text-slate-500">No legal work records have been entered yet.</p> : null}
          </div>
        </Card>
      </>
    );
  }

  const workspaces = DEPARTMENTS.filter((item) => canAccessDepartment(user.department, item.id));
  return (
    <OpsShell
      role={DEPARTMENT_NAMES[department]}
      name={user.name}
      sections={[
        { href: "#department-metrics", label: "Overview" },
        { href: "#department-analytics", label: "Analytics" },
        { href: "#department-insights", label: "Insights" },
        { href: "#department-inbox", label: "Inbox" },
        { href: "#department-records", label: "Workspace" },
        ...(department === "human-resources" ? [{ href: "/admin/listings", label: "All postings" }, { href: "#post-work", label: "Post work" }, { href: "#raccoon-guide", label: "Guide" }] : []),
        { href: `/api/reports/${department}?format=xlsx`, label: "Excel", download: true },
        { href: `/api/reports/${department}?format=pdf`, label: "PDF", download: true },
        ...workspaces.filter((item) => item.id !== department).map((item) => ({ href: `/admin/departments/${item.id}`, label: item.name })),
      ]}
    >
      <p className="fl-crumb"><AdminGoldBadge /> <span>{DEPARTMENT_NAMES[department]}</span> <AdminLink /></p>
      {department === "human-resources" ? <p><Link className="admin-action-button" href="/admin/listings">View all jobs and projects</Link></p> : null}
      {actionResult.updated ? <p className="admin-notice is-ok" role="status">Department action completed.</p> : null}
      {actionResult.error ? <p className="admin-notice is-bad" role="alert">{actionResult.error}</p> : null}
      <section id="department-metrics" aria-label={`${DEPARTMENT_NAMES[department]} analytics`} className="dashboard-group">
        <XAnalytics
          chartId="department-analytics"
          points={points}
          metrics={charts}
          panels={[{ title: breakdownTitle, rows: breakdown }]}
        />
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
    </OpsShell>
  );
}
