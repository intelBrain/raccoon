import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminEmpty, AdminFlash, ConfirmPost, StatusPill, shortDate } from "@/components/admin-ui";
import { formatProjectMoney, milestoneStatusLabel } from "@/lib/project-loop";
import { oneParam, safeFlash } from "@/lib/admin-control";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminDisputePage({
  params,
  searchParams,
}: {
  params: Promise<{ disputeId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ disputeId }, query] = await Promise.all([params, searchParams]);
  const confirm = oneParam(query.confirm);
  const dispute = await prisma.dispute.findUnique({
    where: { id: disputeId },
    include: {
      openedBy: { select: { id: true, name: true, email: true } },
      resolvedBy: { select: { name: true } },
      project: {
        include: {
          employer: { select: { id: true, name: true } },
          acceptedSeeker: { select: { id: true, name: true } },
          escrow: true,
          messages: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } },
          files: { orderBy: { createdAt: "asc" }, select: { id: true, filename: true, createdAt: true } },
          milestones: { orderBy: { position: "asc" }, select: { id: true, title: true, status: true } },
          reviews: {
            orderBy: { createdAt: "asc" },
            select: { id: true, comment: true, moderated: true, outcomeQuality: true, communication: true, reliability: true, author: { select: { name: true } } },
          },
        },
      },
    },
  });
  if (!dispute) notFound();
  const back = `/admin/disputes/${dispute.id}`;
  const project = dispute.project;
  const both = project.employerCompletedAt !== null && project.seekerCompletedAt !== null;
  const draftAmount = oneParam(query.partialAmountMinor);
  const draftCurrency = oneParam(query.partialCurrency).toUpperCase();
  const alsoRelease = oneParam(query.alsoRelease) === "yes";

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <p><Link href="/admin/disputes">Disputes</Link></p>
        <h1>{project.title}</h1>
        <p><StatusPill tone={dispute.status === "open" ? "pending" : "good"}>{dispute.status}</StatusPill> · opened by <Link href={`/admin/users/${dispute.openedBy.id}`}>{dispute.openedBy.name}</Link> · {shortDate(dispute.createdAt)}</p>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <section className="admin-panel">
        <h2>Dispute</h2>
        <p>{dispute.reason}</p>
        <p className="admin-note">
          Business: <Link href={`/admin/users/${project.employer.id}`}>{project.employer.name}</Link>
          {project.acceptedSeeker ? <> · Talent: <Link href={`/admin/users/${project.acceptedSeeker.id}`}>{project.acceptedSeeker.name}</Link></> : null}
          {project.escrow ? <> · Escrow {formatProjectMoney(project.escrow.amountMinor, project.escrow.currency)} · {project.escrow.releaseSource === "administrator" && project.escrow.status === "released" ? "Released by an administrator" : project.escrow.status}</> : " · No escrow"}
        </p>
        {dispute.resolution ? <p className="admin-note">Resolution: {dispute.resolution}{dispute.partialAmountMinor ? ` · ${dispute.partialAmountMinor} ${dispute.partialCurrency} minor units` : ""}{dispute.resolvedBy ? ` · ${dispute.resolvedBy.name}` : ""}</p> : null}
      </section>
      <section className="admin-panel">
        <h2>Messages</h2>
        {project.messages.length === 0 ? <AdminEmpty>No messages.</AdminEmpty> : (
          <ul className="admin-list">
            {project.messages.map((message) => <li key={message.id}><strong>{message.author.name}</strong> · {shortDate(message.createdAt)}<br />{message.body}</li>)}
          </ul>
        )}
      </section>
      <section className="admin-panel">
        <h2>Files</h2>
        {project.files.length === 0 ? <AdminEmpty>No files.</AdminEmpty> : (
          <ul className="admin-list">{project.files.map((file) => <li key={file.id}>{file.filename}</li>)}</ul>
        )}
      </section>
      <section className="admin-panel">
        <h2>Milestones</h2>
        {project.milestones.length === 0 ? <AdminEmpty>No milestones.</AdminEmpty> : (
          <ul className="admin-list">{project.milestones.map((milestone) => <li key={milestone.id}>{milestone.title} · <StatusPill tone={milestone.status === "done" ? "good" : milestone.status === "active" ? "pending" : "neutral"}>{milestoneStatusLabel(milestone.status)}</StatusPill></li>)}</ul>
        )}
      </section>
      <section className="admin-panel">
        <h2>Reviews</h2>
        {project.reviews.length === 0 ? <AdminEmpty>No reviews on this project.</AdminEmpty> : (
          <ul className="admin-list">
            {project.reviews.map((review) => (
              <li key={review.id}>
                {review.author.name}: {review.outcomeQuality}/{review.communication}/{review.reliability}
                {review.comment ? ` · ${review.comment}` : ""}
                {review.moderated ? " · hidden from the public average" : ""}
                {confirm === `hide-${review.id}` ? (
                  <ConfirmPost
                    fields={{ action: "review-hide", reviewId: review.id, returnTo: back }}
                    consequence="This hides the review from the public average. The review is not deleted."
                    submitLabel="Hide review"
                    cancelHref={back}
                  />
                ) : review.moderated && confirm === `show-${review.id}` ? (
                  <ConfirmPost
                    fields={{ action: "review-restore", reviewId: review.id, returnTo: back }}
                    consequence="This puts the review back in the public average."
                    submitLabel="Show review"
                    cancelHref={back}
                  />
                ) : (
                  <p>{review.moderated ? <Link className="admin-quiet" href={`${back}?confirm=show-${review.id}`}>Show in the average</Link> : <Link className="admin-quiet" href={`${back}?confirm=hide-${review.id}`}>Hide from the average</Link>}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {dispute.status === "open" ? (
        <section className="admin-panel">
          <h2>Resolve</h2>
          {!both ? <p className="admin-note">Release is available only after both sides mark the project complete. Refund, partial settlement, and close do not require those marks.</p> : null}
          {confirm === "release" && both && project.escrow ? (
            <ConfirmPost
              fields={{ action: "dispute-resolve", resolution: "release", disputeId: dispute.id, returnTo: back }}
              consequence="This releases the escrow because both sides marked the project complete. The record will say Released by an administrator, not Confirmed by Paystack. An outcome card is created."
              submitLabel="Release and resolve"
              cancelHref={back}
            />
          ) : null}
          {confirm === "refund" && project.escrow ? (
            <ConfirmPost
              fields={{ action: "dispute-resolve", resolution: "refund", disputeId: dispute.id, returnTo: back }}
              consequence="This records the escrow as refunded. The provider is not contacted, the talent is not marked paid, and no outcome card is created."
              submitLabel="Refund and resolve"
              cancelHref={back}
            />
          ) : null}
          {confirm === "close" ? (
            <ConfirmPost
              fields={{ action: "dispute-resolve", resolution: "close", disputeId: dispute.id, returnTo: back }}
              consequence="This closes the dispute. No money is moved and no outcome card is created."
              submitLabel="Close dispute"
              cancelHref={back}
            />
          ) : null}
          {confirm === "partial" && draftAmount && draftCurrency ? (
            <ConfirmPost
              fields={{
                action: "dispute-resolve",
                resolution: "partial",
                disputeId: dispute.id,
                partialAmountMinor: draftAmount,
                partialCurrency: draftCurrency,
                ...(alsoRelease ? { alsoRelease: "yes" } : {}),
                returnTo: back,
              }}
              consequence={alsoRelease
                ? `This stores a partial settlement of ${draftAmount} ${draftCurrency} minor units and also releases escrow if both sides have marked the project complete. A card is created only when that release succeeds. No exchange rate is applied.`
                : `This stores a partial settlement of ${draftAmount} ${draftCurrency} minor units. Escrow is not released and no outcome card is created. No exchange rate is applied.`}
              submitLabel="Save partial settlement"
              cancelHref={back}
            />
          ) : (
            <form className="admin-filters" method="get">
              <input type="hidden" name="confirm" value="partial" />
              <label>Minor units<input name="partialAmountMinor" required inputMode="numeric" defaultValue={draftAmount} /></label>
              <label>Currency<input name="partialCurrency" required maxLength={3} defaultValue={draftCurrency} placeholder="USD" /></label>
              <label className="admin-check"><input type="checkbox" name="alsoRelease" value="yes" defaultChecked={alsoRelease} /> Also release escrow</label>
              <button type="submit" className="admin-quiet-button">Review partial settlement</button>
            </form>
          )}
          {confirm !== "release" && confirm !== "refund" && confirm !== "close" && !(confirm === "partial" && draftAmount && draftCurrency) ? (
            <div className="admin-actions">
              {both && project.escrow && project.escrow.status !== "released" && project.escrow.status !== "refunded" ? <Link className="admin-primary" href={`${back}?confirm=release`}>Release</Link> : null}
              {project.escrow && project.escrow.status !== "refunded" ? <Link className="admin-quiet" href={`${back}?confirm=refund`}>Refund</Link> : null}
              <Link className={both && project.escrow && project.escrow.status !== "released" && project.escrow.status !== "refunded" ? "admin-quiet" : "admin-primary"} href={`${back}?confirm=close`}>Close</Link>
            </div>
          ) : null}
          <p className="admin-note">A partial amount is stored as entered. It does not create an outcome card unless you also choose release, and release still requires both completion marks.</p>
        </section>
      ) : null}
    </div>
  );
}
