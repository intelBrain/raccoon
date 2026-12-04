import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewSignal } from "@/components/review-signal";
import { SkillGraph } from "@/components/skill-graph";
import { Button, Card } from "@/components/ui";
import { VerifiedBadge } from "@/components/verified-badge";
import { VerifiedPortfolio } from "@/components/verified-portfolio";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { awardFromProfile } from "@/lib/award";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { reviewAggregate, savedTimeZone, verifiedSkillGraph } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

export default async function TalentProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [person, viewer] = await Promise.all([
    prisma.user.findFirst({
      where: { id, role: "seeker", deletedAt: null },
      include: {
        seeker: true,
        portfolioItems: { where: { verificationRevoked: false }, orderBy: { completedAt: "desc" } },
      },
    }),
    currentUser(),
  ]);
  if (!person?.seeker) notFound();
  const isSelf = viewer?.id === person.id;
  const isEmployer = viewer?.role === "employer" || isPlatformAdmin(viewer);
  if (!isSelf && !isEmployer && person.seeker.publicProfile === false) notFound();
  const [reviews, paid, rehire] = await Promise.all([
    prisma.projectReview.findMany({
      where: { subjectId: person.id, moderated: false, project: { status: "completed", escrow: { status: "released" } } },
      select: { outcomeQuality: true, communication: true, reliability: true },
    }),
    prisma.connection.findFirst({
      where: { seekerId: person.id, paidAt: { not: null }, status: { in: ["active", "hired"] } },
      select: { id: true },
    }),
    viewer?.role === "employer"
      ? prisma.project.findFirst({
          where: {
            employerId: viewer.id,
            acceptedSeekerId: person.id,
            status: "completed",
            escrow: { status: "released" },
            portfolioItem: { isNot: null },
          },
          select: { slug: true },
          orderBy: { completedAt: "desc" },
        })
      : Promise.resolve(null),
  ]);
  const graph = verifiedSkillGraph(person.portfolioItems.map((item) => ({
    skills: parseJson<string[]>(item.skills, []),
    completed: true,
    released: true,
    revoked: item.verificationRevoked,
  })));
  const signal = reviewAggregate(reviews.map((review) => ({ ...review, completed: true, released: true })));
  const badge = awardFromProfile(person.seeker, Boolean(paid), person.kycStatus).allowed;
  const zone = savedTimeZone(viewer?.attributes);

  return (
    <div className="talent-profile">
      <header className="grid gap-2">
        <p className="eyebrow-label">TALENT</p>
        <h1 className="flex flex-wrap items-center gap-2 text-3xl font-semibold tracking-tight">
          <span>{person.name}</span>
          {badge ? <VerifiedBadge /> : null}
        </h1>
        <p className="text-sm text-[var(--secondary)]">{person.seeker.headline || "Talent"}</p>
      </header>
      <div className="talent-layout">
        <Card className="grid gap-4">
          <div>
            <h2 className="text-lg font-semibold">Verified work</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">Cards from completed projects whose payment was released.</p>
          </div>
          <VerifiedPortfolio items={person.portfolioItems} timeZone={zone} limit={0} empty="No verified projects yet." />
        </Card>
        <Card className="skill-graph-panel grid gap-4">
          <div>
            <h2 className="text-lg font-semibold">Verified skills</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">Counted only from completed projects whose payment was released.</p>
          </div>
          <SkillGraph skills={graph} />
        </Card>
      </div>
      <Card className="grid gap-3">
        <h2 className="text-lg font-semibold">Reviews</h2>
        <ReviewSignal {...signal} />
      </Card>
      {rehire ? <Button href={`/projects/new?rehire=${person.id}&from=${rehire.slug}`} className="promise-cta w-full sm:w-auto">Re-hire</Button> : null}
      <p className="text-sm"><Link className="quiet-link" href="/projects">Open projects</Link></p>
    </div>
  );
}
