import { Button, Card } from "@/components/ui";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getBlackNovemberPromo, readOffer } from "@/lib/promo";
import { defaultBlackNovemberPromo, isBlackNovemberActive } from "@/lib/promo-settings";
import { BlackNovemberCard } from "@/components/black-november-card";
import { ChristmasOfferCard } from "@/components/christmas-offer-card";
import { JanuaryOfferCard } from "@/components/january-offer-card";
import { HomepageFeedback } from "@/components/homepage-feedback";
import { DEFAULT_FEEDBACK } from "@/lib/homepage-feedback";
import { getHomepageFeedback } from "@/lib/homepage-feedback-store";
import { approvedFeedbackPosts } from "@/lib/platform-feedback";
import { getHomepagePresentation } from "@/lib/homepage-header-store";
import { DEFAULT_HOMEPAGE_HEADER, homepageHeaderColorHex, resolveHomepageCopy, resolveHomepageHeader } from "@/lib/homepage-header";
import { HeroHeading } from "@/components/hero-heading";
import { HeroScene } from "@/components/hero-scene";
import { OutcomeCard } from "@/components/outcome-card";
import { RunningCards } from "@/components/running-cards";
import { DISPLAY_OUTCOME_CARDS } from "@/lib/display-outcome-cards";
import { readHeroLibrary } from "@/lib/hero-photo-store";
import { parseJson } from "@/lib/json";
import { publishedOutcome } from "@/lib/project-loop";
import { openJobWhere } from "@/lib/listing-visibility";
import { cachedRead } from "@/lib/read-cache";
import { roleTypeLabel, workStyleLabel } from "@/lib/job-input";
import { SiteFooter } from "@/components/site-footer";

export const revalidate = 60;

function cardDate(value: Date) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(value);
}

