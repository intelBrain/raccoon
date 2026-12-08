import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalizedTimestamp } from "@/components/localized-timestamp";
import { PortfolioShare } from "@/components/portfolio-share";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { Badge } from "@/components/ui";
import { VerifiedBadge } from "@/components/verified-badge";
import { publishedOutcome, savedTimeZone, VERIFIED_BADGE } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

export default async function PortfolioCardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [item, user] = await Promise.all([
    prisma.portfolioItem.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        skills: true,
        outcomeSummary: true,
        deliverablesSummary: true,
        verificationRevoked: true,
        teamLabel: true,
        completedAt: true,
        seeker: { select: { name: true, seeker: { select: { publicProfile: true } } } },
      },
    }),
    currentUser(),
  ]);
  if (!item || item.verificationRevoked) notFound();
  const skills = parseJson<string[]>(item.skills, []);
  const outcome = publishedOutcome(item.outcomeSummary, item.deliverablesSummary);
  const showName = item.seeker.seeker?.publicProfile !== false;
  const zone = savedTimeZone(user?.attributes);

  return (
    <div className="mx-auto grid max-w-2xl gap-4">
      <article className="outcome-card portfolio-print">
        <p className="outcome-card-badge"><VerifiedBadge size="sm" decorative />{VERIFIED_BADGE}</p>
        <h1 className="outcome-card-title text-3xl">{item.title}</h1>
        {item.teamLabel ? <p className="text-sm text-slate-600">{item.teamLabel}</p> : null}
        {showName ? <p className="text-sm text-slate-600">{item.seeker.name}</p> : null}
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Skills used</h2>
          {skills.length ? (
            <div className="mt-2 flex flex-wrap gap-2">{skills.map((skill) => <Badge key={skill}>{skill}</Badge>)}</div>
          ) : <p className="mt-1 text-sm text-slate-600">No skills listed.</p>}
        </div>
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Outcome</h2>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-700">{outcome}</p>
        </div>
        <p className="text-sm text-slate-600">
          Completed <LocalizedTimestamp dateTime={item.completedAt.toISOString()} timeZone={zone} deadline />
        </p>
      </article>
      <PortfolioShare id={item.id} />
      <p className="no-print text-sm"><Link className="quiet-link" href="/portfolio">Recent results</Link></p>
    </div>
  );
}
