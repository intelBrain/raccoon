import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  extractResumeText,
  MAX_RESUME_SIZE,
  readResume,
  removeResume,
  resumeFileType,
  saveResume,
  summarizeResumeWithOpenAI,
} from "@/lib/resume";
import { completenessScore, parseJson } from "@/lib/json";
import { redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const user = await currentUser();
  if (!user) return redirectToPath("/login");
  if (user.role !== "seeker") return redirectToPath("/seeker?cvError=Only%20job%20seekers%20can%20upload%20a%20CV.");

  let newStorageName: string | undefined;
  let savedToProfile = false;
  try {
    const form = await request.formData();
    if (form.get("aiConsent") !== "yes") throw new Error("Please consent to OpenAI processing your CV text to generate the employer-facing summary.");
    const file = form.get("resume");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a CV file to upload.");
    if (file.size > MAX_RESUME_SIZE) throw new Error("CV files must be 5 MB or smaller.");
    const type = resumeFileType(file.name);
    if (!type) throw new Error("Upload a PDF or DOCX file.");
    if (file.type && file.type !== type.mimeType && file.type !== "application/octet-stream") {
      throw new Error("The selected file type does not match its extension.");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (type.extension === ".pdf" && buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new Error("The uploaded file is not a valid PDF.");
    }
    if (type.extension === ".docx" && buffer.subarray(0, 2).toString("ascii") !== "PK") {
      throw new Error("The uploaded file is not a valid DOCX document.");
    }

    const resumeText = await extractResumeText(buffer, type);
    const resumeSummary = await summarizeResumeWithOpenAI(resumeText);
    const saved = await saveResume(buffer, type.extension);
    newStorageName = saved.storageName;
    const previousResume = await prisma.seekerProfile.findUnique({
      where: { userId: user.id },
      select: { resumePath: true, headline: true, bio: true, skills: true, salaryMin: true, locations: true },
    });
    const completeness = completenessScore({
      headline: previousResume?.headline,
      bio: previousResume?.bio,
      skills: parseJson<string[]>(previousResume?.skills, []),
      resumeText,
      salaryMin: previousResume?.salaryMin,
      locations: parseJson<string[]>(previousResume?.locations, []),
    });

    await prisma.seekerProfile.upsert({
      where: { userId: user.id },
      update: {
        resumeText,
        resumeSummary,
        resumePath: saved.storageName,
        resumeFilename: file.name,
        resumeMimeType: type.mimeType,
        completeness,
      },
      create: {
        userId: user.id,
        resumeText,
        resumeSummary,
        resumePath: saved.storageName,
        resumeFilename: file.name,
        resumeMimeType: type.mimeType,
        completeness,
      },
    });
    savedToProfile = true;
    try {
      await removeResume(previousResume?.resumePath);
    } catch (error) {
      console.error("Failed to remove replaced CV file", error);
    }
    return redirectToPath("/seeker?cv=uploaded");
  } catch (error) {
    if (newStorageName && !savedToProfile) await removeResume(newStorageName);
    const message = error instanceof Error ? error.message : "CV upload failed. Please try again.";
    return redirectToPath(`/seeker?cvError=${encodeURIComponent(message)}`);
  }
}

export async function GET() {
  const user = await currentUser();
  if (!user || user.role !== "seeker") return new NextResponse("Not found", { status: 404 });
  const profile = await prisma.seekerProfile.findUnique({
    where: { userId: user.id },
    select: { resumePath: true, resumeFilename: true, resumeMimeType: true },
  });
  if (!profile?.resumePath) return new NextResponse("Not found", { status: 404 });
  const buffer = await readResume(profile.resumePath);
  if (!buffer) return new NextResponse("CV file not found", { status: 404 });
  const filename = profile.resumeFilename ?? "resume";
  const safeFallback = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": profile.resumeMimeType ?? "application/octet-stream",
      "Content-Disposition": `attachment; filename="${safeFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
