import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminFlash, ConfirmPost, StatusPill } from "@/components/admin-ui";
import { oneParam, safeFlash } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";

export const dynamic = "force-dynamic";

export default async function AdminCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ cardId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ cardId }, query] = await Promise.all([params, searchParams]);
  const card = await prisma.portfolioItem.findUnique({
    where: { id: cardId },
    include: { seeker: { select: { id: true, name: true } }, project: { select: { id: true, title: true } } },
  });
  if (!card) notFound();
  const back = `/admin/portfolio/${card.id}`;
  const confirm = oneParam(query.confirm);
  const skills = parseJson<string[]>(card.skills, []);

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <p><Link href="/admin/portfolio">Outcome cards</Link></p>
        <h1>{card.title}</h1>
        <p>
          <Link href={`/admin/users/${card.seeker.id}`}>{card.seeker.name}</Link>
          {" · "}
          {card.verificationRevoked ? <StatusPill tone="issue">Revoked</StatusPill> : <StatusPill tone="good">Public</StatusPill>}
        </p>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error))} />
      <section className="admin-panel">
        <h2>Card</h2>
        <p>Skills: {skills.join(", ") || "—"}</p>
        <p className="admin-note">Project: <Link href={`/admin/work/projects/${card.project.id}`}>{card.project.title}</Link></p>
        {card.verificationRevoked ? <p className="admin-note">This card is not public and does not count in the skill graph.</p> : <p><Link href={`/portfolio/${card.id}`}>Public card</Link></p>}
        {confirm === "revoke" ? (
          <ConfirmPost
            fields={{ action: "card-revoke", cardId: card.id, returnTo: back }}
            consequence="This revokes verification. The card leaves the public site and the skill graph stops counting it. The card is not deleted."
            submitLabel="Revoke verification"
            cancelHref={back}
          />
        ) : null}
        {confirm === "restore" ? (
          <ConfirmPost
            fields={{ action: "card-restore", cardId: card.id, returnTo: back }}
            consequence="This restores verification. The card becomes public again and the skill graph counts it."
            submitLabel="Restore verification"
            cancelHref={back}
          />
        ) : null}
        {confirm !== "revoke" && confirm !== "restore" ? (
          <p>{card.verificationRevoked ? <Link className="admin-quiet" href={`${back}?confirm=restore`}>Restore verification</Link> : <Link className="admin-quiet admin-danger" href={`${back}?confirm=revoke`}>Revoke verification</Link>}</p>
        ) : null}
      </section>
      <section className="admin-panel">
        <h2>Outcome summary</h2>
        <form action="/api/admin/control" method="post" className="admin-stack">
          <input type="hidden" name="action" value="card-outcome" />
          <input type="hidden" name="confirm" value="yes" />
          <input type="hidden" name="cardId" value={card.id} />
          <input type="hidden" name="returnTo" value={back} />
          <label>Summary
            <textarea name="outcomeSummary" required maxLength={280} rows={4} defaultValue={card.outcomeSummary} />
          </label>
          <p className="admin-note">This replaces only the outcome summary. Skills, payment, and verification stay as they are.</p>
          <button type="submit" className={confirm === "revoke" || confirm === "restore" ? "admin-quiet-button" : undefined}>Save outcome summary</button>
        </form>
      </section>
    </div>
  );
}
