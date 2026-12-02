"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

const CONSENT_COOKIE = "nexus_cookie_consent=";
const CONSENT_EVENT = "nexus-cookie-consent";

function subscribe(callback: () => void) {
  window.addEventListener(CONSENT_EVENT, callback);
  return () => window.removeEventListener(CONSENT_EVENT, callback);
}

function getSnapshot() {
  return !document.cookie.split("; ").some((cookie) => cookie.startsWith(CONSENT_COOKIE));
}

function getServerSnapshot() {
  return false;
}

export function CookieConsent() {
  const visible = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  function choose(value: "accepted" | "rejected") {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `nexus_cookie_consent=${value}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    window.dispatchEvent(new Event(CONSENT_EVENT));
  }

  if (!visible) return null;

  return (
    <aside className="cookie-consent" aria-label="Cookie preferences">
      <div>
        <p className="font-semibold">Your cookie choice</p>
        <p className="mt-1 text-sm leading-6 text-slate-600">
          Essential cookies keep sign-in working. Optional analytics cookies are not active yet;
          your choice is saved for future use. Read our <Link href="/cookie-policy">Cookie Policy</Link> and{" "}
          <Link href="/privacy">Privacy Policy</Link>.
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button type="button" className="cookie-reject" onClick={() => choose("rejected")}>Reject optional</button>
        <button type="button" className="cookie-accept" onClick={() => choose("accepted")}>Accept optional</button>
      </div>
    </aside>
  );
}
