import Link from "next/link";
import { RecentResults } from "@/components/recent-results";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { publishedOutcome, savedTimeZone } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

export default async function PortfolioIndexPage() {
  const user = await currentUser();
  const items = await prisma.portfolioItem.findMany({
    where: { verificationRevoked: false },
    orderBy: { completedAt: "desc" },
    take: 24,
    select: { id: true, title: true, skills: true, outcomeSummary: true, deliverablesSummary: true, completedAt: true },
  });
  return (
    <div className="grid gap-6">
      <header className="grid gap-2">
        <p className="eyebrow-label">RESULTS</p>
        <h1 className="text-3xl font-semibold tracking-tight">Recent results</h1>
        <p className="max-w-2xl text-sm leading-6 text-[var(--secondary)]">
          Completed projects with a released payment. Each card shows the work, the skills, and the outcome.
        </p>
      </header>
      <RecentResults
        items={items.map((item) => ({
          id: item.id,
          title: item.title,
          skills: item.skills,
          outcome: publishedOutcome(item.outcomeSummary, item.deliverablesSummary),
          completedAt: item.completedAt,
        }))}
        timeZone={savedTimeZone(user?.attributes)}
      />
      <p className="text-sm"><Link className="quiet-link" href="/projects">Open projects</Link></p>
    </div>
  );
}
