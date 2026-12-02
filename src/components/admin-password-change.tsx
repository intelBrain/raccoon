"use client";

import { useState, type FormEvent } from "react";
import { PasswordField } from "@/components/password-field";

export function AdminPasswordChange() {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const form = event.currentTarget;
    const fields = new FormData(form);
    const currentPassword = String(fields.get("currentPassword") || "");
    const newPassword = String(fields.get("newPassword") || "");
    const confirmation = String(fields.get("confirmation") || "");
    if (newPassword !== confirmation) {
      setError("New password and confirmation do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/admin/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
        cache: "no-store",
      });
      const result = await response.json() as { updated?: boolean; error?: string };
      if (!response.ok || !result.updated) throw new Error(result.error || "Could not change your password.");
      form.reset();
      setMessage("Password updated. Other active sessions have been signed out.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not change your password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface-card rounded-2xl p-5">
      <h2 className="font-semibold">Change administrator password</h2>
      <p className="mt-1 text-sm text-slate-500">Choose a unique password with at least 12 characters. Changing it signs out other active sessions.</p>
      <form className="mt-5 grid gap-4 sm:max-w-xl" onSubmit={submit}>
        <PasswordField name="currentPassword" label="Current password" autoComplete="current-password" />
        <PasswordField name="newPassword" label="New password" minLength={12} maxLength={1024} autoComplete="new-password" />
        <PasswordField name="confirmation" label="Confirm new password" minLength={12} maxLength={1024} autoComplete="new-password" />
        <div><button disabled={busy} className="button-primary rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-60">{busy ? "Updating…" : "Update password"}</button></div>
      </form>
      {message ? <p className="mt-4 text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="mt-4 text-sm text-rose-600" role="alert">{error}</p> : null}
    </section>
  );
}
