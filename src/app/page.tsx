import { Button, Card } from "@/components/ui";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getBlackNovemberPromo } from "@/lib/promo";
import { isBlackNovemberActive } from "@/lib/promo-settings";
import { BlackNovemberCard } from "@/components/black-november-card";
import { CountUp } from "@/components/count-up";
import { getHomepageHeaderOverride } from "@/lib/homepage-header-store";
import { DEFAULT_HOMEPAGE_HEADER, resolveHomepageHeader } from "@/lib/homepage-header";
import { HeroHeading } from "@/components/hero-heading";
import { parseJson } from "@/lib/json";
import { publishedOutcome } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

const PREVIEW_CARDS = [
  {
    title: "Product landing page",
    skills: ["Design", "Writing"],
    outcome: "A finished page, the files, and a short note of what changed.",
  },
  {
    title: "Customer data cleanup",
    skills: ["Data", "Spreadsheets"],
    outcome: "A clean dataset and a list of what was fixed.",
  },
  {
    title: "Feature prototype",
    skills: ["Engineering"],
    outcome: "A working prototype and the steps to hand it over.",
  },
];

export default async function Home() {
  const [openJobs, seekers, employers, openProjects, latestJobs, cards, promo, homepageHeader] = await Promise.all([
    prisma.job.count({ where: { status: "open", deletedAt: null } }),
    prisma.user.count({ where: { role: "seeker", status: "active", deletedAt: null } }),
    prisma.user.count({ where: { role: "employer", status: "active", deletedAt: null } }),
    prisma.project.count({ where: { status: "open" } }),
    prisma.job.findMany({
      where: { status: "open", deletedAt: null },
      include: { employer: { include: { employer: true } } },
      orderBy: { createdAt: "desc" },
      take: 3,
    }),
    prisma.portfolioItem.findMany({
      where: { verificationRevoked: false },
      orderBy: { completedAt: "desc" },
      take: 3,
      select: { id: true, title: true, skills: true, outcomeSummary: true, deliverablesSummary: true },
    }),
    getBlackNovemberPromo(),
    getHomepageHeaderOverride(),
  ]);
  const headline = resolveHomepageHeader(homepageHeader) || DEFAULT_HOMEPAGE_HEADER;
  const figures = [
    openProjects > 0 ? ["Open projects", openProjects, "Ready to apply"] : null,
    openJobs > 0 ? ["Open jobs", openJobs, "Ready to explore"] : null,
    seekers > 0 ? ["Talent", seekers, "With an active account"] : null,
    employers > 0 ? ["Businesses", employers, "With an active account"] : null,
  ].filter((item): item is [string, number, string] => item !== null);

  return (
    <div className="home-page space-y-12 pb-6 sm:space-y-16">
      {isBlackNovemberActive(promo) ? <BlackNovemberCard promo={promo} /> : null}
      <section className="landing-hero relative overflow-visible px-5 py-8 sm:px-10 sm:py-12 lg:px-12">
        <div className="relative grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-start">
          <div className="relative z-10 max-w-2xl">
            <p className="eyebrow-label">Raccoon</p>
            <h1 className="promise-title">
              <span>Get real project work done</span>
              <span>Build verified skills and get paid</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-[var(--secondary)]">
              Post a project or apply in one click. Pay only when you choose to connect. A verified card appears after both sides finish and Paystack confirms the same charge.
            </p>
            <div className="promise-actions">
              <Button href="/register?role=employer" className="promise-cta">For businesses</Button>
              <Button href="/projects/new" className="promise-cta">Post a project</Button>
              <Button href="/projects" variant="ghost" className="promise-cta">Browse projects</Button>
              <Button href="/register?role=seeker" variant="ghost" className="promise-cta">Join as talent</Button>
            </div>
            <p className="mt-4 text-sm text-[var(--muted)]">
              Jobs stay on Raccoon. <Link className="quiet-link" href="/jobs">Browse open roles</Link>
            </p>
            <HeroHeading text={headline} style={homepageHeader.style} size={homepageHeader.size} alignment={homepageHeader.alignment} tag="h2" />
          </div>

          <div className="grid gap-3">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow-label">{cards.length ? "VERIFIED WORK" : "CARD LAYOUT"}</p>
                <p className="mt-1 text-lg font-semibold tracking-tight">
                  {cards.length ? "Recent outcome cards" : "Preview of the card layout"}
                </p>
              </div>
            </div>
            {cards.length ? (
              cards.map((card) => {
                const skills = parseJson<string[]>(card.skills, []);
                return (
                  <Link key={card.id} href={`/portfolio/${card.id}`} className="outcome-card">
                    <span className="outcome-card-badge">Verified on Raccoon</span>
                    <span className="outcome-card-title">{card.title}</span>
                    {skills.length ? <span className="outcome-card-skills">{skills.join(" · ")}</span> : null}
                    <span className="outcome-card-outcome">{publishedOutcome(card.outcomeSummary, card.deliverablesSummary)}</span>
                  </Link>
                );
              })
            ) : (
              PREVIEW_CARDS.map((card) => (
                <article key={card.title} className="outcome-card outcome-card-preview">
                  <span className="outcome-card-badge outcome-card-badge-preview">Preview of the card layout</span>
                  <span className="outcome-card-title">{card.title}</span>
                  <span className="outcome-card-skills">{card.skills.join(" · ")}</span>
                  <span className="outcome-card-outcome">{card.outcome}</span>
                </article>
              ))
            )}
            {!cards.length ? (
              <p className="text-xs leading-5 text-[var(--muted)]">
                These examples show the layout only. They are not verified work and nobody has been paid for them.
              </p>
            ) : (
              <Link href="/portfolio" className="quiet-link text-sm">See recent results</Link>
            )}
          </div>
        </div>
      </section>

      {figures.length ? (
        <section className="home-figures grid gap-3 rounded-3xl p-5 sm:p-7" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(10rem, 1fr))" }}>
          {figures.map(([label, value, detail]) => (
            <Snapshot key={label} label={label} value={value} detail={detail} />
          ))}
        </section>
      ) : null}

      {latestJobs.length ? (
        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow-label">JOBS</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">Open roles</h2>
            </div>
            <Link href="/jobs" className="quiet-link text-sm">View all open roles</Link>
          </div>
          <div className="grid gap-3">
            {latestJobs.map((job) => (
              <JobPreview
                key={job.id}
                href={`/jobs/${job.slug}`}
                title={job.title}
                company={job.employer.employer?.companyName ?? job.employer.name}
                meta={`${job.location} · ${job.remote} · ${job.jobType}`}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-3">
        <Card className="landing-feature-card p-6">
          <p className="eyebrow-label">BUSINESSES</p>
          <h2 className="mt-3 text-lg font-semibold">Get real project work done</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Describe the deliverables, skills, timeline, and budget. Review applicants, then pay when you accept someone.</p>
          <Button href="/projects/new" className="mt-5">Post a project</Button>
        </Card>
        <Card className="landing-feature-card p-6">
          <p className="eyebrow-label">TALENT</p>
          <h2 className="mt-3 text-lg font-semibold">Build verified skills and get paid</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Apply in one click. A card is added only after both sides mark the work complete and Paystack confirms the charge.</p>
          <Button href="/projects" className="mt-5">Browse projects</Button>
        </Card>
        <Card className="landing-feature-card p-6">
          <p className="eyebrow-label">JOBS</p>
          <h2 className="mt-3 text-lg font-semibold">Roles stay here too</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Search open jobs and follow each application. Awarding work still needs a sample project, a CV, three reasons, and a paid Direct Connect.</p>
          <Button href="/jobs" variant="ghost" className="mt-5">Browse jobs</Button>
        </Card>
      </section>
    </div>
  );
}

function JobPreview({ href, title, company, meta }: { href: string; title: string; company: string; meta: string }) {
  return (
    <Link href={href} className="job-preview">
      <span className="company-avatar" aria-hidden="true">{company.slice(0, 1).toUpperCase()}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-[var(--muted)]">{company} · {meta}</span>
      </span>
      <span className="text-[var(--muted)]" aria-hidden="true">↗</span>
    </Link>
  );
}

function Snapshot({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="home-figure px-2 py-2 text-center">
      <p className="text-3xl font-semibold tracking-tight"><CountUp value={value} /></p>
      <p className="mt-1 text-sm font-medium">{label}</p>
      <p className="mt-1 text-xs text-[var(--muted)]">{detail}</p>
    </div>
  );
}
