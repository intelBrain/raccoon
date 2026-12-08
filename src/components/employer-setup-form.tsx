"use client";

import { useEffect, useState, type FormEvent } from "react";
import { PasswordField } from "@/components/password-field";

type Invite = { email: string; name: string; company_name: string; currency: string; expires_at: number };

export function EmployerSetupForm() {
  const [token, setToken] = useState("");
  const [invite, setInvite] = useState<Invite | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const inviteToken = window.location.hash.slice(1);
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    void Promise.resolve()
      .then(async () => {
        if (!/^[\da-f]{64}$/i.test(inviteToken)) {
          throw new Error("This setup link is incomplete or invalid. Ask HR to create a new invitation.");
        }
        const response = await fetch("/api/employer/setup/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: inviteToken }),
          cache: "no-store",
        });
        const result = await response.json() as Invite & { error?: string };
        if (!response.ok) throw new Error(result.error || "This invitation is invalid or expired.");
        setToken(inviteToken);
        setInvite(result);
      })
      .catch((requestError: unknown) => {
        setError(requestError instanceof Error ? requestError.message : "This invitation could not be verified.");
      })
      .finally(() => setLoading(false));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/employer/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
        cache: "no-store",
      });
      const result = await response.json() as { signInUrl?: string; error?: string };
      if (!response.ok || !result.signInUrl) {
        throw new Error(result.error || "Could not create your business account.");
      }
      window.location.assign(result.signInUrl);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not create your business account.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="mt-5 text-sm text-slate-500" role="status">Verifying invitation…</p>;
  if (!invite) {
    return (
      <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert">
        <p>{error}</p>
        <p className="mt-2">Invitation links expire after 24 hours and can be used once. Ask HR to create a replacement link.</p>
      </div>
    );
  }

  return (
    <>
      <dl className="mt-5 space-y-2 rounded-xl bg-slate-50 p-4 text-sm dark:bg-white/5">
        <div className="flex justify-between gap-3"><dt className="text-slate-500">Name</dt><dd className="font-medium">{invite.name}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-slate-500">Login email</dt><dd className="font-medium">{invite.email}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-slate-500">Company</dt><dd className="font-medium">{invite.company_name}</dd></div>
      </dl>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        <PasswordField
          label="Create password (at least 12 characters)"
          minLength={12}
          maxLength={1024}
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <PasswordField
          name="confirmPassword"
          label="Confirm password"
          minLength={12}
          maxLength={1024}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
        />
        {error ? <p className="text-sm text-rose-600" role="alert">{error}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="button-primary rounded-xl px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "Creating account…" : "Create business account"}
        </button>
      </form>
    </>
  );
}
