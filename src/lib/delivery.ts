export function isGalleryOutcome(outcome: string) {
  return outcome.trim().length >= 40;
}

export function completionSignal(paid: number, cancelled: number) {
  const finished = Math.max(0, Math.floor(paid));
  const stopped = Math.max(0, Math.floor(cancelled));
  if (finished <= 0) return "";
  if (stopped <= 0) return "Every finished project here was paid.";
  const total = finished + stopped;
  return `${finished} of ${total} accepted projects were finished and paid.`;
}

export function verifiedProjectLabel(count: number) {
  const safe = Math.max(0, Math.floor(count));
  return safe === 1 ? "1 verified project" : `${safe} verified projects`;
}

export function contextualNudge(input: { pendingInviteHref: string | null; firstCardHref: string | null; verifiedCards: number }) {
  if (input.pendingInviteHref) {
    return { href: input.pendingInviteHref, text: "A team invited you. Accept to join the workspace." };
  }
  if (input.verifiedCards === 1 && input.firstCardHref) {
    return { href: input.firstCardHref, text: "Your first Outcome Card is ready to share." };
  }
  return null;
}
