import { NextRequest } from "next/server";
import { audit, requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";
import { parseChosenSkills } from "@/lib/skill-catalog";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return redirectToPath("/seeker/skills?error=origin");
  try {
    const user = await requireUser();
    if (user.role !== "seeker" || !user.seeker) return redirectToPath("/seeker");
    const form = await request.formData();
    const existing = parseJson<string[]>(user.seeker.skills, []);
    const skills = parseChosenSkills(form.getAll("skill"), existing);
    if (skills.length === 0) return redirectToPath("/seeker/skills?error=empty");
    await prisma.seekerProfile.update({
      where: { userId: user.id },
      data: { skills: JSON.stringify(skills) },
    });
    await audit("profile.skills", "SeekerProfile", user.id, user.id, { count: skills.length });
    return redirectToPath("/seeker?skills=saved#seeker-skills");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "Unauthorized") return redirectToPath("/login");
    const code = message.includes("20") ? "limit" : "invalid";
    return redirectToPath(`/seeker/skills?error=${code}`);
  }
}
