import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminEmpty, AdminFlash, ConfirmPost, StatusPill, shortDate } from "@/components/admin-ui";
import { oneParam, safeFlash } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { formatProjectMoney } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

function roleLabel(role: string) {
  if (role === "seeker") return "Talent";
  if (role === "employer") return "Business";
  if (role === "admin") return "Administrator";
  return role;
}

export default async function AdminUserPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ userId }, query] = await Promise.all([params, searchParams]);
  const confirm = oneParam(query.confirm);
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      seeker: { select: { headline: true, skills: true, verifiedAt: true } },
      employer: { select: { companyName: true, country: true, industry: true } },
      wallet: { select: { balance: true, currency: true } },
    },
  });
  if (!user) notFound();
  const [posted, accepted, payments, escrows, reviewsAbout, reviewsAuthored] = await Promise.all([
    prisma.project.findMany({ where: { employerId: user.id }, orderBy: { createdAt: "desc" }, take: 25, select: { id: true, title: true, status: true, createdAt: true } }),
    prisma.project.findMany({ where: { acceptedSeekerId: user.id }, orderBy: { createdAt: "desc" }, take: 25, select: { id: true, title: true, status: true, createdAt: true } }),
    prisma.payment.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 25, select: { id: true, status: true, amountMinor: true, currency: true, createdAt: true } }),
    prisma.projectEscrow.findMany({ where: { employerId: user.id }, orderBy: { createdAt: "desc" }, take: 25, select: { id: true, status: true, amountMinor: true, currency: true, createdAt: true, releaseSource: true } }),
    prisma.projectReview.findMany({
      where: { subjectId: user.id },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: { id: true, outcomeQuality: true, communication: true, reliability: true, comment: true, moderated: true, createdAt: true, author: { select: { name: true } } },
    }),
    prisma.review.findMany({
      where: { subjectId: user.id },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: { id: true, rating: true, body: true, status: true, createdAt: true },
    }),
  ]);
  const back = `/admin/users/${user.id}`;
  const suspended = user.status !== "active";

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <p><Link href="/admin/users">Users</Link></p>
        <h1>{user.name}</h1>
        <p>{user.email} · {roleLabel(user.role)} · <StatusPill tone={user.status === "active" ? "good" : user.status === "suspended" ? "pending" : "issue"}>{user.status}</StatusPill></p>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <section className="admin-panel">
        <h2>Profile</h2>
        <dl className="admin-facts">
          <div><dt>Id</dt><dd>{user.id}</dd></div>
          <div><dt>Joined</dt><dd>{shortDate(user.createdAt)}</dd></div>
          <div><dt>Verification record</dt><dd>{user.kycStatus}</dd></div>
          {user.employer ? <div><dt>Company</dt><dd>{user.employer.companyName} · {user.employer.country}</dd></div> : null}
          {user.seeker?.headline ? <div><dt>Headline</dt><dd>{user.seeker.headline}</dd></div> : null}
          {user.wallet ? <div><dt>Wallet</dt><dd>{formatProjectMoney(user.wallet.balance, user.wallet.currency)}</dd></div> : null}
          <div><dt>Manual note</dt><dd>{user.adminVerificationNote || "None"}</dd></div>
        </dl>
        {user.deletedAt ? <p className="admin-note">This account is already deleted.</p> : (
          <div className="admin-actions">
            {confirm === "status" ? (
              <ConfirmPost
                fields={{ action: "user-status", userId: user.id, status: suspended ? "active" : "suspended", returnTo: back }}
                consequence={suspended
                  ? "This reinstates the account. Verification and payments stay as they are."
                  : "This suspends the account and signs them out. They cannot sign in until the account is reinstated."}
                submitLabel={suspended ? "Reinstate account" : "Suspend account"}
                cancelHref={back}
              />
            ) : <Link className={confirm === "delete" ? "admin-quiet" : "admin-primary"} href={`${back}?confirm=status`}>{suspended ? "Reinstate" : "Suspend"}</Link>}
            {confirm === "delete" ? (
              <form action="/api/admin/control" method="post" className="admin-confirm">
                <input type="hidden" name="action" value="user-delete" />
                <input type="hidden" name="confirm" value="yes" />
                <input type="hidden" name="userId" value={user.id} />
                <input type="hidden" name="returnTo" value={back} />
                <p>This deletes the account. They cannot sign in. Payments and projects stay on record so the ledger remains traceable. The last platform administrator cannot be deleted. Type {user.email} to confirm.</p>
                <label>Email<input name="confirmEmail" required autoComplete="off" /></label>
                <div className="admin-confirm-actions">
                  <button type="submit">Delete account</button>
                  <Link href={back}>Cancel</Link>
                </div>
              </form>
            ) : <Link className="admin-quiet admin-danger" href={`${back}?confirm=delete`}>Delete</Link>}
          </div>
        )}
        {!user.deletedAt ? (
          <form action="/api/admin/control" method="post" className="admin-stack">
            <input type="hidden" name="action" value="user-note" />
            <input type="hidden" name="confirm" value="yes" />
            <input type="hidden" name="userId" value={user.id} />
            <input type="hidden" name="returnTo" value={back} />
            <label>Verify manually
              <textarea name="note" required minLength={3} maxLength={500} rows={3} defaultValue={user.adminVerificationNote ?? ""} />
            </label>
            <p className="admin-note">This saves an audited note on the account. It does not change verification status and does not create an outcome card. Award rules stay: a sample project, a CV, three points, and a paid Direct Connect.</p>
            <button type="submit" className="admin-quiet-button">Save note</button>
          </form>
        ) : null}
      </section>
      <section className="admin-panel">
        <h2>Projects</h2>
        {posted.length === 0 && accepted.length === 0 ? <AdminEmpty>No projects.</AdminEmpty> : (
          <ul className="admin-list">
            {posted.map((project) => <li key={project.id}>Posted · <Link href={`/admin/work/projects/${project.id}`}>{project.title}</Link> · <StatusPill tone={project.status === "completed" ? "good" : project.status === "cancelled" ? "issue" : "pending"}>{project.status.replaceAll("_", " ")}</StatusPill></li>)}
            {accepted.map((project) => <li key={`accepted-${project.id}`}>Accepted · <Link href={`/admin/work/projects/${project.id}`}>{project.title}</Link> · <StatusPill tone={project.status === "completed" ? "good" : project.status === "cancelled" ? "issue" : "pending"}>{project.status.replaceAll("_", " ")}</StatusPill></li>)}
          </ul>
        )}
      </section>
      <section className="admin-panel">
        <h2>Payments</h2>
        {payments.length === 0 && escrows.length === 0 ? <AdminEmpty>No payments.</AdminEmpty> : (
          <ul className="admin-list">
            {payments.map((row) => <li key={row.id}>Payment · <StatusPill tone={row.status === "succeeded" ? "good" : row.status === "failed" || row.status === "refunded" ? "issue" : "pending"}>{row.status}</StatusPill> · {formatProjectMoney(row.amountMinor, row.currency)} · {shortDate(row.createdAt)}</li>)}
            {escrows.map((row) => <li key={row.id}>Escrow · <StatusPill tone={row.status === "released" ? "good" : row.status === "failed" || row.status === "refunded" ? "issue" : "pending"}>{row.releaseSource === "administrator" && row.status === "released" ? "Released by an administrator" : row.status}</StatusPill> · {formatProjectMoney(row.amountMinor, row.currency)}</li>)}
          </ul>
        )}
      </section>
      <section className="admin-panel">
        <h2>Reviews</h2>
        {reviewsAbout.length === 0 && reviewsAuthored.length === 0 ? <AdminEmpty>No reviews.</AdminEmpty> : (
          <ul className="admin-list">
            {reviewsAbout.map((review) => (
              <li key={review.id}>
                From {review.author.name}: {review.outcomeQuality}/{review.communication}/{review.reliability}
                {review.moderated ? " · hidden from the public average" : ""}
                {review.comment ? ` · ${review.comment}` : ""}
              </li>
            ))}
            {reviewsAuthored.map((review) => <li key={review.id}>Profile review · {review.rating}/5 · {review.status} · {review.body}</li>)}
          </ul>
        )}
      </section>
    </div>
  );
}
