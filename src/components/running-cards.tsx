import type { ReactNode } from "react";

export function RunningCards({
  children,
  seconds,
  label,
}: {
  children: ReactNode;
  seconds: number;
  label: string;
}) {
  return (
    <div className="running-cards" role="region" aria-label={label}>
      <div className="running-track" style={{ animationDuration: `${seconds}s` }}>
        <div className="running-set">{children}</div>
        <div className="running-set" aria-hidden="true" inert>{children}</div>
      </div>
    </div>
  );
}
