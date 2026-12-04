import { redirect } from "next/navigation";
import { ProjectComposer } from "@/components/project-composer";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { JOB_CURRENCIES } from "@/lib/job-input";
import { parseJson } from "@/lib/json";
import { formatProjectMoney, paystackIsConfigured } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

export default async function NewProjectPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; rehire?: string; from?: string }>;
}) {
  const query = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.role !== "employer") redirect("/projects");
  const source = query.rehire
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
    : JOB_CURRENCIES.includes(user.currency as (typeof JOB_CURRENCIES)[number]) ? user.currency : "USD";
  const configured = paystackIsConfigured(process.env.PAYSTACK_SECRET_KEY);
  const skills = source ? parseJson<string[]>(source.skills, []).join(", ") : "";
  const budget = source ? (source.budgetMinor / 100).toFixed(2) : "";

  return (
    <div className="mx-auto grid max-w-5xl gap-4">
      <header>
        <p className="text-xs font-semibold tracking-wide text-emerald-800">POST A PROJECT</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">What do you need done?</h1>
        <p className="mt-2 text-sm text-slate-600">{source ? `Invite ${source.acceptedSeeker?.name ?? "this talent"} again. Edit the title, skills, and note before sending. They accept, then you accept and pay before the workspace opens.` : "One page. Deliverables, skills, timeline, and budget. Next, you share the project and wait for applicants. You pay when you accept someone."}</p>
      </header>
      <ProjectComposer
        currencies={JOB_CURRENCIES}
        currency={currency}
        configured={configured}
        error={query.error ? query.error.slice(0, 300) : undefined}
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
