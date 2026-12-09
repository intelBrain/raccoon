export function jobIsListed(job: { status: string; deletedAt?: Date | null; hired: boolean }) {
  return job.status === "open" && !job.deletedAt && !job.hired;
}

export function projectIsListed(project: { status: string; acceptedSeekerId?: string | null }) {
  return project.status === "open" && !project.acceptedSeekerId;
}

export function canReadvertiseJob(job: { status: string; deletedAt?: Date | null; hired: boolean }) {
  return !job.deletedAt && !jobIsListed(job);
}

export function canReadvertiseProject(project: { status: string; acceptedSeekerId?: string | null }) {
  return !projectIsListed(project);
}

export const openJobWhere = {
  status: "open" as const,
  deletedAt: null,
  applications: { none: { stage: "hired" } },
};

export const openProjectWhere = {
  status: "open" as const,
  acceptedSeekerId: null,
};
