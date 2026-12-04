"use client";

import { useMemo, useState } from "react";
import { LocalizedTimestamp } from "@/components/localized-timestamp";

type AuditRow = { id: string; action: string; entity: string; entityId: string | null; ip: string | null; createdAt: string };

const FILTERS = ["All", "Clicks", "Payments", "Sign-in", "Verification", "Social"] as const;

function tone(action: string) {
  if (action.startsWith("ui.click")) return "audit-tone-click";
  if (action.includes("payment") || action.includes("mpesa")) return "audit-tone-payment";
  if (action.includes("login") || action.includes("auth")) return "audit-tone-auth";
  if (action.includes("kyc") || action.includes("verification")) return "audit-tone-verification";
  if (action.includes("social")) return "audit-tone-social";
  return "audit-tone-default";
}

function matches(action: string, filter: (typeof FILTERS)[number]) {
  if (filter === "All") return true;
  if (filter === "Clicks") return action.startsWith("ui.click");
  if (filter === "Payments") return /payment|mpesa|refund/.test(action);
  if (filter === "Sign-in") return /login|auth|otp/.test(action);
  if (filter === "Verification") return /kyc|verification|cv/.test(action);
  return action.includes("social");
}

export function AuditActivity({ rows }: { rows: AuditRow[] }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const visible = useMemo(() => rows.filter((row) => matches(row.action, filter)), [rows, filter]);
  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Recent audit activity</h2>
          <p className="mt-1 text-sm text-slate-500">Sign-in, payments, verification, social changes, and in-app clicks. Passwords, PINs, and receipt codes are not stored in click traces.</p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Audit filters">
          {FILTERS.map((item) => (
            <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className="admin-filter">{item}</button>
          ))}
        </div>
      </div>
      <ol className="mt-4 space-y-2">
        {visible.map((row) => (
          <li key={row.id} className={`audit-row ${tone(row.action)}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{row.action}</p>
              <LocalizedTimestamp dateTime={row.createdAt} className="text-xs text-slate-500" />
            </div>
            <p className="mt-1 text-xs text-slate-500">{row.entity}{row.entityId ? ` · ${row.entityId}` : ""}{row.ip ? ` · ${row.ip}` : ""}</p>
          </li>
        ))}
        {visible.length === 0 ? <li className="audit-row audit-row-empty">No activity in this view yet.</li> : null}
      </ol>
    </div>
  );
}
