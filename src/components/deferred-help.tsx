"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { GuidePair } from "@/lib/guide-match";

const HelpChatClient = dynamic(() => import("@/components/help-chat-client").then((mod) => mod.HelpChatClient), { ssr: false });

export function DeferredHelp() {
  const [pairs, setPairs] = useState<readonly GuidePair[] | null>(null);
  useEffect(() => {
    const start = () => {
      void fetch("/api/guide")
        .then((response) => (response.ok ? response.json() : null))
        .then((body: GuidePair[] | null) => {
          if (Array.isArray(body)) setPairs(body);
        })
        .catch(() => undefined);
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(start, { timeout: 5000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(start, 3000);
    return () => window.clearTimeout(id);
  }, []);
  if (!pairs) return null;
  return <HelpChatClient pairs={pairs} />;
}
