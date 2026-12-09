import type { Prisma } from "@prisma/client";
import { ensureAccountCodes } from "../account-id.ts";
import { prisma } from "../db.ts";
import { canAccessDepartment, isDepartmentId, type DepartmentId } from "../department-types.ts";
import { ownedKycDocuments } from "../kyc-owner.ts";
import { parseJson } from "../json.ts";
import { COMPANY_LETTERHEAD, partyLetterhead, reportTitle } from "./letterhead.ts";
import type { Report } from "./render";

type User = { id: string; role: string; department: string | null };
type Sheet = Report["sheets"][number];
type Tx = Prisma.TransactionClient;
const chronological = [{ createdAt: "asc" }, { id: "asc" }] satisfies Prisma.ApplicationOrderByWithRelationInput[];
const people = { deletedAt: null, role: { in: ["employer", "seeker"] } };

function sheet(name: string, columns: string[], rows: Sheet["rows"]): Sheet {
  return { name, columns, rows };
}

function statusCounts(name: string, column: string, values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return sheet(name, [column, "Records"], [...counts].sort(([a], [b]) => a.localeCompare(b)));
}

// Only export explicitly named, short structured metadata fields; never return
// the audit payload itself (it may contain private content or contact details).
function field(metadata: string, key: string, maxLength = 200): string | null {
  const data = parseJson<Record<string, unknown> | null>(metadata, null);
  const value = data?.[key];
  return typeof value === "string" ? value.slice(0, maxLength) : null;
}

async function payments(tx: Tx, userId?: string): Promise<Sheet[]> {
  const records = await tx.payment.findMany({
    where: userId === undefined ? {} : { userId },
    select: { id: true, provider: true, method: true, currency: true, amountMinor: true, status: true, reviewStatus: true, createdAt: true, user: { select: { accountCode: true } } },
    orderBy: chronological,
  });
  // Pending, failed, and refunded records represent different things. Do not
  // sum attempts across statuses or call the result receipts or net revenue.
  const totals = new Map<string, { currency: string; status: string; count: number; amount: number }>();
  for (const r of records) {
    const key = JSON.stringify([r.currency, r.status]);
    const total = totals.get(key) ?? { currency: r.currency, status: r.status, count: 0, amount: 0 };
    total.count++;
    total.amount += r.amountMinor;
    totals.set(key, total);
  }
  return [
    sheet("Payments by status", ["Currency", "Payment status", "Attempts", "Sum of recorded amounts (minor units)"],
      [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency) || a.status.localeCompare(b.status)).map(r => [r.currency, r.status, r.count, r.amount])),
    sheet("Payment ledger", ["Payment ID", "Account ID", "Created", "Provider", "Method", "Payment status", "Review flag", "Currency", "Amount (minor units)"],
      records.map(r => [r.id, r.user.accountCode, r.createdAt, r.provider, r.method, r.status, r.reviewStatus, r.currency, r.amountMinor])),
  ];
}

async function accountDirectory(tx: Tx) {
  const records = await tx.user.findMany({
    where: people, select: { accountCode: true, role: true, status: true, kycStatus: true, createdAt: true }, orderBy: chronological,
  });
  return sheet("Account directory", ["Account ID", "Role", "Account status", "Identity review", "Created"],
    records.map(r => [r.accountCode, r.role, r.status, r.kycStatus, r.createdAt]));
}

async function documents(tx: Tx, where: Prisma.KycDocumentWhereInput) {
  const records = await tx.kycDocument.findMany({
    where, orderBy: chronological,
    select: { id: true, kind: true, status: true, createdAt: true, owner: { select: { accountCode: true } }, employer: { select: { user: { select: { accountCode: true } } } } },
  });
  return sheet("Document reviews", ["Record ID", "Owner account ID", "Document kind", "Review status", "Submitted"],
    records.map(r => [r.id, r.owner?.accountCode ?? r.employer?.user.accountCode ?? null, r.kind, r.status, r.createdAt]));
}

