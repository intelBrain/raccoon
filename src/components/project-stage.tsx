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
          const className = active
            ? "rounded-full bg-emerald-700 px-3 py-1 text-xs font-semibold text-white"
            : done
              ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900"
              : "rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500";
          return <li key={id} className={className} aria-current={active ? "step" : undefined}>{label}</li>;
        })}
        {status === "cancelled" ? <li className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-950">Cancelled</li> : null}
      </ol>
      <p className="text-sm text-slate-700">{action}</p>
    </div>
  );
}
