import { VerifiedPortfolio, type PortfolioRecord } from "@/components/verified-portfolio";

export function ProofSnapshot({
  verifiedLabel,
  skills,
  completion,
  samples,
  timeZone,
}: {
  verifiedLabel: string;
  skills: string[];
  completion: string;
  samples: PortfolioRecord[];
  timeZone?: string | null;
}) {
  return (
    <section className="proof-snapshot" aria-label="Verified record">
      <h2>Verified record</h2>
      <dl className="proof-facts">
        <div>
          <dt>Verified projects</dt>
          <dd>{verifiedLabel}</dd>
        </div>
        <div>
          <dt>Top skills</dt>
          <dd>{skills.length ? skills.join(" · ") : "Listed on the cards"}</dd>
        </div>
        <div>
          <dt>Completion</dt>
          <dd>{completion || "Shown after a project is finished and paid."}</dd>
        </div>
      </dl>
      {samples.length ? <VerifiedPortfolio items={samples} timeZone={timeZone} limit={2} /> : null}
    </section>
  );
}
