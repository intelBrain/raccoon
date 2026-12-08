import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CopyOutcomeLink } from "@/components/copy-outcome-link";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { getPathwaySettings } from "@/lib/pathways-store";
import { Badge } from "@/components/ui";
import { VerifiedBadge } from "@/components/verified-badge";
import { publishedOutcome, savedTimeZone, VERIFIED_BADGE } from "@/lib/project-loop";
import { LocalizedTimestamp } from "@/components/localized-timestamp";

export const dynamic = "force-dynamic";

export default async function OutcomeReadyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [item, user] = await Promise.all([
    prisma.portfolioItem.findUnique({
      where: { id },
      select: {
        id: true,
        seekerId: true,
        title: true,
        skills: true,
        outcomeSummary: true,
        deliverablesSummary: true,
        verificationRevoked: true,
        teamLabel: true,
        completedAt: true,
        project: { select: { slug: true, employerId: true } },
        seeker: { select: { seeker: { select: { careerStage: true, publicProfile: true } } } },
      },
    }),
    currentUser(),
  ]);
  if (!item || item.verificationRevoked) notFound();
  if (!user) redirect(`/portfolio/${item.id}`);
  const credit = user.id === item.seekerId
    ? null
    : await prisma.teamOutcomeCredit.findUnique({
        where: { portfolioItemId_seekerId: { portfolioItemId: item.id, seekerId: user.id } },
        select: { id: true },
      });
  const isTalent = user.id === item.seekerId || Boolean(credit);
  const isEmployer = user.id === item.project?.employerId;
  if (!isTalent && !isEmployer) redirect(`/portfolio/${item.id}`);

  const [own, credited, pathways] = await Promise.all([
    prisma.portfolioItem.count({ where: { seekerId: user.id, verificationRevoked: false } }),
    prisma.teamOutcomeCredit.count({
      where: { seekerId: user.id, portfolioItem: { verificationRevoked: false, NOT: { seekerId: user.id } } },
    }),
    getPathwaySettings(),
  ]);
  const first = isTalent && own + credited === 1;
  const stage = item.seeker.seeker?.careerStage ?? "professional";
  const showJobs = isTalent && pathways.firstJobs && (stage === "student" || stage === "early-career");
  const skills = parseJson<string[]>(item.skills, []);
  const outcome = publishedOutcome(item.outcomeSummary, item.deliverablesSummary);
  const zone = savedTimeZone(user.attributes);

  return (
    <div className="delivery-moment">
      <header className="grid gap-3">
        <p className="eyebrow-label">{first ? "First verified delivery" : "Verified delivery"}</p>
        <h1>{first ? "Your first Outcome Card" : isTalent ? "Your Outcome Card" : "Outcome Card"}</h1>
        <p className="max-w-xl text-sm leading-6 text-[var(--secondary)]">
          {isTalent
            ? "Both sides marked the work complete, and the payment was released. This card is now part of your verified record."
            : "Both sides marked the work complete, and the payment was released."}
        </p>
      </header>
      <article className="outcome-card">
        <p className="outcome-card-badge"><VerifiedBadge size="sm" decorative />{VERIFIED_BADGE}</p>
        <h2 className="outcome-card-title text-2xl">{item.title}</h2>
        {item.teamLabel ? <p className="outcome-card-meta">{item.teamLabel}</p> : null}
        {skills.length ? (
          <div className="outcome-card-skills">{skills.map((skill) => <Badge key={skill}>{skill}</Badge>)}</div>
        ) : null}
        <p className="outcome-card-outcome">{outcome}</p>
        <p className="outcome-card-meta">
          Completed <LocalizedTimestamp dateTime={item.completedAt.toISOString()} timeZone={zone} deadline />
        </p>
        <CopyOutcomeLink path={`/portfolio/${item.id}`} />
      </article>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {showJobs ? <Link className="quiet-link" href="/jobs?junior=1">See junior-friendly roles</Link> : null}
        <Link className="quiet-link" href={isTalent ? "/seeker" : `/projects/${item.project?.slug ?? ""}/workspace`}>
          {isTalent ? "Back to your work" : "Back to the workspace"}
        </Link>
      </div>
    </div>
  );
}