export default async function Home() {
  const [latestJobs, cards, promo, christmas, january, homepage, heroLibrary, feedback, approved] = await Promise.all([
    cachedRead("home:jobs", 60_000, () => prisma.job.findMany({
      where: openJobWhere,
      orderBy: { createdAt: "desc" },
      take: 3,
      select: {
        id: true,
        slug: true,
        title: true,
        location: true,
        remote: true,
        jobType: true,
        employer: { select: { name: true, employer: { select: { companyName: true } } } },
      },
    })),
    cachedRead("home:outcomes", 60_000, () => prisma.portfolioItem.findMany({
      where: { verificationRevoked: false, project: { escrow: { status: "released" } } },
      orderBy: { completedAt: "desc" },
      take: 3,
      select: { id: true, title: true, skills: true, outcomeSummary: true, deliverablesSummary: true, completedAt: true },
    })),
    getBlackNovemberPromo().catch(() => ({ ...defaultBlackNovemberPromo(), enabled: false })),
    readOffer("christmas"),
    readOffer("january"),
    getHomepagePresentation(),
    readHeroLibrary(),
    getHomepageFeedback(),
    approvedFeedbackPosts(),
  ]);
  const homepageHeader = homepage.header;
  const lines = resolveHomepageCopy(homepage.copy);
  const headline = resolveHomepageHeader(homepageHeader) || DEFAULT_HOMEPAGE_HEADER;
  const heroColor = homepageHeaderColorHex(homepageHeader.color);
  const heroClass = [
    "hero-on-photo relative max-w-2xl hero-copy",
    `hero-copy-size-${homepageHeader.size}`,
    `hero-copy-align-${homepageHeader.alignment}`,
    homepageHeader.style === "italic" ? "hero-copy-italic" : "",
  ].filter(Boolean).join(" ");
  const displayCards = DISPLAY_OUTCOME_CARDS.slice(0, Math.max(0, 3 - cards.length));
  const heroPhotos = heroLibrary.slides.map((slide) => slide.src);
  const feedbackPosts = [...approved, ...feedback].slice(0, 8);
  const visibleFeedback = feedbackPosts.length ? feedbackPosts : DEFAULT_FEEDBACK;
  const offerStack = [
    isBlackNovemberActive(promo) ? "black-november" : null,
    isBlackNovemberActive(christmas) ? "christmas" : null,
    isBlackNovemberActive(january) ? "january" : null,
  ].filter((id): id is string => Boolean(id));
  const offerLayer = (id: string) => Math.max(0, offerStack.indexOf(id));
  const stackedOffers = offerStack.length > 1;
  const offerCards = (
    <>
      {isBlackNovemberActive(promo) ? <BlackNovemberCard promo={promo} stack={offerLayer("black-november")} rememberPosition={!stackedOffers} /> : null}
      {isBlackNovemberActive(christmas) ? <ChristmasOfferCard promo={christmas} stack={offerLayer("christmas")} rememberPosition={!stackedOffers} /> : null}
      {isBlackNovemberActive(january) ? <JanuaryOfferCard promo={january} stack={offerLayer("january")} rememberPosition={!stackedOffers} /> : null}
    </>
  );

  return (
    <>
    <div className="home-page space-y-12 sm:space-y-16">
      {stackedOffers ? <div className="promo-dock">{offerCards}</div> : offerCards}
      <section className="landing-hero relative overflow-visible px-5 py-8 sm:px-10 sm:py-12 lg:px-12">
        <HeroScene motion={homepageHeader.photoMotion} photos={heroPhotos} />
        <div className="relative z-10 grid gap-8">
          <div className={heroClass}>
            <p className="eyebrow-label">{lines.brandEyebrow}</p>
            <h1 className="promise-title" style={{ color: heroColor }}>
              <HeroHeading text={lines.promisePrimary} style={homepageHeader.style} color={homepageHeader.color} motion={homepageHeader.textMotion} tag="span" variant="promise" />
              <HeroHeading text={lines.promiseSecondary} style={homepageHeader.style} color={homepageHeader.color} motion={homepageHeader.textMotion} tag="span" variant="promise" />
            </h1>
            <div className="promise-lanes">
              <div className="promise-lane">
                <Button href="/register?role=employer" prefetch={false} className="promise-cta">{lines.buttonBusiness}</Button>
                <Button href="/projects/new" prefetch={false} className="promise-cta">{lines.buttonPostProject}</Button>
              </div>
              <div className="promise-lane">
                <Button href="/register?role=seeker" prefetch={false} className="promise-cta">{lines.buttonJoinTalent}</Button>
                <Button href="/projects" variant="ghost" className="promise-cta">{lines.buttonBrowseProjects}</Button>
              </div>
            </div>
            <HeroHeading text={headline} style={homepageHeader.style} size={homepageHeader.size} alignment={homepageHeader.alignment} color={homepageHeader.color} motion={homepageHeader.textMotion} tag="h2" />
          </div>

          <div className="hero-card-run">
            <div className="hero-card-run-head">
              <div>
                <p className="eyebrow-label">{lines.verifiedEyebrow}</p>
                <p className="hero-side-title mt-1 text-lg font-semibold tracking-tight">{lines.verifiedTitle}</p>
              </div>
              {cards.length ? <Link href="/portfolio" className="quiet-link text-sm">{lines.resultsLink}</Link> : null}
            </div>
            <RunningCards label={lines.verifiedTitle} seconds={Math.max(32, (cards.length + displayCards.length) * 11)}>
              {cards.map((card) => {
                const skills = parseJson<string[]>(card.skills, []);
                return (
                  <OutcomeCard
                    key={card.id}
                    href={`/portfolio/${card.id}`}
                    title={card.title}
                    skills={skills}
                    outcome={publishedOutcome(card.outcomeSummary, card.deliverablesSummary)}
                    date={`Completed ${cardDate(card.completedAt)}`}
                  />
                );
              })}
              {displayCards.map((card) => (
                <OutcomeCard
                  key={card.title}
                  title={card.title}
                  skills={[...card.skills]}
                  outcome={card.outcome}
                  date={`Completed ${card.date}`}
                />
              ))}
            </RunningCards>
          </div>
        </div>
      </section>

      <HomepageFeedback posts={visibleFeedback} />

      {latestJobs.length ? (
        <section>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow-label">{lines.jobsEyebrow}</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight">{lines.jobsTitle}</h2>
            </div>
            <Link href="/jobs" className="quiet-link text-sm">{lines.jobsLink}</Link>
          </div>
          <div className="home-job-list">
            {latestJobs.map((job) => (
              <JobPreview
                key={job.id}
                href={`/jobs/${job.slug}`}
                title={job.title}
                company={job.employer.employer?.companyName ?? job.employer.name}
                meta={`${job.location} · ${workStyleLabel(job.remote)} · ${roleTypeLabel(job.jobType)}`}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="home-feature-grid">
        <Card className="landing-feature-card p-6">
          <p className="eyebrow-label">{lines.businessEyebrow}</p>
          <h2 className="mt-3 text-lg font-semibold">{lines.businessTitle}</h2>
          <Button href="/projects/new" prefetch={false} className="mt-5">{lines.businessButton}</Button>
        </Card>
        <Card className="landing-feature-card p-6">
          <p className="eyebrow-label">{lines.talentEyebrow}</p>
          <h2 className="mt-3 text-lg font-semibold">{lines.talentTitle}</h2>
          <Button href="/projects" className="mt-5">{lines.talentButton}</Button>
        </Card>
        <Card className="landing-feature-card p-6">
          <p className="eyebrow-label">{lines.rolesEyebrow}</p>
          <h2 className="mt-3 text-lg font-semibold">{lines.rolesTitle}</h2>
          <Button href="/jobs" variant="ghost" className="mt-5">{lines.rolesButton}</Button>
        </Card>
      </section>
    </div>
    <SiteFooter />
    </>
  );
}

function JobPreview({ href, title, company, meta }: { href: string; title: string; company: string; meta: string }) {
  return (
    <Link href={href} className="job-preview" prefetch={false}>
      <span className="company-avatar" aria-hidden="true">{company.slice(0, 1).toUpperCase()}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-[var(--muted)]">{company} · {meta}</span>
      </span>
      <span className="text-[var(--muted)]" aria-hidden="true">↗</span>
    </Link>
  );
}
