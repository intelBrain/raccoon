"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export function ClickTrace() {
  const pathname = usePathname();
  useEffect(() => {
    const body = JSON.stringify({ path: pathname, kind: "view" });
    const send = () => {
      void fetch("/api/audit/clicks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      });
    };
    const id = window.setTimeout(send, 4000);
    return () => window.clearTimeout(id);
  }, [pathname]);
  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("input, textarea, select, option, [data-no-trace]")) return;
      const control = target.closest("a, button");
      if (!control) return;
      const label = control.textContent ?? "";
      const body = JSON.stringify({ path: pathname, label });
      if (body.length > 500) return;
      void fetch("/api/audit/clicks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      });
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [pathname]);
  return null;
}
