"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LocalizedTimestamp } from "@/components/localized-timestamp";
import { AdminGoldBadge } from "@/components/verified-badge";
import { DepartmentAdminCredentials } from "@/components/department-admin-credentials";
import { PasswordField } from "@/components/password-field";
import type { DepartmentRecord } from "@/lib/department-types";

type PendingEmailIdentity = {
  id: string;
  email: string;
  name: string;
  department: string;
  createdAt: string;
};

export function AdminDepartmentManagement({
  departments,
  managedDepartments,
  canManageAdmins,
  canCreateAccounts,
  directoryError,
}: {
  departments: DepartmentRecord[];
  managedDepartments: DepartmentRecord[];
  canManageAdmins: boolean;
  canCreateAccounts: boolean;
  directoryError: string | null;
}) {
  const router = useRouter();
  const [identityName, setIdentityName] = useState("");
  const [identityEmail, setIdentityEmail] = useState("");
  const [identityDepartment, setIdentityDepartment] = useState<string>(managedDepartments[0]?.id ?? "");
  const [pendingEmails, setPendingEmails] = useState<PendingEmailIdentity[]>([]);
  const [selectedIdentityId, setSelectedIdentityId] = useState("");
  const [password, setPassword] = useState("");
  const [loadingEmails, setLoadingEmails] = useState(canCreateAccounts);
  const [emailBusy, setEmailBusy] = useState(false);
  const [credentialBusy, setCredentialBusy] = useState(false);
  const [removingEmailId, setRemovingEmailId] = useState("");
  const [createdAccount, setCreatedAccount] = useState<{
    email: string;
    departmentName: string;
    signInPath: string;
  } | null>(null);
  const [emailMessage, setEmailMessage] = useState("");
  const [emailError, setEmailError] = useState("");
  const [credentialError, setCredentialError] = useState("");
  const [credentialMessage, setCredentialMessage] = useState("");

  const selectedIdentity = pendingEmails.find((identity) => identity.id === selectedIdentityId) ?? null;

  useEffect(() => {
    if (!canCreateAccounts) return;
    let active = true;
    async function loadPendingEmails() {
      try {
        const response = await fetch("/api/admin/departments/emails", { cache: "no-store" });
        const result = await response.json() as { identities?: PendingEmailIdentity[]; error?: string };
        if (!response.ok || !result.identities) {
          throw new Error(result.error || "Could not load pending department emails.");
        }
        if (active) setPendingEmails(result.identities);
      } catch (loadError) {
        if (active) setEmailError(loadError instanceof Error ? loadError.message : "Could not load pending department emails.");
      } finally {
        if (active) setLoadingEmails(false);
      }
    }
    void loadPendingEmails();
    return () => { active = false; };
  }, [canCreateAccounts]);

  async function createEmailIdentity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailBusy(true);
    setEmailError("");
    setEmailMessage("");
    setCreatedAccount(null);
    try {
      const response = await fetch("/api/admin/departments/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: identityName, email: identityEmail, department: identityDepartment }),
        cache: "no-store",
      });
      const result = await response.json() as {
        identity?: PendingEmailIdentity;
        error?: string;
      };
      const identity = result.identity;
      if (!response.ok || !identity) {
        throw new Error(result.error || "Could not create the department login email.");
      }
      setPendingEmails((current) => [identity, ...current]);
      setIdentityName("");
      setIdentityEmail("");
      setEmailMessage(`${identity.email} is ready to use when you create its login credentials.`);
    } catch (requestError) {
      setEmailError(requestError instanceof Error ? requestError.message : "Could not create the department login email.");
    } finally {
      setEmailBusy(false);
    }
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedIdentity) return;
    setCredentialBusy(true);
    setCredentialError("");
    setCredentialMessage("");
    setCreatedAccount(null);
    try {
      const response = await fetch("/api/admin/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identityId: selectedIdentity.id, password }),
        cache: "no-store",
      });
      const result = await response.json() as {
        account?: { email: string; department: string };
        signInPath?: string;
        error?: string;
      };
      if (!response.ok || !result.account || !result.signInPath) {
        throw new Error(result.error || "Could not create the department account.");
      }
      const account = result.account;
      const signInPath = result.signInPath;
      const departmentName = managedDepartments.find((item) => item.id === account.department)?.name ?? account.department;
      setCreatedAccount({ email: account.email, departmentName, signInPath });
      setPendingEmails((current) => current.filter((identity) => identity.id !== selectedIdentity.id));
      setSelectedIdentityId("");
      setPassword("");
      setCredentialMessage("Login credentials created. Share the password securely; Raccoon does not email it.");
      router.refresh();
    } catch (requestError) {
      setCredentialError(requestError instanceof Error ? requestError.message : "Could not create the department account.");
    } finally {
      setCredentialBusy(false);
    }
  }

  async function removePendingEmail(identity: PendingEmailIdentity) {
    if (!window.confirm(`Remove the pending login email ${identity.email}?`)) return;
    setRemovingEmailId(identity.id);
    setEmailError("");
    setEmailMessage("");
    try {
      const response = await fetch("/api/admin/departments/emails", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: identity.id }),
        cache: "no-store",
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not remove the pending email.");
      setPendingEmails((current) => current.filter((item) => item.id !== identity.id));
      if (selectedIdentityId === identity.id) {
        setSelectedIdentityId("");
        setPassword("");
      }
      setEmailMessage(`${identity.email} was removed from the pending list.`);
    } catch (requestError) {
      setEmailError(requestError instanceof Error ? requestError.message : "Could not remove the pending email.");
    } finally {
      setRemovingEmailId("");
    }
  }

  return (
    <div className="space-y-6">
      {directoryError ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="alert">
          <p className="font-semibold">Department directory unavailable</p>
          <p className="mt-1">{directoryError}</p>
          <Link className="mt-3 inline-flex font-semibold underline" href="/admin/departments">Retry</Link>
        </div>
      ) : null}
      {canCreateAccounts ? (
        <section className="department-invite-panel surface-card rounded-2xl p-5">
          <h2 className="font-semibold">Create departmental login emails</h2>
          <p className="mt-1 text-sm text-slate-500">
            Reserve a valid sign-in email for a department admin or staff member, then create its password in the next step. This reserves a login identity; it does not provision an email inbox. Use an address the person can access if email verification or sign-in codes are enabled.
          </p>
          <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={createEmailIdentity}>
            <label className="text-sm">
              <span className="text-slate-500">Staff member name</span>
              <input
                className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
                required
                maxLength={160}
                value={identityName}
                onChange={(event) => setIdentityName(event.target.value)}
              />
            </label>
            <label className="text-sm">
              <span className="text-slate-500">Login email</span>
              <input
                className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                value={identityEmail}
                onChange={(event) => setIdentityEmail(event.target.value)}
              />
            </label>
            <label className="text-sm sm:col-span-2">
              <span className="text-slate-500">Department</span>
              <select
                className="theme-input mt-1 w-full rounded-xl border px-3 py-2"
                value={identityDepartment}
                onChange={(event) => setIdentityDepartment(event.target.value)}
                required
              >
                {managedDepartments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={emailBusy || managedDepartments.length === 0 || Boolean(directoryError)}
                className="button-primary rounded-xl px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
              >
                {emailBusy ? "Creating email identity…" : "Create login email"}
              </button>
            </div>
          </form>
          {emailError ? <p className="mt-4 text-sm text-rose-600" role="alert">{emailError}</p> : null}
          {emailMessage ? <p className="mt-4 text-sm text-emerald-700" role="status">{emailMessage}</p> : null}
          <div className="mt-6">
            <h3 className="font-semibold">Pending department emails</h3>
            {loadingEmails ? <p className="mt-2 text-sm text-slate-500">Loading pending emails…</p> : null}
            {!loadingEmails && pendingEmails.length === 0 ? <p className="mt-2 text-sm text-slate-500">No login emails are waiting for credentials.</p> : null}
            <ul className="mt-3 space-y-3">
              {pendingEmails.map((identity) => (
                <li key={identity.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                  <span className="min-w-0 text-sm">
                    <span className="block font-semibold">{identity.name}</span>
                    <span className="block break-all text-slate-600">{identity.email}</span>
                    <span className="block text-xs text-slate-500">
                      {managedDepartments.find((item) => item.id === identity.department)?.name ?? identity.department}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      className="text-sm font-semibold text-sky-700 underline"
                      onClick={() => {
                        setSelectedIdentityId(identity.id);
                        setPassword("");
                        setCredentialError("");
                        setCredentialMessage("");
                      }}
                    >
                      Set login credentials
                    </button>
                    <button
                      type="button"
                      className="text-sm font-semibold text-rose-700 underline disabled:opacity-60"
                      disabled={removingEmailId === identity.id}
                      onClick={() => void removePendingEmail(identity)}
                    >
                      {removingEmailId === identity.id ? "Removing…" : "Remove"}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {selectedIdentity ? (
            <form className="mt-5 grid gap-3 rounded-xl border border-sky-200 bg-sky-50/60 p-4" onSubmit={createAccount}>
              <div>
                <h3 className="font-semibold">Set credentials for {selectedIdentity.email}</h3>
                <p className="mt-1 text-xs text-slate-600">
                  This login will open the {managedDepartments.find((item) => item.id === selectedIdentity.department)?.name ?? selectedIdentity.department} workspace. Department accounts use the permissions currently assigned to that department.
                </p>
              </div>
              <PasswordField
                label="Temporary password (12+ characters)"
                autoComplete="new-password"
                minLength={12}
                maxLength={1024}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button type="submit" disabled={credentialBusy} className="button-primary min-h-10 rounded-lg px-3 text-sm font-semibold disabled:opacity-60">
                {credentialBusy ? "Creating login…" : "Create login credentials"}
              </button>
              {credentialError ? <p className="text-sm text-rose-700" role="alert">{credentialError}</p> : null}
            </form>
          ) : null}
          {credentialMessage ? <p className="mt-4 text-sm text-emerald-700" role="status">{credentialMessage}</p> : null}
          {createdAccount ? (
            <div className="admin-invite-result mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950" role="status">
              <p className="font-semibold">Department login created</p>
              <p className="mt-1">Login email: <span className="font-medium">{createdAccount.email}</span></p>
              <p>Department: <span className="font-medium">{createdAccount.departmentName}</span></p>
              <p>
                After signing in at <Link className="font-semibold underline" href="/login">Raccoon login</Link>, this account opens the{" "}
                <Link className="font-semibold underline" href={createdAccount.signInPath}>{createdAccount.departmentName} dashboard</Link>.
              </p>
            </div>
          ) : null}
        </section>
      ) : (
        <p className="rounded-xl border border-slate-200 bg-white/70 p-4 text-sm text-slate-500">
          Department account creation and login changes require platform administrator approval.
        </p>
      )}

      <section className="department-directory-grid grid gap-4" aria-label="Departments and administrators">
        {departments.map((item) => (
          <article key={item.id} className="department-directory-card surface-card group rounded-2xl p-5 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sky-50 text-xs font-bold tracking-wide text-sky-800">
                  {item.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()}
                </span>
                <div>
                <h2 className="font-semibold">
                  <Link className="department-dashboard-link group-hover:text-sky-800" href={`/admin/departments/${item.id}`}>{item.name} dashboard <span aria-hidden="true">→</span></Link>
                </h2>
                <p className="mt-1 text-sm text-slate-500">{item.description}</p>
                </div>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                {item.admins.length} {item.admins.length === 1 ? "administrator" : "administrators"}
              </span>
            </div>
            {item.admins.length ? (
              <ul className="mt-4 divide-y divide-slate-200">
                {item.admins.map((admin) => (
                  <li key={admin.userId} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <span className="min-w-0">
                      <span className="flex items-center gap-2 font-medium">{admin.name}<AdminGoldBadge size="sm" /></span>
                      <span className="block truncate text-slate-500">{admin.email}</span>
                      <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${admin.status === "blocked" ? "bg-rose-100 text-rose-800" : admin.status === "suspended" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                        {admin.status ?? "active"}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <LocalizedTimestamp dateTime={admin.createdAt} className="timestamp text-xs text-slate-500" />
                      {canManageAdmins ? (
                        <div className="flex flex-wrap justify-end gap-2">
                          {admin.status === "active" ? (
                            <>
                              <AdminStatusAction userId={admin.userId} status="suspended" label="Suspend" />
                              <AdminStatusAction userId={admin.userId} status="blocked" label="Block" />
                            </>
                          ) : (
                            <AdminStatusAction userId={admin.userId} status="active" label="Restore" />
                          )}
                          <DepartmentAdminCredentials
                            userId={admin.userId}
                            name={admin.name}
                            email={admin.email}
                            department={item.id}
                            departmentName={item.name}
                          />
                        </div>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-500">No department administrators yet.</p>
            )}
          </article>
        ))}
        {departments.length === 0 && !directoryError ? (
          <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            No departments are available for this account.
          </p>
        ) : null}
      </section>
    </div>
  );
}

function AdminStatusAction({ userId, status, label }: { userId: string; status: "active" | "suspended" | "blocked"; label: string }) {
  return (
    <form method="post" action="/api/admin/suspend">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="status" value={status} />
      <input type="hidden" name="returnTo" value="/admin/departments" />
      <button className={`font-semibold ${status === "blocked" ? "text-rose-700" : status === "suspended" ? "text-amber-700" : "text-emerald-700"}`}>
        {label}
      </button>
    </form>
  );
}
