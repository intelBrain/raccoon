"use client";

import { useState, type FormEvent } from "react";

export function BusinessEmailPanel({ mailbox, inboundConfigured = false }: { mailbox: string | null; inboundConfigured?: boolean }) {
  const [address, setAddress] = useState(mailbox ?? "");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function createMailbox() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/mailboxes", { method: "POST" });
      const result = await response.json() as { address?: string; error?: string; inbound?: boolean };
      if (!response.ok || !result.address) throw new Error(result.error || "Could not create a Raccoon email.");
      setAddress(result.address);
      setMessage(result.inbound
        ? "This address can be used on business documents. Inbound mail to this address is accepted."
        : "This address can be used on business documents. Inbound mail is not configured.");
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create a Raccoon email.");
    } finally {
      setBusy(false);
    }
  }

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/verification/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const result = await response.json() as { error?: string; delivered?: boolean };
      if (!response.ok) throw new Error(result.error || "Could not send the code.");
      setMessage(result.delivered ? "Code sent to that email." : "Mail delivery is not configured, so the code was recorded only in the local server log.");
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Could not send the code.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/verification/email/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const result = await response.json() as { address?: string; error?: string };
      if (!response.ok || !result.address) throw new Error(result.error || "Could not confirm the code.");
      setMessage(`${result.address} is verified for this business.`);
      setCode("");
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : "Could not confirm the code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      <div>
        <p className="text-sm font-medium">Raccoon email</p>
        <p className="mt-1 text-sm text-slate-500">
          {address
            ? inboundConfigured
              ? `${address} can be used on business documents. Inbound mail to this address is accepted.`
              : `${address} can be used on business documents. Inbound mail is not configured.`
            : "Create an address on the Raccoon domain for external business use."}
        </p>
        {address ? null : <button type="button" disabled={busy} onClick={() => void createMailbox()} className="button-primary mt-3 rounded-xl px-4 py-2 text-sm font-semibold">Create Raccoon email</button>}
      </div>
      <form className="grid gap-2 sm:grid-cols-[1fr_auto]" onSubmit={(event) => void sendCode(event)}>
        <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email that should receive the code" className="theme-input rounded-xl border px-3 py-2 text-sm" />
        <button disabled={busy} className="rounded-xl border px-3 text-sm font-semibold">Send code</button>
      </form>
      <form className="grid gap-2 sm:grid-cols-[8rem_auto]" onSubmit={(event) => void confirmCode(event)}>
        <input required inputMode="numeric" pattern="\d{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} placeholder="6-digit code" className="theme-input rounded-xl border px-3 py-2 text-sm" />
        <button disabled={busy} className="rounded-xl border px-3 text-sm font-semibold">Verify email</button>
      </form>
      {message ? <p className="text-sm text-emerald-700" role="status">{message}</p> : null}
      {error ? <p className="text-sm text-rose-700" role="alert">{error}</p> : null}
    </div>
  );
}
