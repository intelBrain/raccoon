"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PasswordField } from "@/components/password-field";
import type { DepartmentId } from "@/lib/department-types";

export function DepartmentAdminCredentials({
  userId,
  name: initialName,
  email: initialEmail,
  department,
  departmentName,
}: {
  userId: string;
  name: string;
  email: string;
  department: DepartmentId;
  departmentName: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function updateCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/admin/departments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, name, email, password, department }),
        cache: "no-store",
      });
      const result = await response.json() as { account?: { email: string }; error?: string };
      if (!response.ok || !result.account) {
        throw new Error(result.error || "Could not update this department login.");
      }
      setEmail(result.account.email);
      setPassword("");
      setMessage("Login updated. Existing sessions were signed out. Share the new credentials securely.");
      router.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not update this department login.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 p-3">
      <summary className="cursor-pointer text-xs font-semibold text-sky-800">
        Manage {departmentName} login
      </summary>
      <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={updateCredentials}>
        <label className="text-xs">
          <span className="text-slate-500">Account name</span>
          <input required maxLength={160} value={name} onChange={(event) => setName(event.target.value)} className="theme-input mt-1 w-full rounded-lg border px-3 py-2" />
        </label>
        <label className="text-xs">
          <span className="text-slate-500">Login email</span>
          <input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="theme-input mt-1 w-full rounded-lg border px-3 py-2" />
        </label>
        <PasswordField
          label="New temporary password (12+ characters)"
          autoComplete="new-password"
          minLength={12}
          maxLength={1024}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          inputClassName="rounded-lg"
        />
        <button type="submit" disabled={busy} className="button-primary min-h-10 rounded-lg px-3 text-xs font-semibold disabled:opacity-60 sm:col-span-2">
          {busy ? "Updating login…" : "Approve and update login"}
        </button>
      </form>
      {message ? <p role="status" className="mt-2 text-xs text-emerald-700">{message}</p> : null}
      {error ? <p role="alert" className="mt-2 text-xs text-rose-700">{error}</p> : null}
    </details>
  );
}
