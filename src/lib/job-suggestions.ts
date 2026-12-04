export type JobSuggestion = {
  title: string;
  company: string;
  location: string;
  slug: string;
  skills?: string;
};

export function suggestJobs(jobs: JobSuggestion[], query: string, limit = 8) {
  const q = query.trim().toLowerCase();
  const available = jobs.filter((job) => job.title && job.slug);
  if (!q) return { suggestions: available.slice(0, limit), matched: true };
  const ranked = available
    .map((job) => {
      const title = job.title.toLowerCase();
      const company = job.company.toLowerCase();
      const location = job.location.toLowerCase();
      const skills = (job.skills ?? "").toLowerCase();
      const titleScore = title.startsWith(q) ? 2 : title.includes(q) ? 1 : 0;
      const companyScore = company.includes(q) ? 1 : 0;
      const skillsScore = skills.includes(q) ? 1 : 0;
      const locationScore = location.includes(q) ? 1 : 0;
      return { job, titleScore, companyScore, skillsScore, locationScore };
    })
    .filter((item) => item.titleScore || item.companyScore || item.skillsScore || item.locationScore)
    .sort((a, b) =>
      b.titleScore - a.titleScore
      || b.companyScore - a.companyScore
      || b.skillsScore - a.skillsScore
      || b.locationScore - a.locationScore
      || a.job.title.localeCompare(b.job.title));
  if (ranked.length) return { suggestions: ranked.slice(0, limit).map((item) => item.job), matched: true };
  return { suggestions: available.slice(0, limit), matched: false };
}
