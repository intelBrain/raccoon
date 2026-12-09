import Link from "next/link";
import { ProjectMoney } from "@/components/project-money";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { matchReason, matchingSkillNames, rankOpenProjects, similarCompletedCount } from "@/lib/project-loop";
import { preferFirstProjects } from "@/lib/pathways";
import { openProjectWhere } from "@/lib/listing-visibility";

export async function SuggestedProjects({
  seekerSkills,
  portfolioSkills,
  stage = "professional",
}: {
  seekerSkills: string[];
  portfolioSkills: string[][];
  stage?: string;
}) {
  const projects = await prisma.project.findMany({
    where: openProjectWhere,
    select: { id: true, title: true, slug: true, skills: true, timeline: true, budgetMinor: true, currency: true, createdAt: true, experienceFit: true },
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
  );
  const shown = preferFirstProjects(ranked.map((item) => ({ ...item, experienceFit: item.project.experienceFit })), stage).slice(0, 3);

  if (!shown.length) return null;
  return (
    <div className="grid gap-3">
      <h3 className="text-base font-semibold">Recommended projects</h3>
      {shown.map(({ project, skills, overlap, similarCompleted }) => (
        <article key={project.id} className="project-card">
          <Link href={`/projects/${project.slug}`} className="text-base font-semibold">{project.title}</Link>
          <p className="match-reason">{project.experienceFit === "first-project" ? "Good first project · " : ""}{matchReason(overlap, similarCompleted)}</p>
          <p className="project-card-meta">{project.timeline} · <ProjectMoney amountMinor={project.budgetMinor} currency={project.currency} /></p>
          {skills.length ? <p className="outcome-card-skills">{skills.slice(0, 3).join(" · ")}</p> : null}
        </article>
      ))}
    </div>
  );
}
