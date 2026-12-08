export const CAREER_STAGES = ["professional", "student", "early-career"] as const;
export type CareerStage = (typeof CAREER_STAGES)[number];

export type PathwaySettings = {
  studentPath: boolean;
  teamProjects: boolean;
  firstJobs: boolean;
  outcomeGallery: boolean;
};

const DEFAULT_SETTINGS: PathwaySettings = {
  studentPath: true,
  teamProjects: true,
  firstJobs: true,
  outcomeGallery: true,
};

export function parseCareerStage(value: unknown): CareerStage | null {
  if (value === "student" || value === "early-career" || value === "professional") return value;
  return null;
}

export function careerStageLabel(stage: string) {
  if (stage === "student") return "Student";
  if (stage === "early-career") return "Early career / first job";
  return "Working";
}

export function parseTeamSize(value: unknown) {
  const raw = typeof value === "number" ? value : Number(typeof value === "string" ? value.trim() : "");
  if (!Number.isInteger(raw) || raw < 1 || raw > 4) return 1;
  return raw;
}

export function parsePaymentSplit(value: unknown, teamSize: number) {
  if (teamSize <= 1) return "leader";
  return value === "equal" ? "equal" : "leader";
}

export function parseExperienceFit(value: unknown) {
  return value === "first-project" || value === "yes" || value === true ? "first-project" : "any";
}

export function parseShowTeamNames(value: unknown) {
  if (value === false || value === "no" || value === "0") return false;
  return true;
}

export function isJuniorRole(job: { openToFirstProject: boolean; experienceLevel: string }) {
  return job.openToFirstProject || job.experienceLevel === "intern" || job.experienceLevel === "junior";
}

export function preferFirstProjects<T extends { experienceFit: string }>(items: T[], stage: string) {
  if (stage !== "student" && stage !== "early-career") return items;
  return [...items].sort((left, right) => Number(right.experienceFit === "first-project") - Number(left.experienceFit === "first-project"));
}

export function readPathwaySettings(flag: { enabled: boolean; payload: string } | null): PathwaySettings {
  if (!flag || !flag.enabled) return flag ? { studentPath: false, teamProjects: false, firstJobs: false, outcomeGallery: false } : DEFAULT_SETTINGS;
  let payload: Partial<PathwaySettings> = {};
  try {
    const parsed = JSON.parse(flag.payload) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) payload = parsed as Partial<PathwaySettings>;
  } catch {
    payload = {};
  }
  return {
    studentPath: payload.studentPath !== false,
    teamProjects: payload.teamProjects !== false,
    firstJobs: payload.firstJobs !== false,
    outcomeGallery: payload.outcomeGallery !== false,
  };
}

export function pathwayProgress(input: { projectsStarted: number; verifiedCards: number }) {
  const started = input.projectsStarted > 0;
  const card = input.verifiedCards > 0;
  const visible = input.verifiedCards >= 2;
  const next = !started
    ? "Apply to a project with a clear scope. That is the first step."
    : !card
      ? "Finish the project with the business. Both sides mark it complete, then the verified Outcome Card appears."
      : input.verifiedCards < 2
        ? "You have a verified Outcome Card. One more finished project makes the first-job roles easier to see."
        : "Your verified work is on your profile. Junior-friendly roles can use it.";
  return {
    steps: [
      { label: "Complete projects", done: started },
      { label: "Build verified Outcome Cards", done: card },
      { label: "Become more visible for jobs", done: visible },
    ],
    next,
  };
}
