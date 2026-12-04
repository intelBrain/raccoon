import Link from "next/link";
import { LocalizedTimestamp } from "@/components/localized-timestamp";
import { parseJson } from "@/lib/json";
import { publishedOutcome, VERIFIED_BADGE } from "@/lib/project-loop";

export type PortfolioRecord = {
  id: string;
  title: string;
  skills: string;
  deliverablesSummary: string;
  outcomeSummary?: string;
  completedAt: Date;
};

export function VerifiedPortfolio({
  items,
  empty,
  timeZone,
  limit = 3,
}: {
  items: PortfolioRecord[];
  empty?: string;
  timeZone?: string | null;
  limit?: number;
}) {
  if (!items.length) return empty ? <p className="mt-2 text-sm text-slate-600">{empty}</p> : null;
  const shown = limit > 0 ? items.slice(0, limit) : items;
  return (
    <div className="mt-3 grid gap-3">
      <ul className="grid gap-3">
        {shown.map((item) => {
          const skills = parseJson<string[]>(item.skills, []);
          const outcome = publishedOutcome(item.outcomeSummary, item.deliverablesSummary);
          return (
            <li key={item.id}>
              <Link href={`/portfolio/${item.id}`} className="outcome-card">
                <span className="outcome-card-badge">{VERIFIED_BADGE}</span>
                <span className="outcome-card-title">{item.title}</span>
                {skills.length ? <span className="outcome-card-skills">{skills.join(" · ")}</span> : null}
                <span className="outcome-card-outcome">{outcome}</span>
                <span className="outcome-card-meta">Completed <LocalizedTimestamp dateTime={item.completedAt.toISOString()} timeZone={timeZone} /></span>
              </Link>
            </li>
          );
        })}
      </ul>
      {limit > 0 && items.length > shown.length ? <p className="text-xs text-slate-500">{items.length} verified projects</p> : null}
    </div>
  );
}
