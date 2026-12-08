import { ExampleOutcomeCards } from "@/components/example-cards";
import { LocalizedTimestamp } from "@/components/localized-timestamp";
import { OutcomeCard } from "@/components/outcome-card";
import { parseJson } from "@/lib/json";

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
      <section className="grid gap-2" aria-labelledby={heading ? "recent-results-title" : undefined} aria-label={heading ? undefined : "Verified outcome cards"}>
        {heading ? <h2 id="recent-results-title" className="text-lg font-semibold">{heading}</h2> : null}
        <ExampleOutcomeCards note="Example. No released results yet." />
      </section>
    );
  }
  return (
    <section className="grid gap-3" aria-labelledby={heading ? "recent-results-title" : undefined} aria-label={heading ? undefined : "Verified outcome cards"}>
      {heading ? <h2 id="recent-results-title" className="text-lg font-semibold">{heading}</h2> : null}
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((item) => {
          const skills = parseJson<string[]>(item.skills, []);
          return (
            <OutcomeCard
              key={item.id}
              href={`/portfolio/${item.id}`}
              title={item.title}
              skills={skills}
              outcome={item.outcome}
              date={<LocalizedTimestamp dateTime={item.completedAt.toISOString()} timeZone={timeZone} />}
            />
          );
        })}
      </div>
    </section>
  );
}
