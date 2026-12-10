import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { completenessScore } from "@/lib/json";
import { refreshSeekerVerification } from "@/lib/verification";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { parseCareerStage } from "@/lib/pathways";
import { getPathwaySettings } from "@/lib/pathways-store";
import { hasSkillFit, parseProfileSalary, parseSeekerProject, skillFitPoints } from "@/lib/profile-policy";
import { parseJson } from "@/lib/json";
import { parseChosenSkills } from "@/lib/skill-catalog";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return redirectToPath("/seeker?profileError=origin#seeker-profile");
  const user = await requireUser();
  if (user.role !== "seeker") {
    return redirectToPath("/seeker?error=Only%20job%20seekers%20can%20update%20this%20profile.");
  }
  const form = await request.formData();
  const existingSkills = parseJson<string[]>(user.seeker?.skills ?? "[]", []);
  let skills: string[];
  try {
    skills = parseChosenSkills(String(form.get("skills") || "").split(","), existingSkills);
  } catch (error) {
    const message = error instanceof Error && error.message.includes("20") ? "Choose at most 20 skills." : "Choose skills from the list.";
    return redirectToPath(`/seeker?profileError=${encodeURIComponent(message)}#seeker-profile`);
  }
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
  const storedResume = user.seeker
    ? await prisma.seekerProfile.findUnique({ where: { userId: user.id }, select: { resumeText: true } })
    : null;
  const resumeText = storedResume?.resumeText ?? "";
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
  const pathways = await getPathwaySettings();
  const stage = parseCareerStage(form.get("careerStage"));
  const careerUpdate = pathways.studentPath && stage ? { careerStage: stage } : {};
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
      ...careerUpdate,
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
      ...careerUpdate,
    },
  });
  await refreshSeekerVerification(user.id);
  return redirectToPath("/seeker");
}
