"use client";

import { useState, type FormEvent } from "react";
import { Badge, Card } from "@/components/ui";

type Account = {
  id: string;
  name: string;
  email: string;
  role: "seeker" | "employer";
  kycStatus: string;
  status: string;
  walletBalance: number;
  walletCurrency: string;
};

export function AdminUserAccounts({ accounts }: { accounts: Account[] }) {
  const [open, setOpen] = useState(false);
  const seekers = accounts.filter((account) => account.role === "seeker");
  const employers = accounts.filter((account) => account.role === "employer");

  return (
    <Card className="admin-screen-only moderation-view-font">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">User accounts</h2>
          <p className="mt-1 text-sm text-slate-500">Manage job seekers and employer accounts.</p>
        </div>
        <button
          type="button"
          className="admin-action-button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? "Hide user accounts" : "View user accounts"}
          <span aria-hidden="true">{open ? "−" : "+"}</span>
        </button>
      </div>
      {open ? (
        <div className="mt-6 space-y-8">
          <AccountGroup title="Job seekers" accounts={seekers} />
          <AccountGroup title="Employers" accounts={employers} />
        </div>
      ) : null}
    </Card>
  );
}

function AccountGroup({ title, accounts }: { title: string; accounts: Account[] }) {
  return (
    <section>
      <div className="mb-3 flex items-center gap-2">
        <h3 className="font-semibold">{title}</h3>
        <Badge>{accounts.length}</Badge>
      </div>
      <div className="overflow-x-auto text-sm">
        <table className="w-full text-left">
          <thead className="text-slate-500">
            <tr>
              <th className="py-3 pr-4">Name</th>
              <th className="pr-4">Email</th>
              <th className="pr-4">KYC</th>
              <th className="pr-4">Status</th>
              <th className="pr-4">Wallet</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <tr key={account.id}>
                <td className="py-3 pr-4 font-medium">{account.name}</td>
                <td className="pr-4">{account.email}</td>
                <td className="pr-4 capitalize">{account.kycStatus}</td>
                <td className="pr-4">
                  <code className={`rounded-full px-2 py-1 font-mono text-xs ${account.status === "blocked" ? "bg-rose-100 text-rose-800" : account.status === "suspended" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                    {account.status}
                  </code>
                </td>
                <td className="pr-4">{account.walletBalance.toLocaleString()} {account.walletCurrency}</td>
                <td className="text-right">
                  <div className="flex justify-end gap-3">
                    <CredentialEditor account={account} />
                    {account.status !== "blocked" ? (
                      <form action="/api/admin/suspend" method="post">
                        <input type="hidden" name="userId" value={account.id} />
                        <input type="hidden" name="status" value="blocked" />
                        <input type="hidden" name="returnTo" value="/admin" />
                        <button className="font-medium text-rose-700 hover:text-rose-800">Block</button>
                      </form>
                    ) : null}
                    <form action="/api/admin/suspend" method="post">
                      <input type="hidden" name="userId" value={account.id} />
                      <input type="hidden" name="status" value={account.status === "active" ? "suspended" : "active"} />
                      <input type="hidden" name="returnTo" value="/admin" />
                      <button className="font-medium text-sky-700 hover:text-sky-800">
                        {account.status === "active" ? "Suspend" : "Restore"}
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
            ))}
            {accounts.length === 0 ? (
              <tr><td colSpan={6} className="py-5 text-slate-500">No {title.toLowerCase()} accounts yet.</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function CredentialEditor({ account }: { account: Account }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/admin/users/${account.id}/credentials`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(form.entries())),
        cache: "no-store",
      });
      const result = await response.json() as { updated?: boolean; error?: string };
      if (!response.ok || !result.updated) throw new Error(result.error || "Could not update user credentials.");
      setMessage("Login details updated; the user has been signed out of existing sessions.");
      window.location.reload();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not update user credentials.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative text-left">
      <button type="button" className="font-medium text-sky-700 hover:text-sky-800" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? "Close editor" : "Edit login"}
      </button>
      {open ? (
        <form className="admin-popover absolute right-0 z-20 mt-2 grid w-72 gap-2 p-3 text-left" onSubmit={save}>
          <label className="text-xs">Name<input required minLength={2} maxLength={160} name="name" defaultValue={account.name} className="theme-input mt-1 w-full rounded-lg border px-2 py-1.5" /></label>
          <label className="text-xs">Email<input required type="email" maxLength={254} name="email" defaultValue={account.email} className="theme-input mt-1 w-full rounded-lg border px-2 py-1.5" /></label>
          <label className="text-xs">Set new password (optional)<input type="password" minLength={12} maxLength={1024} name="password" autoComplete="new-password" className="theme-input mt-1 w-full rounded-lg border px-2 py-1.5" /><span className="mt-1 block text-slate-500">Leave blank to keep the current password.</span></label>
          <button type="submit" disabled={busy} className="button-primary rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-60">{busy ? "Saving…" : "Save login details"}</button>
          {message ? <p role="status" className="text-xs text-emerald-700">{message}</p> : null}
          {error ? <p role="alert" className="text-xs text-rose-700">{error}</p> : null}
        </form>
      ) : null}
    </div>
  );
}
