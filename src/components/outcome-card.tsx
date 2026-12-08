import Link from "next/link";
import type { ReactNode } from "react";
import { CopyOutcomeLink } from "@/components/copy-outcome-link";
import { VERIFIED_BADGE } from "@/lib/project-loop";
import { VerifiedBadge } from "@/components/verified-badge";

export function OutcomeCard({
  title,
  skills,
  outcome,
  date,
  href,
  teamLabel,
}: {
  title: string;
  skills: string[];
  outcome: string;
  date: ReactNode;
  href?: string;
  teamLabel?: string;
}) {
  const body = (
    <>
      <span className="outcome-card-badge">
        <VerifiedBadge size="sm" decorative />
        {VERIFIED_BADGE}
      </span>
      <span className="outcome-card-title">{title}</span>
      {teamLabel ? <span className="outcome-card-meta">{teamLabel}</span> : null}
      {skills.length ? (
        <span className="outcome-card-skills">
          {skills.map((skill) => <span key={skill} className="outcome-skill-chip">{skill}</span>)}
        </span>
      ) : null}
      <span className="outcome-card-outcome">{outcome}</span>
      <span className="outcome-card-meta">{date}</span>
    </>
  );
  return (
    <article className="outcome-card">
      {href ? <Link href={href} className="outcome-card-link">{body}</Link> : body}
      {href ? <CopyOutcomeLink path={href} /> : null}
    </article>
  );
}
