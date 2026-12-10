"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type PricingAccountState = {
  role: string | null;
  access: { planLabel: string | null; remaining: number } | null;
  error: string;
};

const guest: PricingAccountState = { role: null, access: null, error: "" };

let pending: Promise<PricingAccountState> | null = null;

function loadPricingAccount() {
  if (!pending) {
    const params = new URLSearchParams(window.location.search);
    const reference = params.get("reference") || params.get("trxref") || "";
    const error = (params.get("error") || "").slice(0, 240);
    const query = reference ? `?reference=${encodeURIComponent(reference)}` : "";
    pending = fetch(`/api/subscriptions/status${query}`, { credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : guest))
      .then((body: { role?: string | null; access?: PricingAccountState["access"] }) => ({
        role: body.role ?? null,
        access: body.access ?? null,
        error,
      }))
      .catch(() => ({ ...guest, error }));
  }
  return pending;
}

function usePricingAccount() {
  const [state, setState] = useState<PricingAccountState>(guest);
  useEffect(() => {
    let live = true;
    const start = () => {
      void loadPricingAccount().then((value) => {
        if (live) setState(value);
      });
    };
    const params = new URLSearchParams(window.location.search);
    const urgent = Boolean(params.get("reference") || params.get("trxref") || params.get("error"));
    if (urgent) {
      start();
      return () => {
        live = false;
      };
    }
    const id = window.setTimeout(start, 1200);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, []);
  return state;
}

export function PricingStatus() {
  const account = usePricingAccount();
  return (
    <>
      {account.error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{account.error}</p> : null}
      {account.access ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{account.access.planLabel} · {account.access.remaining.toLocaleString()} applications left</p> : null}
    </>
  );
}

export function PricingPlanAction({ planId }: { planId: string }) {
  const account = usePricingAccount();
  if (account.role === "seeker") {
    return (
      <form action="/api/subscriptions" method="post">
        <input type="hidden" name="plan" value={planId} />
        <button type="submit">Subscribe</button>
      </form>
    );
  }
  return <Link href={account.role ? "/seeker" : "/register?role=seeker"} prefetch={false}>Start as talent</Link>;
}
