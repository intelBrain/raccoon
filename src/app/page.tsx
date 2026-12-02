import { Button, Card } from "@/components/ui";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { getBlackNovemberPromo } from "@/lib/promo";
import { isBlackNovemberActive } from "@/lib/promo-settings";
import { BlackNovemberCard } from "@/components/black-november-card";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [openJobs, seekers, employers, latestJobs, promo] = await Promise.all([
    prisma.job.count({ where: { status: "open", deletedAt: null } }),
    prisma.user.count({ where: { role: "seeker", status: "active", deletedAt: null } }),
    prisma.user.count({ where: { role: "employer", status: "active", deletedAt: null } }),
    prisma.job.findMany({
      where: { status: "open", deletedAt: null },
      include: { employer: { include: { employer: true } } },
      orderBy: { createdAt: "desc" },
      take: 3,
    }),
    getBlackNovemberPromo(),
  ]);

  return (
    <div className="space-y-12 pb-8 sm:space-y-16">
      {isBlackNovemberActive(promo) ? <BlackNovemberCard promo={promo} /> : null}
      <section className="landing-hero relative overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white px-6 py-10 shadow-sm sm:px-10 sm:py-14 lg:px-14 lg:py-16">
        <div aria-hidden="true" className="hero-orb hero-orb-one" />
        <div aria-hidden="true" className="hero-orb hero-orb-two" />
        <div className="relative grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div className="max-w-2xl">
            <p className="eyebrow-label">RACCOON INC. · YOUR NEXT MOVE</p>
            <h1 className="mt-5 max-w-xl text-4xl font-semibold leading-[1.06] tracking-[-0.045em] sm:text-5xl lg:text-6xl">
              <span className="sr-only">Ready to meet the right people?</span>
              <span aria-hidden="true" className="block">
                <span className="hero-firework-word hero-firework-1">Ready</span>{" "}
                <span className="hero-firework-word hero-firework-2">to</span>{" "}
                <span className="hero-firework-word hero-firework-3">meet</span>{" "}
                <span className="hero-firework-word hero-firework-4">the</span>{" "}
                <span className="hero-firework-word hero-firework-5">right</span>{" "}
                <span className="hero-firework-word hero-firework-6">people?</span>
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
              Browse for free. Pay only when you choose to connect.
            </p>
            <form action="/jobs" className="hero-search mt-7">
              <label className="hero-search-field">
                <span className="hero-search-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
                    <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" strokeWidth="1.7" />
                    <path d="m16 16 4.2 4.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                  </svg>
                </span>
                <input aria-label="Search jobs" name="q" placeholder="Job title, skill, or company" />
              </label>
              <button className="hero-search-button">
                <span>Search jobs</span>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-4 w-4">
                  <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </form>
            <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="mr-1 font-medium">Explore:</span>
              <Link className="hero-topic" href="/jobs?q=Design">Design</Link>
              <Link className="hero-topic" href="/jobs?q=Engineering">Engineering</Link>
              <Link className="hero-topic" href="/jobs?q=Marketing">Marketing</Link>
              <Link className="hero-topic" href="/jobs?remote=remote">Remote work</Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/jobs" className="create-account-cta inline-flex min-h-12 items-center justify-center rounded-full px-6 text-sm font-semibold transition">
                Explore open jobs <span className="ml-2" aria-hidden="true">→</span>
              </Link>
              <Button href="/register?role=employer" variant="ghost">I&apos;m hiring</Button>
            </div>
          </div>

          <Card className="hero-marketplace-card relative overflow-hidden border-slate-100 bg-white/90 p-6 sm:p-8">
            <div className="flex items-start justify-between">
              <div>
                <p className="eyebrow-label">FRESH OPPORTUNITIES</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight">Roles worth a closer look.</p>
              </div>
              <span className="hero-spark grid h-11 w-11 place-items-center rounded-2xl text-xl" aria-hidden="true">✳</span>
            </div>
            {latestJobs.length ? (
              <div className="mt-8 space-y-3">
                {latestJobs.map((job, index) => (
                  <JobPreview
                    key={job.id}
                    href={`/jobs/${job.slug}`}
                    title={job.title}
                    company={job.employer.employer?.companyName ?? job.employer.name}
                    meta={`${job.location} · ${job.remote} · ${job.jobType}`}
                    accent={["sky", "indigo", "cyan"][index] ?? "sky"}
                  />
                ))}
              </div>
            ) : (
              <div className="mt-8 rounded-2xl border border-dashed border-slate-200 p-6 text-sm text-slate-500">
                New roles are on the way. Explore the job board to see what&apos;s open.
              </div>
            )}
            <Link href="/jobs" className="mt-5 inline-flex text-sm font-semibold text-sky-800 underline underline-offset-4">
              View all open roles <span className="ml-2" aria-hidden="true">→</span>
            </Link>
          </Card>
        </div>
      </section>

      <section className="grid gap-3 rounded-3xl border border-slate-200 bg-white p-5 sm:grid-cols-3 sm:p-7">
        <Snapshot label="Open opportunities" value={openJobs} detail="Ready to explore" />
        <Snapshot label="Job seekers" value={seekers} detail="Building their next chapter" />
        <Snapshot label="Employers" value={employers} detail="Looking for great people" />
      </section>

      <section>
        <div className="mb-6 max-w-xl">
          <p className="text-sm font-semibold uppercase tracking-[0.15em] text-sky-700">One platform, two possibilities</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight">Make your next move count.</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            ["Find the right fit", "Explore real, open roles and follow every application from one clear dashboard.", "01"],
            ["Meet employers directly", "Review the connection details before choosing whether to proceed.", "02"],
            ["Hire with confidence", "Publish opportunities and move promising applicants through your hiring pipeline.", "03"],
          ].map(([title, body, number]) => (
            <Card key={title} className="landing-feature-card p-6">
              <span className="text-sm font-semibold tracking-widest text-sky-600">{number}</span>
              <h3 className="mt-5 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">{body}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}

function JobPreview({ href, title, company, meta, accent }: { href: string; title: string; company: string; meta: string; accent: string }) {
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-md">
      <span className={`job-preview-icon job-preview-${accent}`} aria-hidden="true">{company.slice(0, 1).toUpperCase()}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-800">{title}</span>
        <span className="mt-0.5 block truncate text-xs text-slate-500">{company} · {meta}</span>
      </span>
      <span className="text-slate-300 transition group-hover:text-sky-700" aria-hidden="true">↗</span>
    </Link>
  );
}

function Snapshot({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="px-2 py-2 text-center sm:border-r sm:border-slate-100 last:border-r-0">
      <p className="text-3xl font-semibold tracking-tight text-slate-900">{value.toLocaleString()}</p>
      <p className="mt-1 text-sm font-medium text-slate-700">{label}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  );
}