async function departmentSheets(tx: Tx, department: DepartmentId, now: Date): Promise<Sheet[]> {
  const inbox = await tx.departmentInboxMessage.groupBy({
    by: ["department"], where: { department }, _count: { _all: true, readAt: true },
  });
  const total = inbox[0]?._count._all ?? 0;
  const read = inbox[0]?._count.readAt ?? 0;
  const mailbox = sheet("Department inbox", ["Department", "Messages", "Read", "Unread"], [[department, total, read, total - read]]);
  if (department === "finance" || department === "accounting") {
    const ledger = await payments(tx);
    if (department === "accounting") {
      const groups = await tx.payment.groupBy({
        by: ["currency", "reviewStatus", "status"], _count: true, _sum: { amountMinor: true },
        orderBy: [{ currency: "asc" }, { reviewStatus: "asc" }, { status: "asc" }],
      });
      ledger.push(sheet("Reconciliation", ["Currency", "Review flag", "Payment status", "Attempts", "Sum of recorded amounts (minor units)"],
        groups.map(r => [r.currency, r.reviewStatus, r.status, r._count, r._sum.amountMinor])));
    } else {
      const groups = await tx.payment.groupBy({
        where: { status: "succeeded" }, by: ["currency", "provider", "method"], _count: true, _sum: { amountMinor: true },
        orderBy: [{ currency: "asc" }, { provider: "asc" }, { method: "asc" }],
      });
      ledger.push(sheet("Successful payment channels", ["Currency", "Provider", "Method", "Currently succeeded payments", "Currently succeeded amount (minor units)"],
        groups.map(r => [r.currency, r.provider, r.method, r._count, r._sum.amountMinor])));
    }
    return [...ledger, await accountDirectory(tx), mailbox];
  }
  if (department === "human-resources") {
    const actions = await tx.auditLog.findMany({
      where: { action: { in: ["hr.user.status", "hr.seeker.kyc.verified", "hr.seeker.kyc.rejected", "hr.kyc.approved", "hr.kyc.rejected", "hr.job.created_for_employer", "hr.employer.created", "hr.employer.invited"] } },
      select: { createdAt: true, action: true, entity: true, entityId: true, metadata: true }, orderBy: chronological,
    });
    const invites = await tx.employerInvite.findMany({ select: { id: true, companyName: true, createdAt: true, expiresAt: true, consumedAt: true }, orderBy: chronological });
    return [
      await accountDirectory(tx),
      await documents(tx, { OR: [{ owner: people }, { ownerUserId: null, employer: { user: people } }] }),
      sheet("HR decisions", ["Date", "Action", "Entity", "Record ID", "Account status decision", "Resulting identity status"],
        actions.map(r => [r.createdAt, r.action, r.entity, r.entityId, r.action === "hr.user.status" ? field(r.metadata, "status") : null,
          field(r.metadata, "accountKycStatus") ?? (r.action.startsWith("hr.seeker.kyc.") ? field(r.metadata, "status") : null)])),
      sheet("Employer invitations", ["Invitation ID", "Company", "Created", "Expires", "Accepted", "Status"],
        invites.map(r => [r.id, r.companyName, r.createdAt, r.expiresAt, r.consumedAt, r.consumedAt ? "accepted" : r.expiresAt <= now ? "expired" : "pending"])),
      mailbox,
    ];
  }
  if (department === "legal") {
    const matters = await tx.auditLog.findMany({
      where: { entity: "LegalWork" }, orderBy: chronological,
      select: { id: true, action: true, createdAt: true, metadata: true },
    });
    const publications = await tx.auditLog.findMany({
      where: { action: { in: ["legal.content.published", "legal.content.reverted", "legal.faqs.published"] } },
      select: { createdAt: true, action: true, entityId: true, metadata: true }, orderBy: chronological,
    });
    return [
      sheet("Legal work register", ["Record ID", "Recorded", "Action", "Title", "Category", "Recorded status"],
        matters.map(r => [r.id, r.createdAt, r.action, field(r.metadata, "title"), field(r.metadata, "category"), field(r.metadata, "status")])),
      sheet("Publication history", ["Recorded", "Action", "Record ID", "Document slug", "Effective date"],
        publications.map(r => [r.createdAt, r.action, r.entityId, field(r.metadata, "slug"), field(r.metadata, "effectiveDate")])),
      mailbox,
    ];
  }
  const events = await tx.auditLog.findMany({
    orderBy: chronological, select: { id: true, createdAt: true, action: true, entity: true },
  });
  const admins = await tx.user.findMany({
    where: { role: "admin", department: "it", deletedAt: null }, orderBy: chronological, select: { accountCode: true, status: true, createdAt: true },
  });
  const since = new Date(now.getTime() - 24 * 3600_000);
  return [
    sheet("Sign-in monitoring", ["Window start", "Window end", "Failed sign-in events"], [[since, now, events.filter(r => r.createdAt >= since && r.createdAt <= now && r.action === "auth.login.failed").length]]),
    statusCounts("Audit action counts", "Action", events.map(r => r.action)),
    sheet("Audit timeline", ["Event ID", "Recorded", "Action", "Entity type"], events.map(r => [r.id, r.createdAt, r.action, r.entity])),
    sheet("IT administrators", ["Account ID", "Status", "Created"], admins.map(r => [r.accountCode, r.status, r.createdAt])),
    mailbox,
  ];
}

