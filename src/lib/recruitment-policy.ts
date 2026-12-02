export const RECRUITMENT_TASK_KINDS = [
  "interview",
  "assessment",
  "document",
  "contract",
  "code_of_conduct",
] as const;

export type RecruitmentTaskKind = (typeof RECRUITMENT_TASK_KINDS)[number];
const STAGE_ORDER = [
  "applied",
  "shortlisted",
  "interview_invited",
  "interviewed",
  "performance_review",
  "documents",
  "contract",
  "onboarding",
  "hired",
];

export function isRecruitmentTaskKind(value: unknown): value is RecruitmentTaskKind {
  return typeof value === "string" && RECRUITMENT_TASK_KINDS.some((kind) => kind === value);
}

export function stageForRecruitmentTask(kind: RecruitmentTaskKind) {
  switch (kind) {
    case "interview":
      return "interview_invited";
    case "assessment":
      return "performance_review";
    case "document":
      return "documents";
    case "contract":
      return "contract";
    case "code_of_conduct":
      return "onboarding";
  }
}

export function advanceApplicationStage(current: string, requested: string) {
  if (current === "rejected" || current === "hired") return current;
  const currentIndex = STAGE_ORDER.indexOf(current);
  const requestedIndex = STAGE_ORDER.indexOf(requested);
  if (requestedIndex < 0) return current;
  if (currentIndex < 0 || requestedIndex > currentIndex) return requested;
  return current;
}
