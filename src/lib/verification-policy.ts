export function isEligibleForSeekerVerification(input: {
  hasSampleProject: boolean;
  hasCv: boolean;
  hasSkillFit: boolean;
  hasPaidConnection: boolean;
}) {
  return input.hasSampleProject && input.hasCv && input.hasSkillFit && input.hasPaidConnection;
}

export function isSeekerVerified(
  seeker?: { verifiedAt?: Date | null } | null,
  _kycStatus?: string | null,
) {
  return Boolean(seeker?.verifiedAt);
}

export function isEmployerVerified(kycStatus?: string | null) {
  return kycStatus === "verified";
}

export function isAccountVerified(account?: {
  role?: string | null;
  kycStatus?: string | null;
  seeker?: { verifiedAt?: Date | null } | null;
} | null) {
  return account?.role === "admin" ||
    (account?.role === "seeker" && isSeekerVerified(account.seeker, account.kycStatus)) ||
    (account?.role === "employer" && isEmployerVerified(account.kycStatus));
}
