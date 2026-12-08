import type { ProjectStatus } from "@/lib/project-loop";

const STEPS: Array<[ProjectStatus, string]> = [
  ["open", "Open"],
  ["accepted", "Accepted"],
  ["in_progress", "In progress"],
  ["completed", "Completed"],
];

export function ProjectStage({ status, action }: { status: ProjectStatus; action: string }) {
  const current = STEPS.findIndex(([id]) => id === status);
  return (
    <div className="workspace-status grid gap-2">
      <ol className="flex flex-wrap gap-2" aria-label="Project stage">
        {STEPS.map(([id, label], index) => {
          const active = index === current;
          const done = current > index;
          const className = status === "cancelled"
            ? "status-badge is-neutral"
            : active && id === "completed"
              ? "status-badge is-good"
              : active
                ? "status-badge is-pending"
                : done
                  ? "status-badge is-good"
                  : "status-badge is-neutral";
          return <li key={id} className={className} aria-current={active ? "step" : undefined}>{label}</li>;
        })}
        {status === "cancelled" ? <li className="status-badge is-issue">Cancelled</li> : null}
      </ol>
      <p className="text-sm text-slate-700">{action}</p>
    </div>
  );
}
