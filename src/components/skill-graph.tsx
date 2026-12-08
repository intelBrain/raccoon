import { ExampleSkillGraph } from "@/components/example-cards";
import { skillGraphLine } from "@/lib/project-loop";

export function SkillGraph({ skills, preview = false }: { skills: { skill: string; count: number }[]; preview?: boolean }) {
  if (!skills.length) {
    return (
      <div className="grid gap-3">
        <p className="text-sm text-[var(--muted)]">No verified skills yet. Strength is counted only from completed projects whose payment was released.</p>
        {preview ? <ExampleSkillGraph /> : null}
      </div>
    );
  }
  const max = Math.max(...skills.map((item) => item.count), 1);
  return (
    <ul className="skill-graph">
      {skills.map((item) => (
        <li key={item.skill}>
          <span className="skill-graph-line">{skillGraphLine(item.skill, item.count)}</span>
          <span className="skill-graph-track" aria-hidden="true">
            <span style={{ width: `${Math.max(18, Math.round((item.count / max) * 100))}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