async function personalSheets(tx: Tx, user: User): Promise<Sheet[]> {
  const hiring = user.role === "employer";
  const ownJobs = { employerId: user.id, deletedAt: null };
  const apps = await tx.application.findMany({
    where: hiring ? { job: ownJobs } : { seekerId: user.id }, orderBy: chronological,
    select: { id: true, stage: true, createdAt: true, updatedAt: true, job: { select: { id: true, title: true, status: true } },
      recruitmentTasks: { orderBy: chronological, select: { id: true, title: true, kind: true, status: true, score: true, dueAt: true, signedAt: true, updatedAt: true } } },
  });
  const sheets: Sheet[] = [
    statusCounts("Application pipeline", "Current stage", apps.map(r => r.stage)),
    sheet("Applications", ["Application ID", "Job ID", "Role", "Job status", "Application stage", "Applied", "Updated"],
      apps.map(r => [r.id, r.job.id, r.job.title, r.job.status, r.stage, r.createdAt, r.updatedAt])),
    sheet("Recruitment steps", ["Application ID", "Role", "Task ID", "Kind", "Title", "Status", "Score", "Due", "Signed", "Updated"],
      apps.flatMap(r => r.recruitmentTasks.map(t => [r.id, r.job.title, t.id, t.kind, t.title, t.status, t.score, t.dueAt, t.signedAt, t.updatedAt]))),
  ];
  if (hiring) {
    const jobs = await tx.job.findMany({ where: ownJobs, orderBy: chronological,
      select: { id: true, title: true, status: true, views: true, createdAt: true, salaryMin: true, salaryMax: true, currency: true, _count: { select: { applications: true } } } });
    sheets.unshift(sheet("Job performance", ["Job ID", "Role", "Status", "Views", "Applications", "Created", "Salary currency", "Salary minimum (major units)", "Salary maximum (major units)"],
      jobs.map(r => [r.id, r.title, r.status, r.views, r._count.applications, r.createdAt, r.currency, r.salaryMin, r.salaryMax])));
  } else {
    const connections = await tx.connection.findMany({
      where: { seekerId: user.id }, orderBy: chronological,
      select: { id: true, job: { select: { title: true } }, status: true, feeMinor: true, currency: true, createdAt: true, paidAt: true, hiredAt: true },
    });
    sheets.push(sheet("Direct Connect cases", ["Case ID", "Role", "Status", "Quoted fee (minor units)", "Currency", "Created", "Paid", "Hired"],
      connections.map(r => [r.id, r.job?.title ?? null, r.status, r.feeMinor, r.currency, r.createdAt, r.paidAt, r.hiredAt])));
    const wallet = await tx.wallet.findUnique({ where: { userId: user.id }, select: { balance: true, currency: true } });
    sheets.push(sheet("Wallet", ["Currency", "Available balance (minor units)"], wallet ? [[wallet.currency, wallet.balance]] : []));
  }
  sheets.push(...await payments(tx, user.id), await documents(tx, ownedKycDocuments(user)));
  return sheets;
}

export async function workspaceReport(scope: string, user: User, generatedAt: Date): Promise<Report> {
  await ensureAccountCodes(prisma);
  if (scope === "employer" || scope === "seeker") {
    if (!user.id || user.role !== scope) throw new Error("Forbidden");
    const { sheets, letterhead } = await prisma.$transaction(async (tx) => {
      const profile = await tx.user.findUnique({
        where: { id: user.id },
        select: { name: true, employer: { select: { companyName: true } } },
      });
      const name = user.role === "employer" ? profile?.employer?.companyName || profile?.name : profile?.name;
      return { sheets: await personalSheets(tx, user), letterhead: partyLetterhead(name || (user.role === "employer" ? "Business" : "Talent")) };
    }, { isolationLevel: "Serializable", timeout: 60_000 });
    return { title: reportTitle(scope), generatedAt, letterhead, sheets };
  }
  if (!isDepartmentId(scope) || user.role !== "admin" || !canAccessDepartment(user.department, scope)) throw new Error("Forbidden");
  const sheets = await prisma.$transaction(tx => departmentSheets(tx, scope, generatedAt), { isolationLevel: "Serializable", timeout: 60_000 });
  return { title: reportTitle(scope), generatedAt, letterhead: COMPANY_LETTERHEAD, sheets };
}
