"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminGoldBadge, VerifiedBadge } from "./verified-badge";
import { CloseNavigationMenuOnClick } from "./close-navigation-menu";
import { ShareLinkButton } from "./share-link-button";
import { ThemeToggle } from "./theme-toggle";

export type NavAccount = {
  firstName: string;
  role: string;
  department: string | null;
  home: string;
  platformAdmin: boolean;
  verified: boolean;
};

let pending: Promise<NavAccount | null> | null = null;

function slowLink() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  const type = connection?.effectiveType;
  return Boolean(connection?.saveData || type === "slow-2g" || type === "2g" || type === "3g");
}

function afterFirstPaint() {
  return new Promise<void>((resolve) => {
    const start = () => {
      const wait = slowLink() ? 3500 : 0;
      if (wait) {
        window.setTimeout(resolve, wait);
        return;
      }
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => resolve(), { timeout: 1500 });
        return;
      }
      window.setTimeout(resolve, 800);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
  });
}

export function loadNavAccount() {
  if (!pending) {
    pending = afterFirstPaint()
      .then(() => fetch("/api/auth/nav", { credentials: "same-origin" }))
      .then((response) => (response.ok ? response.json() : { account: null }))
      .then((body: { account?: NavAccount | null }) => body.account ?? null)
      .catch(() => null);
  }
  return pending;
}

function useNavAccount() {
  const [account, setAccount] = useState<NavAccount | null>(null);
  useEffect(() => {
    let live = true;
    void loadNavAccount().then((value) => {
      if (live) setAccount(value);
    });
    return () => {
      live = false;
    };
  }, []);
  return account;
}

export function AccountNavLinks() {
  const account = useNavAccount();
  if (!account) return null;
  return (
    <>
      <Link className="site-nav-link" href={account.home}>Dashboard</Link>
      {account.role === "admin" ? <Link className="site-nav-link" href="/admin/departments">Departments</Link> : null}
    </>
  );
}

export function AccountMenu() {
  const account = useNavAccount();
  const businessHref = account?.role === "employer" ? "/employer" : "/register?role=employer";
  const talentHref = account?.role === "seeker" ? "/seeker" : "/register?role=seeker";
  return (
    <div className="flex items-center gap-2">
      {account ? (
        <span className="hidden max-w-36 items-center gap-1 truncate text-sm font-medium text-slate-600 sm:inline-flex dark:text-slate-300">
          <span className="truncate">{account.firstName}</span>
          {account.role === "admin" ? (
            <AdminGoldBadge size="sm" />
          ) : account.verified ? (
            <VerifiedBadge
              size="sm"
              variant={account.role === "employer" ? "employer" : "seeker"}
              label={account.role === "employer" ? "Verified business" : "Verified talent"}
            />
          ) : null}
        </span>
      ) : null}
      <details className="relative" data-navigation-menu>
        <summary
          className="nav-menu-trigger flex cursor-pointer list-none items-center justify-center [&::-webkit-details-marker]:hidden"
          aria-label="Open menu"
          title="Menu"
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-4 w-4">
            <path d="M5 8h14M5 12h14M5 16h14" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </summary>
        <div className="nav-menu-panel z-30 grid origin-top-right animate-[nav-menu-drop_160ms_ease-out]">
          <nav className="nav-menu-section" aria-label="Shortcuts">
            <Link className="nav-menu-item" href={businessHref}>Business</Link>
            <Link className="nav-menu-item" href={talentHref}>Talent</Link>
            <Link className="nav-menu-item" href="/jobs">Jobs</Link>
            <Link className="nav-menu-item" href="/projects">Projects</Link>
            <Link className="nav-menu-item" href="/pricing">Pricing</Link>
            {account ? <Link className="nav-menu-item" href={account.home}>Dashboard</Link> : <Link className="nav-menu-item" href="/login">Sign in</Link>}
            {account?.role === "admin" ? <Link className="nav-menu-item" href="/admin/departments">Departments</Link> : null}
            {account?.platformAdmin ? <Link className="nav-menu-item" href="/admin/password">Account security</Link> : null}
          </nav>
          <div className="nav-menu-foot">
            <span>Theme</span>
            <ThemeToggle />
          </div>
          {account ? (
            <form action="/api/auth/logout" method="post">
              <button className="nav-menu-item" type="submit">Sign out</button>
            </form>
          ) : (
            <>
              <Link className="nav-menu-item nav-menu-primary create-account-cta" href="/register">Create account</Link>
              <ShareLinkButton />
            </>
          )}
        </div>
      </details>
      <CloseNavigationMenuOnClick />
    </div>
  );
}
