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
    <section className="admin-panel">
      <h2>Password</h2>
      <p className="admin-note">Choose a unique password with at least 12 characters. Changing it signs out other active sessions.</p>
      <form className="admin-stack" onSubmit={submit}>
        <PasswordField name="currentPassword" label="Current password" autoComplete="current-password" />
        <PasswordField name="newPassword" label="New password" minLength={12} maxLength={1024} autoComplete="new-password" />
        <PasswordField name="confirmation" label="Confirm new password" minLength={12} maxLength={1024} autoComplete="new-password" />
        <button type="submit" disabled={busy} className="button-primary">{busy ? "Updating…" : "Update password"}</button>
      </form>
      {message ? <p className="admin-flash is-good" role="status">{message}</p> : null}
      {error ? <p className="admin-flash is-issue" role="alert">{error}</p> : null}
    </section>
  );
}
