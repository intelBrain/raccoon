import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { Badge, Button, Card, Field } from "@/components/ui";
import { matchScore, skillGaps, LEARNING_MAP } from "@/lib/matching";
import { demandFromViews, quoteConnection } from "@/lib/pricing";
import { getApplicationRequirements } from "@/lib/application-policy";
import { hasCompletedBio } from "@/lib/profile-policy";
import { isEmployerVerified } from "@/lib/verification";
import { VerifiedBadge } from "@/components/verified-badge";
import { getBlackNovemberPromo } from "@/lib/promo";
import { getDirectConnectBaseFee } from "@/lib/direct-connect-fee";

export const dynamic = "force-dynamic";

export default async function JobDetail({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ apply?: string; connectError?: string; payment?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const job = await prisma.job.findUnique({
    where: { slug },
    include: { employer: { include: { employer: true } } },
  });
  if (!job || job.deletedAt) notFound();
  const user = await currentUser();
  const canPreview = isPlatformAdmin(user) || user?.id === job.employerId;
  if (job.status !== "open" && !canPreview) notFound();
  if (job.status === "open") {
    await prisma.job.update({ where: { id: job.id }, data: { views: { increment: 1 } } });
  }
  const viewCount = job.views + (job.status === "open" ? 1 : 0);
  const skills = parseJson<string[]>(user?.seeker?.skills ?? "[]", []);
  const jobSkills = parseJson<string[]>(job.skills, []);
  const score = matchScore(skills, jobSkills, user?.seeker?.resumeText ?? "");
  const gaps = skillGaps(skills, jobSkills);
  const benefits = parseJson<string[]>(job.benefits, []);
  const formatMoney = (amountMinor: number) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency: job.currency }).format(amountMinor / 100);
  const salary = job.salaryMin !== null || job.salaryMax !== null
    ? `${job.salaryMin?.toLocaleString() ?? "—"} – ${job.salaryMax?.toLocaleString() ?? "—"} ${job.currency}`
    : "Not specified";
  const [promo, baseFeeMinor] = await Promise.all([getBlackNovemberPromo(), getDirectConnectBaseFee()]);
  const quote = quoteConnection({
    seniority: job.experienceLevel,
    location: job.location.includes("KE") ? "KE" : "remote",
    demand: demandFromViews(job.views + 1),
    userTier: "free",
    currency: user?.currency ?? "USD",
    promo,
    baseFeeMinor,
  });
  const paidConnection = user?.role === "seeker"
    ? await prisma.connection.findFirst({
        where: {
          seekerId: user.id,
          jobId: job.id,
          paidAt: { not: null },
          status: { in: ["active", "hired"] },
        },
        select: { id: true },
      })
    : null;
  const walletLedger = user?.role === "seeker" && user.wallet
    ? await prisma.walletLedger.aggregate({ where: { walletId: user.wallet.id }, _sum: { amount: true } })
    : null;
  const walletLedgerBalance = walletLedger?._sum.amount ?? 0;
  const canUseWallet = Boolean(
    user?.wallet &&
    user.wallet.balance === walletLedgerBalance &&
    user.wallet.balance >= quote.totalMinor,
  );
  const hasStripeConfig = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
  const hasPartialStripeConfig = Boolean(process.env.STRIPE_SECRET_KEY) !== Boolean(process.env.STRIPE_WEBHOOK_SECRET);
  const canPayByCard = !hasPartialStripeConfig && (process.env.NODE_ENV !== "production" || hasStripeConfig);
  const applicationRequirements = user?.role === "seeker"
    ? getApplicationRequirements({
        hasCompletedBio: hasCompletedBio(user.seeker?.bio),
        hasUploadedCv: Boolean(user.seeker?.resumePath),
        hasPaidConnection: Boolean(paidConnection),
      })
    : [];
  const applicationErrors: Record<string, string> = {
    "identity-required": "An identity document is not required. Add a sample project, a CV, three skill points, and a paid Direct Connect before you can be awarded this job.",
    "bio-required": "Complete your seeker bio (at least 40 characters) before applying.",
    "cv-required": "Upload your CV in your seeker workspace before applying.",
    "connection-required": "Complete a paid Direct Connect for this job before applying.",
    "job-closed": "This job is no longer accepting applications.",
    "points-required": "Enter three specific reasons, each at least 10 characters, before submitting your application.",
  };
  const applicationError = query.apply && Object.hasOwn(applicationErrors, query.apply)
    ? applicationErrors[query.apply]
    : null;

  return (
    <div className="job-detail grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <header className="job-detail-hero">
        <p className="eyebrow-label">{job.status === "open" ? "OPEN ROLE" : "ROLE PREVIEW"}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{job.title}</h1>
        <p className="mt-2 text-slate-500">
          {job.employer.employer?.companyName}
          {isEmployerVerified(job.employer.kycStatus) ? (
            <>{" "}<VerifiedBadge size="sm" variant="employer" label="Human Resources-verified employer" /></>
          ) : null}
          {" "}· {job.location} · {job.jobType} · {job.experienceLevel}
          {canPreview ? ` · ${viewCount.toLocaleString()} views` : ""}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="job-meta-pill">{job.remote}</span>
          <span className="job-meta-pill">{job.jobType}</span>
          <span className="job-meta-pill">{job.experienceLevel}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {jobSkills.map((skill) => (
            <Badge key={skill}>{skill}</Badge>
          ))}
        </div>
        </header>
        <Card>
          <h2 className="font-semibold">Role details</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Salary range</dt><dd className="mt-1 font-semibold">{salary}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Work arrangement</dt><dd className="mt-1 capitalize">{job.remote}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Role type</dt><dd className="mt-1 capitalize">{job.jobType}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Experience</dt><dd className="mt-1 capitalize">{job.experienceLevel}</dd></div>
          </dl>
          {benefits.length ? (
            <div className="mt-5 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-semibold">Benefits</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {benefits.map((benefit) => <li key={benefit} className="job-skill">{benefit}</li>)}
              </ul>
            </div>
          ) : null}
          {job.sourceUrl ? (
            <p className="mt-5 border-t border-slate-200 pt-4 text-sm">
              <span className="text-slate-500">Original listing: </span>
              <a
                className="quiet-link font-semibold"
                href={job.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {job.source === "linkedin" ? "View on LinkedIn" : "View source listing"}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          ) : null}
          <h2 className="mt-6 border-t border-slate-200 pt-4 font-semibold">About the role</h2>
          <p className="mt-3 whitespace-pre-wrap text-slate-300">{job.descriptionMd}</p>
        </Card>
      </div>
      <div className="space-y-4">
        {user?.role === "seeker" ? (
          <>
            <Card>
              <p className="text-sm text-slate-400">Match</p>
              <p className="text-3xl font-semibold">{score}%</p>
              {gaps.length ? (
                <div className="mt-3 text-sm">
                  <p className="text-slate-400">Skill gaps</p>
                  <ul className="mt-1 space-y-1">
                    {gaps.map((gap) => (
                      <li key={gap}>
                        {gap}{" "}
                        {LEARNING_MAP[gap.toLowerCase()] ? (
                          <a className="text-teal-300" href={LEARNING_MAP[gap.toLowerCase()]}>
                            learn
                          </a>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Card>
            <Card>
              <h2 className="font-medium">Apply for this job</h2>
              {applicationError ? (
                <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">
                  {applicationError}
                </p>
              ) : null}
              {query.connectError ? (
                <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
                  {query.connectError}
                </p>
              ) : null}
              {query.payment === "cancelled" ? (
                <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  Checkout was cancelled. Your connection request is still here if you want to try again.
                </p>
              ) : null}
              {applicationRequirements.length === 0 ? (
                <form className="mt-3 space-y-3" action="/api/applications" method="post">
                  <input type="hidden" name="jobId" value={job.id} />
                  <Field name="coverLetter" label="Cover letter" textarea maxLength={4000} />
                  <fieldset className="space-y-3">
                    <legend className="text-sm font-semibold">Three reasons you&apos;re a strong fit</legend>
                    <p className="text-xs text-slate-500">Share three specific reasons the employer should consider you.</p>
                    {[1, 2, 3].map((number) => (
                      <label key={number} className="block text-sm">
                        <span className="text-slate-500">Reason {number}</span>
                        <textarea
                          name={`strength${number}`}
                          required
                          minLength={10}
                          maxLength={280}
                          rows={2}
                          className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
                          placeholder="Describe a relevant skill, result, or experience"
                        />
                      </label>
                    ))}
                  </fieldset>
                  <Button type="submit">Apply</Button>
                </form>
              ) : (
                <div className="mt-3 space-y-3">
                  <p className="text-sm text-slate-500">Meet these requirements to apply:</p>
                  <ul className="list-inside list-disc space-y-1 text-sm text-slate-500">
                    {applicationRequirements.includes("bio") ? <li>Complete your bio (at least 40 characters).</li> : null}
                    {applicationRequirements.includes("cv") ? <li>Upload your CV.</li> : null}
                    {applicationRequirements.includes("connection") ? <li>Pay for Direct Connect on this job.</li> : null}
                  </ul>
                  {applicationRequirements.some((requirement) => requirement === "bio" || requirement === "cv") ? (
                    <Button href="/seeker">Complete your profile</Button>
                  ) : null}
                  {applicationRequirements.includes("connection") ? (
                    <a className="quiet-link inline-flex text-sm" href="#direct-connect">
                      Go to Direct Connect
                    </a>
                  ) : null}
                </div>
              )}
            </Card>
            <Card>
              <h2 className="font-medium">Direct Connect</h2>
              <p className="mt-2 text-sm text-slate-400">Pay the Direct Connect fee with Paystack. It is recorded only after Paystack confirms the amount, currency, and reference. An identity document is not required.</p>
              <ul className="mt-3 space-y-1 text-sm text-slate-300">
                {quote.lines.map((line) => (
                  <li key={line.label} className="flex justify-between gap-3">
                    <span>{line.label}</span>
                    <span>{formatMoney(line.amount)}</span>
                  </li>
                ))}
                <li className="flex justify-between font-medium">
                  <span>Direct Connect total</span>
                  <span>{formatMoney(quote.totalMinor)}</span>
                </li>
              </ul>
              <form id="direct-connect" className="mt-4 space-y-2" action="/api/connections" method="post">
                <input type="hidden" name="jobId" value={job.id} />
                <p className="text-xs font-medium text-slate-500">Pay the quoted fee with Paystack:</p>
                <div className="grid gap-2">
                  <PaymentChoice
                    method="paystack"
                    label="Paystack"
                    detail={`${formatMoney(quote.totalMinor)} · PIN stays on Paystack`}
                  />
                  {process.env.NODE_ENV !== "production" && canPayByCard ? (
                    <PaymentChoice
                      method="card"
                      label="Credit or debit card"
                      detail={hasStripeConfig ? "Development only · Stripe Checkout" : "Local sandbox · no real charge"}
                    />
                  ) : null}
                  {process.env.NODE_ENV !== "production" && canUseWallet && user.wallet ? (
                    <PaymentChoice method="wallet" label="Raccoon wallet" detail={`${user.wallet.balance.toLocaleString()} ${user.wallet.currency} available`} />
                  ) : null}
                </div>
              </form>
              <form className="mt-3" action="/api/businesses/save" method="post">
                <input type="hidden" name="employerId" value={job.employerId} />
                <input type="hidden" name="back" value={`/jobs/${job.slug}`} />
                <button className="button-ghost min-h-11 w-full rounded-full px-4 text-sm">Save this business</button>
              </form>
              <p className="mt-2 text-xs text-slate-500">
                Paystack collects the quoted fee. Enter any PIN on the Paystack page. The connection opens only after the signed Paystack webhook matches the amount, currency, and payment reference.
              </p>
            </Card>
          </>
        ) : (
          <Card>
            <p className="text-sm text-slate-400">Sign in as a job seeker to apply or connect.</p>
            <div className="mt-3">
              <Button href={`/login?redirectTo=${encodeURIComponent(`/jobs/${job.slug}`)}`}>Sign in as a job seeker</Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}

function PaymentChoice({ method, label, detail }: { method: string; label: string; detail: string }) {
  return (
    <button
      type="submit"
      name="method"
      value={method}
      className="payment-choice"
    >
      <span className="font-semibold">{label}</span>
      <span>{detail}</span>
    </button>
  );
}
