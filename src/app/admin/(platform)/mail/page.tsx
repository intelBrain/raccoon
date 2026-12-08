import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser, isPlatformAdmin } from "@/lib/auth";
import { smtpIsConfigured } from "@/lib/email";

export const dynamic = "force-dynamic";

export default async function AdminMailPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string; error?: string; mailbox?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!isPlatformAdmin(user)) redirect("/admin/departments");
  const query = await searchParams;
  const ready = smtpIsConfigured();

  return (
    <div className="admin-stack mx-auto grid max-w-3xl gap-4 px-4 py-8">
      <header>
        <p className="text-sm text-slate-500">Platform</p>
        <h1 className="text-3xl font-semibold">Mail</h1>
        <p className="mt-2 text-sm text-slate-600">{ready ? "Email delivery is on. Messages leave through the configured SMTP server." : "SMTP is not configured, so messages are stored as drafts in the server log and are not delivered."}</p>
      </header>
      {query.sent ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Email sent.</p> : null}
      {query.mailbox ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Mailbox {query.mailbox} is ready.</p> : null}
      {query.error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{query.error}</p> : null}
      <form className="surface-card grid gap-3" action="/api/admin/mail" method="post">
        <h2 className="text-lg font-semibold">Send an email</h2>
        <input type="hidden" name="action" value="send" />
        <label className="grid gap-1 text-sm">To<input name="to" type="email" required maxLength={254} /></label>
        <label className="grid gap-1 text-sm">Subject<input name="subject" required maxLength={120} /></label>
        <label className="grid gap-1 text-sm">Message<textarea name="body" required maxLength={4000} rows={6} /></label>
        <button className="button-primary min-h-11 w-fit rounded-full px-4 text-sm" type="submit">Send</button>
      </form>
      <form className="surface-card grid gap-3" action="/api/admin/mail" method="post">
        <h2 className="text-lg font-semibold">Create a Raccoon mailbox</h2>
        <p className="text-sm text-slate-600">Creates an address on the Raccoon domain for an existing account.</p>
        <input type="hidden" name="action" value="mailbox" />
        <label className="grid gap-1 text-sm">Account email<input name="accountEmail" type="email" required maxLength={254} /></label>
        <label className="grid gap-1 text-sm">Name on the address<input name="label" required maxLength={40} placeholder="Finance" /></label>
        <button className="button-primary min-h-11 w-fit rounded-full px-4 text-sm" type="submit">Create mailbox</button>
      </form>
      <p className="text-sm"><Link className="quiet-link" href="/admin">Back to control</Link></p>
    </div>
  );
}
