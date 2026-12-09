import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { AdminGoldBadge } from "@/components/verified-badge";
import { DepartmentAiInsight } from "@/components/department-ai-insight";
import { DepartmentActions } from "@/components/department-actions";
import { DepartmentInbox } from "@/components/department-inbox";
import { HrEmployerOnboarding } from "@/components/hr-employer-onboarding";
import { Card } from "@/components/ui";
import { currentUser, isPlatformAdmin, requireDepartmentPermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canAccessDepartment, DEPARTMENTS, isDepartmentId, type DepartmentId } from "@/lib/department-types";
import { DirectConnectFeeSettings } from "@/components/direct-connect-fee-settings";
import { OfferSwitches } from "@/components/offer-switches";
import { SubscriptionSettings } from "@/components/subscription-settings";
import { SocialLinksEditor } from "@/components/social-links-editor";
import { GuideEditor } from "@/components/guide-editor";
import { HomepageFeedbackEditor } from "@/components/homepage-feedback-editor";
import { PathwaySettingsForm } from "@/components/pathway-settings-form";
import { getPathwaySettings } from "@/lib/pathways-store";
import { FeedbackReview } from "@/components/feedback-review";
import { getDirectConnectOffer } from "@/lib/direct-connect-fee";
import { readOffer } from "@/lib/promo";
import { getSubscriptionProgram } from "@/lib/subscription-store";
import { getHomepageFeedback } from "@/lib/homepage-feedback-store";
import { pendingFeedback } from "@/lib/platform-feedback";
import { getSocialLinks } from "@/lib/social";
import { getGuidePairs } from "@/lib/guide-store";
import { HeroPhotoManager } from "@/components/hero-photo-manager";
import { readHeroLibrary } from "@/lib/hero-photo-store";
import { SettingsMenu } from "@/components/settings-menu";
import { XAnalytics } from "@/components/x-analytics";
import { OpsShell } from "@/components/ops-shell";
import { FinanceDashboard } from "@/components/ops-finance";
import { AccountsDashboard } from "@/components/ops-accounts";
import { ItDashboard } from "@/components/ops-it";
import { LegalDashboard } from "@/components/ops-legal";
import { oneParam } from "@/lib/admin-control";
import { TREND_YEAR_DAYS, dailyTrend, metricFromSeries, trendWindowStart, type XMetric } from "@/lib/x-analytics";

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
  const board = { name: isPlatformAdmin(user) ? "CTO" : user.name, viewerDepartment: user.department, query };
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
  const since = trendWindowStart(TREND_YEAR_DAYS, now);

  if (department === "human-resources") {
    const [users, employers, documents, roleRows, kycRows, newUsers, directConnect, subscription, blackNovember, christmas, january, socialLinks, guidePairs, heroLibrary, feedbackPosts, waitingFeedback, pathways] = await Promise.all([
      prisma.user.findMany({
        where: { deletedAt: null, role: { in: ["seeker", "employer"] } },
        select: {
          id: true, accountCode: true, name: true, email: true, role: true, status: true, kycStatus: true, createdAt: true,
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
      getDirectConnectOffer(),
      getSubscriptionProgram(),
      readOffer("black-november"),
      readOffer("christmas"),
      readOffer("january"),
      getSocialLinks(),
      getGuidePairs(),
      readHeroLibrary(),
      getHomepageFeedback(),
      pendingFeedback(),
      getPathwaySettings(),
    ]);
    const accountTrend = dailyTrend(newUsers.map((item) => item.createdAt), TREND_YEAR_DAYS, now);
    const seekerTrend = dailyTrend(newUsers.filter((item) => item.role === "seeker").map((item) => item.createdAt), TREND_YEAR_DAYS, now);
    const employerTrend = dailyTrend(newUsers.filter((item) => item.role === "employer").map((item) => item.createdAt), TREND_YEAR_DAYS, now);
    points = accountTrend.map((point) => point.label);
    breakdown = roleRows.map((row) => ({ label: row.role, count: row._count }));
    breakdownTitle = "Accounts by role";
    charts = [
      metricFromSeries("new-accounts", "New accounts", accountTrend),
      metricFromSeries("new-seekers", "New seekers", seekerTrend),
      metricFromSeries("new-employers", "New employers", employerTrend),
      ...snapshotMetrics([
        { label: "Job seekers", value: roleRows.find((row) => row.role === "seeker")?._count ?? 0, detail: "Accounts" },
        { label: "Employers", value: roleRows.find((row) => row.role === "employer")?._count ?? 0, detail: "Accounts" },
        { label: "Unchecked", value: kycRows.find((row) => row.kycStatus === "pending")?._count ?? 0, detail: "Pending review" },
        { label: "CVs on file", value: users.filter((item) => item.seeker?.resumePath).length, detail: "Latest 100" },
      ]),
    ];
    body = (
      <>
        <Card id="accounts">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="font-semibold">Accounts</h2></div>
            <span className="text-xs text-slate-500">Latest 100</span>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-500"><tr><th className="py-3 pr-4">Account</th><th className="pr-4">Role</th><th className="pr-4">Identity review</th><th className="pr-4">Status</th><th className="pr-4">CV</th><th className="text-right">Action</th></tr></thead>
              <tbody>
                {users.map((account) => (
                  <tr key={account.id}>
                    <td className="py-3 pr-4"><span className="block font-medium">{account.name}</span><span className="text-xs text-slate-500">{account.email}</span>{account.accountCode ? <span className="account-id">Account ID {account.accountCode}</span> : null}</td>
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
                {users.length === 0 ? <tr><td colSpan={6} className="py-5 text-slate-500">No accounts yet.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </Card>
        <Card id="kyc">
          <h2 className="font-semibold">Identity files</h2>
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
            {documents.length === 0 ? <p className="py-3 text-sm text-slate-500">No pending files.</p> : null}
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
        <section id="hr-settings" className="hr-settings" aria-label="Human Resources settings">
          <h2 className="dashboard-group-title">Settings</h2>
          <Card id="homepage-photos">
            <h2 className="font-semibold">Homepage photos</h2>
            <HeroPhotoManager initialSlides={heroLibrary.slides} initialHidden={heroLibrary.hidden} />
          </Card>
          <Card id="pathways">
            <h2 className="font-semibold">Students, teams, and first jobs</h2>
            <div className="mt-4"><PathwaySettingsForm settings={pathways} returnTo="/admin/departments/human-resources" /></div>
          </Card>
          <Card id="homepage-feedback">
            <h2 className="font-semibold">Homepage feedback</h2>
            <div className="mt-4 grid gap-4">
              <FeedbackReview initial={waitingFeedback.map((post) => ({ id: post.id, name: post.user.name, role: post.role, stars: post.stars, quote: post.quote }))} />
              <HomepageFeedbackEditor initial={feedbackPosts} />
            </div>
          </Card>
          <Card id="raccoon-guide">
            <h2 className="font-semibold">Raccoon guide</h2>
            <div className="mt-4"><GuideEditor initial={guidePairs} /></div>
          </Card>
          <Card id="social">
            <h2 className="font-semibold">Social media handles</h2>
            <div className="mt-4"><SocialLinksEditor initialLinks={socialLinks} /></div>
          </Card>
          <SubscriptionSettings initial={subscription} />
          <DirectConnectFeeSettings initialFeeMinor={directConnect.baseFeeMinor} initialEnabled={directConnect.enabled} />
          <OfferSwitches initial={[
            { id: "black-november", title: blackNovember.title, enabled: blackNovember.enabled },
            { id: "christmas", title: christmas.title, enabled: christmas.enabled },
            { id: "january", title: january.title, enabled: january.enabled },
          ]} />
        </section>
      </>
    );
  } else {
    notFound();
  }

  const workspaces = DEPARTMENTS.filter((item) => canAccessDepartment(user.department, item.id));
  return (
    <OpsShell
      role={DEPARTMENT_NAMES[department]}
      name={isPlatformAdmin(user) ? "CTO" : user.name}
      sections={[
        { href: "#department-records", label: "Workspace" },
        { href: "#department-inbox", label: "Inbox" },
        { href: "#department-metrics", label: "Analytics" },
        { href: "#department-insights", label: "Insights" },
        ...(department === "human-resources" ? [{ href: "/admin/listings", label: "All postings" }, { href: "#post-work", label: "Post work" }, { href: "#raccoon-guide", label: "Guide" }] : []),
        { href: "#excel", label: "Excel", excel: department },
        { href: `/api/reports/${department}?format=pdf`, label: "PDF", download: true },
        ...workspaces.filter((item) => item.id !== department).map((item) => ({ href: `/admin/departments/${item.id}`, label: item.name })),
      ]}
    >
      <p className="fl-crumb"><AdminGoldBadge /> <span>{DEPARTMENT_NAMES[department]}</span> <AdminLink /></p>
      {department === "human-resources" ? (
        <SettingsMenu
          label="Settings"
          links={[
            ["#accounts", "Accounts"],
            ["#kyc", "Identity files"],
            ["#post-work", "Post work"],
            ["#hr-settings", "Settings"],
            ["#subscription", "Subscription"],
            ["#direct-connect", "Direct Connect"],
            ["#offers", "Offers"],
            ["#homepage-photos", "Homepage photos"],
            ["#pathways", "Students and teams"],
            ["#homepage-feedback", "Feedback"],
            ["#raccoon-guide", "Guide"],
            ["#social", "Social profiles"],
          ]}
        />
      ) : null}
      {actionResult.updated ? <p className="admin-notice is-ok" role="status">Saved.</p> : null}
      {actionResult.error ? <p className="admin-notice is-bad" role="alert">{actionResult.error}</p> : null}
      <section id="department-records" className="dashboard-group" aria-label={`${DEPARTMENT_NAMES[department]} workspace tools`}>
        <h2 className="dashboard-group-title">Workspace</h2>
        {body}
      </section>
      <section id="department-inbox" className="dashboard-group" aria-label={`${DEPARTMENT_NAMES[department]} inbox`}>
        <h2 className="dashboard-group-title">Inbox</h2>
        <DepartmentInbox department={department} />
      </section>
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
    </OpsShell>
  );
}
