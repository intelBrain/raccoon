import { HelpChatClient } from "@/components/help-chat-client";
import { getGuidePairs } from "@/lib/guide-store";

export async function HelpChatLoader() {
  const pairs = await getGuidePairs();
  return <HelpChatClient pairs={pairs} />;
}
