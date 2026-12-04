import Link from "next/link";
import { LocalizedTimestamp } from "@/components/localized-timestamp";
import { parseJson } from "@/lib/json";
import { VERIFIED_BADGE } from "@/lib/project-loop";

export type ResultCard = {
  id: string;
  title: string;
  skills: string;
  outcome: string;
  completedAt: Date;
};

export function RecentResults({
  items,
  timeZone,
  heading = "Recent results",
}: {
  items: ResultCard[];
  timeZone?: string | null;
  heading?: string;
}) {
  if (!items.length) {
    return (
      <section className="grid gap-2" aria-labelledby="recent-results-title">
        <h2 id="recent-results-title" className="text-lg font-semibold">{heading}</h2>
        <p className="text-sm text-slate-600">No verified results yet.</p>
      </section>
    );
  }
  return (
    <section className="grid gap-3" aria-labelledby="recent-results-title">
      <h2 id="recent-results-title" className="text-lg font-semibold">{heading}</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((item) => {
          const skills = parseJson<string[]>(item.skills, []);
          return (
            <Link key={item.id} href={`/portfolio/${item.id}`} className="outcome-card">
              <span className="outcome-card-badge">{VERIFIED_BADGE}</span>
              <span className="outcome-card-title">{item.title}</span>
              {skills.length ? <span className="outcome-card-skills">{skills.join(" · ")}</span> : null}
              <span className="outcome-card-outcome">{item.outcome}</span>
              <LocalizedTimestamp dateTime={item.completedAt.toISOString()} timeZone={timeZone} className="outcome-card-meta" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
