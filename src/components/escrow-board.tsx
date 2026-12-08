import Link from "next/link";
import { escrowStatusLabel, type EscrowStatus } from "@/lib/project-loop";

export function EscrowBoard({
  title,
  note,
  rows,
}: {
  title: string;
  note: string;
  rows: Array<{ id: string; label: string; status: EscrowStatus; amount: string; href?: string }>;
}) {
  return (
    <section className="surface-card escrow-board" aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-slate-600">{note}</p>
      {rows.length === 0 ? <p className="mt-3 text-sm text-slate-500">No escrow records yet.</p> : (
        <ul className="escrow-list">
          {rows.map((row) => (
            <li key={row.id}>
              <span>{row.href ? <Link className="quiet-link" href={row.href}>{row.label}</Link> : row.label}</span>
              <strong>{row.amount}</strong>
              <em>{escrowStatusLabel(row.status)}</em>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
