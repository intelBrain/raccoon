import Link from "next/link";
import { RecentResults } from "@/components/recent-results";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isGalleryOutcome } from "@/lib/delivery";
import { getPathwaySettings } from "@/lib/pathways-store";
import { publishedOutcome, savedTimeZone } from "@/lib/project-loop";

export const dynamic = "force-dynamic";

export default async function PortfolioIndexPage() {
  const user = await currentUser();
  const pathways = await getPathwaySettings();
  const items = await prisma.portfolioItem.findMany({
    where: pathways.outcomeGallery
      ? { verificationRevoked: false, project: { escrow: { status: "released" } } }
      : { verificationRevoked: false },
    orderBy: { completedAt: "desc" },
    take: pathways.outcomeGallery ? 40 : 24,
    select: { id: true, title: true, skills: true, outcomeSummary: true, deliverablesSummary: true, completedAt: true },
  });
  const mapped = items.map((item) => ({
    id: item.id,
    title: item.title,
    skills: item.skills,
    outcome: publishedOutcome(item.outcomeSummary, item.deliverablesSummary),
    completedAt: item.completedAt,
  }));
  const shown = pathways.outcomeGallery ? mapped.filter((item) => isGalleryOutcome(item.outcome)).slice(0, 12) : mapped;

  return (
    <div className="grid gap-6">
      <header className="grid gap-2">
        <p className="eyebrow-label">{pathways.outcomeGallery ? "VERIFIED DELIVERY" : "RESULTS"}</p>
        <h1 className="text-3xl font-semibold tracking-tight">{pathways.outcomeGallery ? "Outcome Cards" : "Recent results"}</h1>
        <p className="max-w-2xl text-sm leading-6 text-[var(--secondary)]">
          {pathways.outcomeGallery
            ? "Real projects, finished and paid. Each card is the work a business accepted."
            : "Completed projects with a released payment. Each card shows the work, the skills, and the outcome."}
        </p>
      </header>
      {pathways.outcomeGallery ? (
        shown.length ? (
          <RecentResults items={shown} timeZone={savedTimeZone(user?.attributes)} heading="" />
        ) : (
          <p className="surface-card rounded-2xl px-5 py-8 text-sm leading-6 text-[var(--secondary)]">Verified cards appear here after a project is finished and the payment is released.</p>
        )
      ) : (
        <RecentResults items={shown} timeZone={savedTimeZone(user?.attributes)} />
      )}
      <p className="text-sm"><Link className="quiet-link" href="/projects">Open projects</Link></p>
    </div>
  );
}
