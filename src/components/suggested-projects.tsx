import Link from "next/link";
import { ProjectMoney } from "@/components/project-money";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { matchReason, matchingSkillNames, rankOpenProjects, similarCompletedCount } from "@/lib/project-loop";

export async function SuggestedProjects({
  seekerSkills,
  portfolioSkills,
}: {
  seekerSkills: string[];
  portfolioSkills: string[][];
}) {
  const projects = await prisma.project.findMany({
    where: { status: "open" },
    select: { id: true, title: true, slug: true, skills: true, timeline: true, budgetMinor: true, currency: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const ranked = rankOpenProjects(
    projects.map((project) => {
      const skills = parseJson<string[]>(project.skills, []);
      const overlap = matchingSkillNames(skills, seekerSkills);
      return {
        project,
        skills,
        createdAt: project.createdAt.getTime(),
        similarCompleted: similarCompletedCount(portfolioSkills, overlap),
        overlap,
      };
    }),
    seekerSkills,
  ).slice(0, 3);

  return (
    <div className="mt-5 grid gap-3">
      <h3 className="text-base font-semibold">Recommended projects</h3>
      {ranked.length === 0 ? (
        <div className="empty-state">
          <h3>Nothing to recommend yet</h3>
          <p>When a project is open, it shows here with an honest match reason.</p>
          <Link className="button-primary promise-cta" href="/projects">Browse projects</Link>
        </div>
      ) : null}
      {ranked.map(({ project, skills, overlap, similarCompleted }) => (
        <article key={project.id} className="project-card">
          <Link href={`/projects/${project.slug}`} className="text-base font-semibold">{project.title}</Link>
          <p className="match-reason">{matchReason(overlap, similarCompleted)}</p>
          <p className="project-card-meta">{project.timeline} · <ProjectMoney amountMinor={project.budgetMinor} currency={project.currency} /></p>
          {skills.length ? <p className="outcome-card-skills">{skills.slice(0, 4).join(" · ")}</p> : null}
          <Link className="button-primary promise-cta mt-2" href={`/projects/${project.slug}`}>View project</Link>
        </article>
      ))}
    </div>
  );
}
