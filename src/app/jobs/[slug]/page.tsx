import Link from "next/link";
import { after } from "next/server";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { Badge, Button, Card } from "@/components/ui";
import { matchScore, skillGaps, LEARNING_MAP } from "@/lib/matching";
import { applicationBaseQuote } from "@/lib/direct-connect-fee-policy";
import { getApplicationRequirements } from "@/lib/application-policy";
import { hasCompletedBio } from "@/lib/profile-policy";
import { isEmployerVerified } from "@/lib/verification";
import { VerifiedBadge } from "@/components/verified-badge";
import { getDirectConnectOffer } from "@/lib/direct-connect-fee";
import { CoverLetterField } from "@/components/cover-letter-field";
import { responseWindowLabel } from "@/lib/response-window";
import { EscrowRailFields } from "@/components/escrow-rail-fields";
import { experienceLabel, roleTypeLabel, workStyleLabel } from "@/lib/job-input";

export const dynamic = "force-dynamic";

export default async function JobDetail({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ apply?: string; connectError?: string; connect?: string; payment?: string; saved?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const [job, user] = await Promise.all([
    prisma.job.findUnique({
      where: { slug },
      select: {
        id: true,
        employerId: true,
        title: true,
        slug: true,
        descriptionMd: true,
        skills: true,
        location: true,
        remote: true,
        jobType: true,
        experienceLevel: true,
        responseHours: true,
        salaryMin: true,
        salaryMax: true,
        currency: true,
        benefits: true,
        source: true,
        sourceUrl: true,
        status: true,
        views: true,
        deletedAt: true,
        employer: { select: { kycStatus: true, employer: { select: { companyName: true } } } },
      },
    }),
    currentUser(),
  ]);
  if (!job || job.deletedAt) notFound();
  const canPreview = isPlatformAdmin(user) || user?.id === job.employerId;
  if (job.status !== "open" && !canPreview) notFound();
  if (job.status === "open") {
    after(() =>
      prisma.job.update({ where: { id: job.id }, data: { views: { increment: 1 } } }).catch(() => undefined),
    );
  }
  const viewCount = job.views + (job.status === "open" ? 1 : 0);
  const skills = parseJson<string[]>(user?.seeker?.skills ?? "[]", []);
  const jobSkills = parseJson<string[]>(job.skills, []);
  const gaps = skillGaps(skills, jobSkills);
  const benefits = parseJson<string[]>(job.benefits, []);
  const formatMoney = (amountMinor: number) =>
    new Intl.NumberFormat(undefined, { style: "currency", currency: job.currency }).format(amountMinor / 100);
  const salary = job.salaryMin !== null || job.salaryMax !== null
    ? `${job.salaryMin?.toLocaleString() ?? "—"} – ${job.salaryMax?.toLocaleString() ?? "—"} ${job.currency}`
    : "Not specified";
  const [directConnect, savedRole, feeConnection, walletLedger, storedResume] = await Promise.all([
    getDirectConnectOffer(),
    user?.role === "seeker"
      ? prisma.savedJob.findUnique({ where: { userId_jobId: { userId: user.id, jobId: job.id } }, select: { id: true } })
      : Promise.resolve(null),
    user?.role === "seeker"
      ? prisma.connection.findFirst({
          where: {
            seekerId: user.id,
            jobId: job.id,
            status: { in: ["awaiting_confirmation", "awaiting_release", "held", "active", "hired"] },
          },
          orderBy: { createdAt: "desc" },
          select: { id: true, status: true },
        })
      : Promise.resolve(null),
    user?.role === "seeker" && user.wallet
      ? prisma.walletLedger.aggregate({ where: { walletId: user.wallet.id }, _sum: { amount: true } })
      : Promise.resolve(null),
    user?.role === "seeker"
      ? prisma.seekerProfile.findUnique({ where: { userId: user.id }, select: { resumeText: true } })
      : Promise.resolve(null),
  ]);
  const score = matchScore(skills, jobSkills, storedResume?.resumeText ?? "");
  const quote = directConnect.enabled ? applicationBaseQuote(directConnect.baseFeeMinor, job.currency) : null;
  const paidConnection = feeConnection && (feeConnection.status === "held" || feeConnection.status === "active" || feeConnection.status === "hired") ? feeConnection : null;
  const walletLedgerBalance = walletLedger?._sum.amount ?? 0;
  const canUseWallet = Boolean(
    quote &&
    user?.wallet &&
    user.wallet.balance === walletLedgerBalance &&
    user.wallet.currency.toUpperCase() === quote.currency &&
    user.wallet.balance >= quote.totalMinor,
  );
  const hasStripeConfig = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
  const hasPartialStripeConfig = Boolean(process.env.STRIPE_SECRET_KEY) !== Boolean(process.env.STRIPE_WEBHOOK_SECRET);
  const canPayByCard = !hasPartialStripeConfig && (process.env.NODE_ENV !== "production" || hasStripeConfig);
  const applicationRequirements = user?.role === "seeker"
    ? getApplicationRequirements({
        hasCompletedBio: hasCompletedBio(user.seeker?.bio),
        hasUploadedCv: Boolean(user.seeker?.resumePath),
        hasPaidConnection: Boolean(paidConnection) || !directConnect.enabled,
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
  const coverLetters = user?.role === "seeker" && applicationRequirements.length === 0
    ? await prisma.coverLetterTemplate.findMany({
        where: { userId: user.id },
        orderBy: { name: "asc" },
        select: { id: true, name: true, body: true },
      })
    : [];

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
          {" "}· {job.location} · {roleTypeLabel(job.jobType)} · {experienceLabel(job.experienceLevel)}
          {canPreview ? ` · ${viewCount.toLocaleString()} views` : ""}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="job-meta-pill">{workStyleLabel(job.remote)}</span>
          <span className="job-meta-pill">{roleTypeLabel(job.jobType)}</span>
          <span className="job-meta-pill">{experienceLabel(job.experienceLevel)}</span>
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
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Work arrangement</dt><dd className="mt-1">{workStyleLabel(job.remote)}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Role type</dt><dd className="mt-1">{roleTypeLabel(job.jobType)}</dd></div>
            <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Experience</dt><dd className="mt-1">{experienceLabel(job.experienceLevel)}</dd></div>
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
              {paidConnection && responseWindowLabel(job.responseHours) ? <p className="mb-3 text-sm text-slate-300">The business replies {responseWindowLabel(job.responseHours)?.toLowerCase()}.</p> : null}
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
              {query.connect === "sent" ? (
                <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Fee sent. A platform admin will confirm it before you can release it.</p>
              ) : null}
              {query.connectError ? (
                <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
                  {query.connectError}
                </p>
              ) : null}
              {query.saved === "role" ? (
                <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Role saved. Find it in your workspace.</p>
              ) : null}
              {query.saved === "1" ? (
                <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">Business saved.</p>
              ) : null}
              {query.payment === "cancelled" ? (
                <p role="status" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  Checkout was cancelled. Your connection request is still here if you want to try again.
                </p>
              ) : null}
              {applicationRequirements.length === 0 ? (
                <form className="mt-3 space-y-3" action="/api/applications" method="post">
                  <input type="hidden" name="jobId" value={job.id} />
                  <CoverLetterField templates={coverLetters} />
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
                    {applicationRequirements.includes("connection") ? <li>{feeConnection?.status === "awaiting_confirmation" ? "Waiting for the platform to confirm your fee." : feeConnection?.status === "awaiting_release" ? "Release the fee to the platform account." : "Pay for Direct Connect on this job."}</li> : null}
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
              <p className="mt-2 text-sm text-slate-400">{directConnect.enabled ? "Pay to be shown first. The platform confirms it, then you release it. A 5% fee applies after you are hired." : "Direct Connect is off."}</p>
              {feeConnection?.status === "awaiting_confirmation" ? <p className="mt-3 text-sm text-amber-200">Fee received. Waiting for the platform to confirm it.</p> : null}
              {feeConnection?.status === "awaiting_release" ? (
                <form className="mt-3" action="/api/connections/release" method="post">
                  <input type="hidden" name="connectionId" value={feeConnection.id} />
                  <p className="mb-2 text-sm text-emerald-200">Your application is ready. Release the fee to the platform account.</p>
                  <button className="button-primary min-h-11 rounded-xl px-4 text-sm" type="submit">Release to platform</button>
                </form>
              ) : null}
              {quote ? (
              <ul className="mt-3 space-y-1 text-sm text-slate-300">
                {quote.lines.map((line) => (
                  <li key={line.label} className="flex justify-between gap-3">
                    <span>{line.label}</span>
                    <span>{formatMoney(line.amount)}</span>
                  </li>
                ))}
                <li className="flex justify-between font-medium">
                  <span>Base fee</span>
                  <span>{formatMoney(quote.totalMinor)}</span>
                </li>
              </ul>
              ) : <p className="mt-3 text-sm text-rose-300">This base fee cannot be collected. Check the role currency.</p>}
              {quote && !feeConnection ? (
                <form className="mt-4 grid gap-3" action="/api/connections" method="post">
                  <input type="hidden" name="jobId" value={job.id} />
                  <EscrowRailFields legend="Send the fee from Skrill, PayPal, M-Pesa, or a bank account" />
                  <button className="button-primary min-h-11 rounded-xl px-4 text-sm" type="submit">Send fee</button>
                </form>
              ) : null}
              {quote && !feeConnection ? <form id="direct-connect" className="mt-4 space-y-2" action="/api/connections" method="post">
                <input type="hidden" name="jobId" value={job.id} />
                <p className="text-xs font-medium text-slate-500">Pay the base fee:</p>
                <div className="grid gap-2">
                  <PaymentChoice
                    method="paystack"
                    label="Direct Connect"
                    detail={`${formatMoney(quote.totalMinor)} · the fee that unlocks this step`}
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
              </form> : <div id="direct-connect" />}
              {savedRole ? (
                <p className="mt-3 text-sm text-slate-500">This role is saved. <Link className="quiet-link" href="/seeker#seeker-saved-roles">Open saved roles</Link></p>
              ) : (
                <form className="mt-3" action="/api/jobs/save" method="post">
                  <input type="hidden" name="jobId" value={job.id} />
                  <input type="hidden" name="back" value={`/jobs/${job.slug}`} />
                  <button className="button-ghost min-h-11 w-full rounded-full px-4 text-sm">Save this role</button>
                </form>
              )}
              <form className="mt-3" action="/api/businesses/save" method="post">
                <input type="hidden" name="employerId" value={job.employerId} />
                <input type="hidden" name="back" value={`/jobs/${job.slug}`} />
                <button className="button-ghost min-h-11 w-full rounded-full px-4 text-sm">Save this business</button>
              </form>
              <p className="mt-2 text-xs text-slate-500">
                The base fee opens the application. The 5% is due after you finish the job and are paid.
              </p>
            </Card>
          </>
        ) : (
          <Card>
            <p className="text-sm text-slate-400">Sign in with a talent account to apply or connect.</p>
            <div className="mt-3">
              <Button href={`/login?redirectTo=${encodeURIComponent(`/jobs/${job.slug}`)}`}>Sign in</Button>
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
