"use client";

import { useState, type ReactNode } from "react";

const TABS = [
  ["chat", "Chat"],
  ["files", "Files"],
  ["milestones", "Milestones"],
] as const;

export function WorkspacePanels({
  chat,
  files,
  milestones,
}: {
  chat: ReactNode;
  files: ReactNode;
  milestones: ReactNode;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("chat");
  const panes = { chat, files, milestones };
  return (
    <div className="workspace-panels">
      <div className="workspace-tablist" role="tablist" aria-label="Workspace">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? "is-active" : ""}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {TABS.map(([id]) => (
        <section key={id} role="tabpanel" className={tab === id ? "workspace-pane is-active" : "workspace-pane"}>
          {panes[id]}
        </section>
      ))}
    </div>
  );
}
