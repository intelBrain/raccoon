import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { completenessScore } from "@/lib/json";
import { refreshSeekerVerification } from "@/lib/verification";
import { redirectToPath } from "@/lib/request-origin";
import { hasSkillFit, parseProfileSalary, parseSeekerProject, skillFitPoints } from "@/lib/profile-policy";
import { parseJson } from "@/lib/json";

export async function POST(request: NextRequest) {
  const user = await requireUser();
  if (user.role !== "seeker") {
    return redirectToPath("/seeker?error=Only%20job%20seekers%20can%20update%20this%20profile.");
  }
  const form = await request.formData();
  const skills = String(form.get("skills") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const locations = String(form.get("locations") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const experience = String(form.get("experience") || "")
    .split(/\r?\n/)
    .map((item) => item.trim().slice(0, 500))
    .filter(Boolean)
    .slice(0, 30);
  const education = String(form.get("education") || "")
    .split(/\r?\n/)
    .map((item) => item.trim().slice(0, 500))
    .filter(Boolean)
    .slice(0, 30);
  const headline = String(form.get("headline") || "");
  const bio = String(form.get("bio") || "");
  const resumeText = user.seeker?.resumeText ?? "";
  const salaryMin = parseProfileSalary(form.get("salaryMin"));
  if (salaryMin === undefined) return redirectToPath("/seeker?profileError=salary#seeker-profile");
  const submittedFit = [1, 2, 3].map((index) => String(form.get(`skillFit${index}`) || ""));
  if (submittedFit.some((point) => point.trim()) && !hasSkillFit(submittedFit)) {
    return redirectToPath("/seeker?profileError=skillfit#seeker-profile");
  }
  const skillFit = hasSkillFit(submittedFit) ? skillFitPoints(submittedFit) : [];
  const project = parseSeekerProject({
    title: String(form.get("projectTitle") || ""),
    summary: String(form.get("projectSummary") || ""),
    link: String(form.get("projectLink") || ""),
  });
  if (project === undefined) return redirectToPath("/seeker?profileError=project#seeker-profile");
  const projects = project
    ? [project, ...parseJson<{ title: string; summary: string; link: string }[]>(user.seeker?.projectsJson, []).filter((item) => item.title !== project.title)].slice(0, 3)
    : parseJson<{ title: string; summary: string; link: string }[]>(user.seeker?.projectsJson, []);
  const completeness = completenessScore({
    headline,
    bio,
    skills,
    resumeText,
    salaryMin,
    locations,
    skillFit: skillFit.length === 3,
    project: projects.length > 0,
  });
  await prisma.seekerProfile.upsert({
    where: { userId: user.id },
    update: {
      headline,
      bio,
      skills: JSON.stringify(skills),
      locations: JSON.stringify(locations),
      experienceJson: JSON.stringify(experience),
      educationJson: JSON.stringify(education),
      skillFitJson: JSON.stringify(skillFit),
      projectsJson: JSON.stringify(projects),
      resumeText,
      salaryMin,
      completeness,
    },
    create: {
      userId: user.id,
      headline,
      bio,
      skills: JSON.stringify(skills),
      locations: JSON.stringify(locations),
      experienceJson: JSON.stringify(experience),
      educationJson: JSON.stringify(education),
      skillFitJson: JSON.stringify(skillFit),
      projectsJson: JSON.stringify(projects),
      resumeText,
      salaryMin,
      completeness,
    },
  });
  await refreshSeekerVerification(user.id);
  return redirectToPath("/seeker");
}
