import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { OpsMenu } from "@/components/ops-menu";

type Section = { href: string; label: string; download?: boolean; excel?: string };

export function FlBrand({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="fl-brand">
      <Image src="/raccoon-icon.png" alt="" width={38} height={38} className="fl-mark" />
      <div>
        <strong>{title}</strong>
        <span>{detail}</span>
      </div>
    </div>
  );
}

export function FlUser({ name }: { name: string }) {
  const initial = name.trim().charAt(0).toUpperCase() || "R";
  return <p className="fl-user"><span className="fl-avatar" aria-hidden="true">{initial}</span><span className="fl-user-name">{name}</span></p>;
}

export function OpsShell({
  role,
  name,
  sections,
  action,
  query = "",
  preserve = {},
  placeholder = "Search",
  children,
}: {
  role: string;
  name: string;
  sections: Section[];
  action?: string;
  query?: string;
  preserve?: Record<string, string>;
  placeholder?: string;
  children: ReactNode;
}) {
  return (
    <main className="fl-app">
      <header className="fl-bar">
        <FlBrand title={role} detail="Workspace" />
        {action ? (
          <form className="fl-search" action={action} method="get">
            {Object.entries(preserve).map(([key, value]) => value ? <input key={key} type="hidden" name={key} value={value} /> : null)}
            <label className="ops-sr" htmlFor="ops-q">Search</label>
            <input id="ops-q" name="q" defaultValue={query} placeholder={placeholder} maxLength={120} />
            <button type="submit">Search</button>
          </form>
        ) : <div className="fl-search-gap" />}
        <FlUser name={name} />
      </header>
      <div className="fl-body">
        <aside className="fl-side">
          <p className="fl-side-label">Dashboard</p>
          <OpsMenu sections={sections} label={`${role} sections`} />
        </aside>
        <div className="fl-main">{children}</div>
      </div>
    </main>
  );
}

export function OpsMetrics({ items }: { items: Array<{ label: string; value: string; detail?: string; tone?: "good" | "pending" | "issue" | "neutral" }> }) {
  return (
    <section className="ops-metrics" aria-label="Summary">
      {items.map((item) => (
        <article key={item.label} className={item.tone ? `is-${item.tone}` : undefined}>
          <span>{item.label}</span>
          <strong>{item.value}</strong>
          {item.detail ? <small>{item.detail}</small> : null}
        </article>
      ))}
    </section>
  );
}

export function OpsConfirm({
  action,
  fields,
  consequence,
  cancelHref,
}: {
  action: string;
  fields: Record<string, string>;
  consequence: string;
  cancelHref: string;
}) {
  return (
    <form method="post" action={action} className="ops-confirm">
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <input type="hidden" name="confirm" value="yes" />
      <p>{consequence}</p>
      <label>
        Reason
        <textarea name="reason" required minLength={8} maxLength={500} rows={3} placeholder="What happened, and why this action is right" />
      </label>
      <div className="ops-confirm-actions">
        <button type="submit">Confirm and save</button>
        <Link href={cancelHref}>Cancel</Link>
      </div>
    </form>
  );
}
