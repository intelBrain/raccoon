type VerificationVariant = "team" | "seeker" | "employer";

const badgeColors: Record<VerificationVariant, { fill: string; textClass: string; label: string }> = {
  team: { fill: "#c28b00", textClass: "text-amber-700", label: "Raccoon team verified" },
  seeker: { fill: "#16834b", textClass: "text-emerald-700", label: "Verified talent" },
  employer: { fill: "#2563eb", textClass: "text-blue-700", label: "Verified business" },
};

export function VerifiedBadge({
  size = "md",
  variant = "seeker",
  label,
  decorative = false,
}: {
  size?: "sm" | "md";
  variant?: VerificationVariant;
  label?: string;
  decorative?: boolean;
}) {
  const badge = badgeColors[variant];
  const dimension = size === "sm" ? "h-4 w-4" : "h-5 w-5";
  const accessibleLabel = label ?? badge.label;

  return (
    <span
      className={`verified-badge inline-flex items-center gap-1 align-middle ${badge.textClass}`}
      title={decorative ? undefined : accessibleLabel}
      aria-label={decorative ? undefined : accessibleLabel}
      aria-hidden={decorative ? true : undefined}
    >
      <svg viewBox="0 0 24 24" className={`${dimension} shrink-0`} aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill={badge.fill} />
        <path
          d="m6.8 12.2 3.2 3.1 7.3-7.2"
          fill="none"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {size === "md" ? <span className="text-xs font-semibold tracking-wide">Verified</span> : null}
    </span>
  );
}

export function AdminGoldBadge({ size = "md" }: { size?: "sm" | "md" }) {
  return <VerifiedBadge size={size} variant="team" />;
}
