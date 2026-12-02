"use client";

import { useState } from "react";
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
              <tr key={account.id} className="border-t border-white/10">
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
