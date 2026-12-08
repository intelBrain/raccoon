"use client";

import dynamic from "next/dynamic";
import type { GuidePair } from "@/lib/guide-match";

const HelpChat = dynamic(() => import("@/components/help-chat").then((mod) => mod.HelpChat));

export function HelpChatClient({ pairs }: { pairs: readonly GuidePair[] }) {
  return <HelpChat pairs={pairs} />;
}
