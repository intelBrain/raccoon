import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewSignal } from "@/components/review-signal";
import { SkillGraph } from "@/components/skill-graph";
import { Button, Card } from "@/components/ui";
import { VerifiedBadge } from "@/components/verified-badge";
import { ExampleOutcomeCards } from "@/components/example-cards";
import { VerifiedPortfolio } from "@/components/verified-portfolio";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { awardFromProfile } from "@/lib/award";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { reviewAggregate, savedTimeZone, verifiedSkillGraph } from "@/lib/project-loop";
import { completionSignal, verifiedProjectLabel } from "@/lib/delivery";
import { ProofSnapshot } from "@/components/proof-snapshot";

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
  const party = {
    OR: [
      { acceptedSeekerId: person.id },
      { teamMembers: { some: { userId: person.id, status: "active" } } },
    ],
  };
  const [reviews, paid, rehire, credited, paidProjects, cancelledProjects] = await Promise.all([
    prisma.projectReview.findMany({
      where: { subjectId: person.id, moderated: false, project: { status: "completed", escrow: { status: "released" } } },
      select: { outcomeQuality: true, communication: true, reliability: true },
    }),
    prisma.connection.findFirst({
      where: { seekerId: person.id, paidAt: { not: null }, status: { in: ["held", "active", "hired"] } },
      select: { id: true },
    }),
    viewer?.role === "employer"
      ? prisma.project.findFirst({
          where: {
            employerId: viewer.id,
            status: "completed",
            escrow: { status: "released" },
            portfolioItem: { isNot: null },
            ...party,
          },
          select: { slug: true },
          orderBy: { completedAt: "desc" },
        })
      : Promise.resolve(null),
    prisma.portfolioItem.findMany({
      where: {
        verificationRevoked: false,
        teamCredits: { some: { seekerId: person.id } },
        NOT: { seekerId: person.id },
      },
      orderBy: { completedAt: "desc" },
    }),
    prisma.project.count({ where: { ...party, status: "completed", escrow: { status: "released" } } }),
    prisma.project.count({ where: { ...party, status: "cancelled" } }),
  ]);
  const cards = [...person.portfolioItems, ...credited];
  const graph = verifiedSkillGraph(cards.map((item) => ({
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
      {person.seeker.photoUrl || person.seeker.coverUrl ? (
        <div className="profile-cover">
          {person.seeker.coverUrl ? <img className="profile-cover-image" src={person.seeker.coverUrl} alt="" /> : null}
          {person.seeker.photoUrl ? <span className="profile-photo"><img src={person.seeker.photoUrl} alt="" /></span> : null}
        </div>
      ) : null}
      <header className="grid gap-2">
        <p className="eyebrow-label">TALENT</p>
        <h1 className="flex flex-wrap items-center gap-2 text-3xl font-semibold tracking-tight">
          <span>{person.name}</span>
          {badge ? <VerifiedBadge /> : null}
        </h1>
        <p className="text-sm text-[var(--secondary)]">{person.seeker.headline || "Talent"}</p>
        {cards.length > 0 && (person.seeker.careerStage === "student" || person.seeker.careerStage === "early-career") ? (
          <p className="proof-signal">First verified projects completed</p>
        ) : null}
      </header>
      <Card className="grid gap-3">
        <h2 className="text-lg font-semibold">Bio</h2>
        {person.seeker.bio ? <p className="text-sm leading-6">{person.seeker.bio}</p> : <p className="text-sm text-[var(--muted)]">No bio yet.</p>}
        {parseJson<string[]>(person.seeker.skills, []).length ? (
          <ul className="skill-chip-list" aria-label="Featured skills">
            {parseJson<string[]>(person.seeker.skills, []).map((skill) => <li key={skill}>{skill}</li>)}
          </ul>
        ) : <p className="text-sm text-[var(--muted)]">No featured skills yet.</p>}
      </Card>
      {cards.length ? (
        <ProofSnapshot
          verifiedLabel={verifiedProjectLabel(cards.length)}
          skills={graph.slice(0, 3).map((item) => item.skill)}
          completion={completionSignal(paidProjects, cancelledProjects)}
          samples={cards.slice(0, 2)}
          timeZone={zone}
        />
      ) : null}
      <div className="talent-layout">
        {cards.length > 2 || cards.length === 0 ? (
          <Card className="grid gap-4">
            <div>
              <h2 className="text-lg font-semibold">{cards.length > 2 ? "More verified work" : "Verified work"}</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">Cards from completed projects whose payment was released.</p>
            </div>
            {cards.length > 2 ? (
              <VerifiedPortfolio items={cards.slice(2)} timeZone={zone} limit={0} />
            ) : (
              <ExampleOutcomeCards note="Example of a released card. This profile has no released projects." />
            )}
          </Card>
        ) : null}
        <Card className="skill-graph-panel grid gap-4">
          <div>
            <h2 className="text-lg font-semibold">Verified skills</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">Counted only from completed projects whose payment was released.</p>
          </div>
          <SkillGraph skills={graph} preview />
        </Card>
      </div>
      <Card className="grid gap-3">
        <h2 className="text-lg font-semibold">Reviews</h2>
        <ReviewSignal {...signal} preview />
      </Card>
      {rehire ? <Button href={`/projects/new?rehire=${person.id}&from=${rehire.slug}`} className="promise-cta w-full sm:w-auto">Re-hire</Button> : null}
      <p className="text-sm"><Link className="quiet-link" href="/projects">Open projects</Link></p>
    </div>
  );
}
