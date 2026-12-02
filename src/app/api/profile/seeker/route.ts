import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { completenessScore } from "@/lib/json";
import { refreshSeekerVerification } from "@/lib/verification";
import { redirectToPath } from "@/lib/request-origin";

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
  const salaryMin = Number(form.get("salaryMin") || 0) || null;
  const completeness = completenessScore({ headline, bio, skills, resumeText, salaryMin, locations });
  await prisma.seekerProfile.upsert({
    where: { userId: user.id },
    update: {
      headline,
      bio,
      skills: JSON.stringify(skills),
      locations: JSON.stringify(locations),
      experienceJson: JSON.stringify(experience),
      educationJson: JSON.stringify(education),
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
      resumeText,
      salaryMin,
      completeness,
    },
  });
  await refreshSeekerVerification(user.id);
  return redirectToPath("/seeker");
}
