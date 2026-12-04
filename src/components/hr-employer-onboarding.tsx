"use client";

import { useState, type FormEvent } from "react";

const CURRENCIES = ["KES", "USD", "GBP", "EUR", "NGN", "ZAR"];

export function HrEmployerOnboarding() {
  const [directName, setDirectName] = useState("");
  const [directEmail, setDirectEmail] = useState("");
  const [directCompanyName, setDirectCompanyName] = useState("");
  const [directCurrency, setDirectCurrency] = useState("KES");
  const [directPassword, setDirectPassword] = useState("");
  const [directError, setDirectError] = useState("");
  const [directMessage, setDirectMessage] = useState("");
  const [directBusy, setDirectBusy] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [currency, setCurrency] = useState("KES");
  const [setupUrl, setSetupUrl] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteCompanyName, setInviteCompanyName] = useState("");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  const whatsappMessage = setupUrl
    ? [
        `You have been invited to join Raccoon as an employer for ${inviteCompanyName}.`,
        `Login email: ${inviteEmail}`,
        `1. Open this one-time setup link within 24 hours: ${setupUrl}`,
        "2. Create your own password (at least 12 characters).",
        `3. Sign in at ${new URL("/login", setupUrl).toString()} with your email and new password.`,
        "This invitation can only be used once. Please do not forward it.",
      ].join("\n")
    : "";

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDirectBusy(true);
    setDirectError("");
    setDirectMessage("");
    try {
      const response = await fetch("/api/admin/employers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: directName,
          email: directEmail,
          companyName: directCompanyName,
          currency: directCurrency,
          password: directPassword,
        }),
        cache: "no-store",
      });
      const result = await response.json() as { created?: boolean; email?: string; signInUrl?: string; error?: string };
      if (!response.ok || !result.created || !result.email) {
        throw new Error(result.error || "Could not create the employer account.");
      }
      setDirectMessage(`Employer account created for ${result.email}. Sign-in: ${new URL(result.signInUrl || "/login", window.location.origin).toString()}. Share the password you set through a separate secure channel.`);
      setDirectName("");
      setDirectEmail("");
      setDirectCompanyName("");
      setDirectPassword("");
    } catch (requestError) {
      setDirectError(requestError instanceof Error ? requestError.message : "Could not create the employer account.");
    } finally {
      setDirectBusy(false);
    }
  }

  async function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setStatus("");
    setSetupUrl("");
    setExpiresAt(null);
    try {
      const response = await fetch("/api/admin/departments/human-resources/employer-invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, companyName, currency }),
        cache: "no-store",
      });
      const result = await response.json() as { setupPath?: string; expiresAt?: number; error?: string };
      if (!response.ok || !result.setupPath || !result.expiresAt) {
        throw new Error(result.error || "Could not create the employer invite.");
      }
      const url = new URL(result.setupPath, window.location.origin);
      if (url.origin !== window.location.origin || url.pathname !== "/employer/setup" || !url.hash) {
        throw new Error("The setup link could not be created for this application address.");
      }
      setSetupUrl(url.toString());
      setInviteEmail(email.trim());
      setInviteCompanyName(companyName.trim());
      setExpiresAt(result.expiresAt);
      setName("");
      setEmail("");
      setCompanyName("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not create the employer invite.");
    } finally {
      setBusy(false);
    }
  }

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setStatus("Invite message copied. Paste it into WhatsApp.");
    } catch (copyError) {
      console.error("Could not copy the HR employer invite:", copyError);
      setStatus("Copy failed. Use Share via WhatsApp or select and copy the invite link.");
    }
  }

  return (
    <section className="workspace-panel surface-card rounded-2xl p-5">
      <p className="eyebrow-label">ONBOARD A HIRING TEAM</p>
      <h2 className="mt-1 text-lg font-semibold">Create employer account</h2>
      <p className="mt-1 text-sm text-slate-500">
        Create the employer profile and login immediately. Choose a temporary password and share it separately; it is never emailed or shown again after account creation.
      </p>
      <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={createAccount}>
        <label className="text-sm">
          <span className="text-slate-500">Contact name</span>
          <input required minLength={2} maxLength={160} value={directName} onChange={(event) => setDirectName(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Employer login email</span>
          <input required type="email" maxLength={254} value={directEmail} onChange={(event) => setDirectEmail(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Company name</span>
          <input required minLength={2} maxLength={200} value={directCompanyName} onChange={(event) => setDirectCompanyName(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Default salary currency</span>
          <select value={directCurrency} onChange={(event) => setDirectCurrency(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
            {CURRENCIES.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="text-slate-500">Initial password (at least 12 characters)</span>
          <input required type="password" minLength={12} maxLength={1024} autoComplete="new-password" value={directPassword} onChange={(event) => setDirectPassword(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={directBusy} className="button-primary rounded-xl px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60">
            {directBusy ? "Creating account…" : "Create employer login"}
          </button>
        </div>
      </form>
      {directError ? <p className="mt-4 text-sm text-rose-600" role="alert">{directError}</p> : null}
      {directMessage ? <p className="mt-4 break-words text-sm text-emerald-700" role="status">{directMessage}</p> : null}
      <details className="admin-pair mt-6 p-4">
        <summary className="cursor-pointer font-semibold">Use a self-service setup link instead</summary>
        <div className="mt-4">
      <h3 className="text-sm font-semibold">Invite an employer</h3>
      <p className="mt-1 text-sm text-slate-500">
        Create the employer and company profile. Share a one-time link; they set their own password before signing in. The link expires after 24 hours.
      </p>
      <p className="mt-2 text-sm text-slate-500">
        Once the employer has completed setup, refresh this page to add them to the job-posting employer list.
      </p>
      <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={createInvite}>
        <label className="text-sm">
          <span className="text-slate-500">Contact name</span>
          <input required minLength={2} maxLength={160} value={name} onChange={(event) => setName(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Employer login email</span>
          <input required type="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Company name</span>
          <input required minLength={2} maxLength={200} value={companyName} onChange={(event) => setCompanyName(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
        </label>
        <label className="text-sm">
          <span className="text-slate-500">Default salary currency</span>
          <select value={currency} onChange={(event) => setCurrency(event.target.value)} className="theme-input mt-1 w-full rounded-xl border px-3 py-2">
            {CURRENCIES.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className="button-primary rounded-xl px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60">
            {busy ? "Creating invite…" : "Create employer invite"}
          </button>
        </div>
      </form>
      {error ? <p className="mt-4 text-sm text-rose-600" role="alert">{error}</p> : null}
      {setupUrl ? (
        <div className="admin-invite-result mt-4 rounded-xl border p-4 text-sm">
          <p className="font-semibold">Employer invite ready to share</p>
          <p className="mt-1">Login email: <span className="font-medium">{inviteEmail}</span></p>
          <a className="mt-1 block break-all font-mono text-xs underline" href={setupUrl} target="_blank" rel="noopener noreferrer">{setupUrl}</a>
          {expiresAt ? <p className="mt-2 text-xs">Expires {new Date(expiresAt * 1000).toLocaleString()} in your time zone.</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <a className="whatsapp-share-button" href={`https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`} target="_blank" rel="noopener noreferrer">
              Share via WhatsApp
            </a>
            <button type="button" className="admin-action-button" onClick={copyMessage}>Copy invite message</button>
          </div>
          {status ? <p className="mt-2 text-xs" role="status">{status}</p> : null}
          <p className="mt-2 text-xs">Passwords are never sent through WhatsApp. The employer must create a private password using this one-time invitation.</p>
        </div>
      ) : null}
        </div>
      </details>
    </section>
  );
}
