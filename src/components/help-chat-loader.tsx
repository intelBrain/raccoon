import { HelpChat } from "@/components/help-chat";
import { getGuidePairs } from "@/lib/guide-store";

export async function HelpChatLoader() {
  const pairs = await getGuidePairs();
  return <HelpChat pairs={pairs} />;
}
