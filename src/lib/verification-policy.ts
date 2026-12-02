export function isEligibleForSeekerVerification(kycStatus: string, hasPaidConnection: boolean) {
  return kycStatus === "verified" && hasPaidConnection;
}

export function isSeekerVerified(
  seeker?: { verifiedAt?: Date | null } | null,
  kycStatus?: string | null,
) {
  return kycStatus === "verified" && Boolean(seeker?.verifiedAt);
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
