export type ApplicationRequirement = "identity" | "bio" | "cv" | "connection";

export const APPLICATION_STAGES = [
  "applied",
  "shortlisted",
  "interview_invited",
  "interviewed",
  "performance_review",
  "documents",
  "contract",
  "onboarding",
  "hired",
  "rejected",
] as const;
export type ApplicationStage = (typeof APPLICATION_STAGES)[number];

export function isApplicationStage(value: unknown): value is ApplicationStage {
  return typeof value === "string" && APPLICATION_STAGES.some((stage) => stage === value);
}

export function getApplicationRequirements(input: {
  hasVerifiedIdentity: boolean;
  hasCompletedBio: boolean;
  hasUploadedCv: boolean;
  hasPaidConnection: boolean;
}): ApplicationRequirement[] {
  return [
    ...(!input.hasVerifiedIdentity ? ["identity" as const] : []),
    ...(!input.hasCompletedBio ? ["bio" as const] : []),
    ...(!input.hasUploadedCv ? ["cv" as const] : []),
    ...(!input.hasPaidConnection ? ["connection" as const] : []),
  ];
}
