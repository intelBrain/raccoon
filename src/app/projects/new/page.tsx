import { ProjectComposer } from "@/components/project-composer";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { JOB_CURRENCIES } from "@/lib/job-input";
import { parseJson } from "@/lib/json";
import { formatProjectMoney, paystackIsConfigured } from "@/lib/project-loop";
import { getPathwaySettings } from "@/lib/pathways-store";
import { postProjectReturn } from "@/lib/post-project-return";

export const dynamic = "force-dynamic";

export default async function NewProjectPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; rehire?: string; from?: string }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  const canPost = user?.role === "employer";
  const returnQuery = new URLSearchParams();
  if (query.rehire) returnQuery.set("rehire", query.rehire);
  if (query.from) returnQuery.set("from", query.from);
  const composer = postProjectReturn(`/projects/new${returnQuery.size ? `?${returnQuery}` : ""}`) ?? "/projects/new";
  const source = user?.role === "employer" && query.rehire
    ? await prisma.project.findFirst({
        where: {
          employerId: user.id,
          acceptedSeekerId: query.rehire,
          status: "completed",
          escrow: { status: "released" },
          ...(query.from ? { slug: query.from } : {}),
        },
        include: { acceptedSeeker: { select: { name: true } } },
      })
    : null;
  const currency = source && JOB_CURRENCIES.includes(source.currency as (typeof JOB_CURRENCIES)[number])
    ? source.currency
    : user && JOB_CURRENCIES.includes(user.currency as (typeof JOB_CURRENCIES)[number]) ? user.currency : "USD";
  const [configured, pathways] = [paystackIsConfigured(process.env.PAYSTACK_SECRET_KEY), await getPathwaySettings()];
  const skills = source ? parseJson<string[]>(source.skills, []).join(", ") : "";
  const budget = source ? (source.budgetMinor / 100).toFixed(2) : "";

  return (
    <div className="mx-auto grid max-w-5xl gap-4">
      <header>
        <p className="text-xs font-semibold tracking-wide text-emerald-800">POST A PROJECT</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">What do you need done?</h1>
        <p className="mt-2 text-sm text-slate-600">{source ? `Invite ${source.acceptedSeeker?.name ?? "this talent"} again. Edit the title, skills, and note before sending.` : "A business shortcut. Deliverables, skills, timeline, and budget. You pay when the work is done."}</p>
      </header>
      <ProjectComposer
        currencies={JOB_CURRENCIES}
        currency={currency}
        configured={configured}
        error={query.error ? query.error.slice(0, 300) : undefined}
        allowTeams={pathways.teamProjects}
        canPost={canPost}
        signInHref={`/login?redirectTo=${encodeURIComponent(composer)}`}
        registerHref={`/register?role=employer&redirectTo=${encodeURIComponent(composer)}`}
        source={source ? {
          seekerId: source.acceptedSeekerId ?? "",
          seekerName: source.acceptedSeeker?.name ?? "this talent",
          title: source.title,
          deliverables: source.deliverables,
          skills,
          timeline: source.timeline,
          budget,
          note: `Follow-up to ${source.title}.`,
          previousBudget: formatProjectMoney(source.budgetMinor, source.currency),
        } : null}
      />
    </div>
  );
}
