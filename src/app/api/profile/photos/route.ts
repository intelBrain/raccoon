import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { removeProfileImage, saveProfileImage } from "@/lib/profile-photos";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

function homeFor(role: string) {
  return role === "employer" ? "/employer" : "/seeker";
}

async function readImage(value: FormDataEntryValue | null) {
  if (!(value instanceof File) || value.size === 0) return null;
  const buffer = Buffer.from(await value.arrayBuffer());
  return saveProfileImage(buffer);
}

export async function POST(request: NextRequest) {
  const user = await requireUser().catch(() => null);
  if (!user) return redirectToPath("/login");
  const home = homeFor(user.role);
  if (!hasSameOrigin(request)) return redirectToPath(`${home}?photoError=origin#profile-photos`);
  if (user.role !== "seeker" && user.role !== "employer") return redirectToPath(`${home}?photoError=role#profile-photos`);
  const form = await request.formData();
  let photoUrl: string | null = null;
  let coverUrl: string | null = null;
  try {
    photoUrl = await readImage(form.get("photo"));
    coverUrl = await readImage(form.get("cover"));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Photo not saved.";
    return redirectToPath(`${home}?photoError=${encodeURIComponent(message.slice(0, 140))}#profile-photos`);
  }
  if (!photoUrl && !coverUrl) return redirectToPath(`${home}?photoError=${encodeURIComponent("Choose a photo.")}#profile-photos`);

  if (user.role === "seeker") {
    const profile = await prisma.seekerProfile.findUnique({ where: { userId: user.id }, select: { photoUrl: true, coverUrl: true } });
    if (!profile) return redirectToPath(`${home}?photoError=${encodeURIComponent("Profile not found.")}#profile-photos`);
    await prisma.seekerProfile.update({
      where: { userId: user.id },
      data: {
        ...(photoUrl ? { photoUrl } : {}),
        ...(coverUrl ? { coverUrl } : {}),
      },
    });
    if (photoUrl) await removeProfileImage(profile.photoUrl);
    if (coverUrl) await removeProfileImage(profile.coverUrl);
  } else {
    const profile = await prisma.employerProfile.findUnique({ where: { userId: user.id }, select: { photoUrl: true, coverUrl: true } });
    if (!profile) return redirectToPath(`${home}?photoError=${encodeURIComponent("Profile not found.")}#profile-photos`);
    await prisma.employerProfile.update({
      where: { userId: user.id },
      data: {
        ...(photoUrl ? { photoUrl } : {}),
        ...(coverUrl ? { coverUrl } : {}),
      },
    });
    if (photoUrl) await removeProfileImage(profile.photoUrl);
    if (coverUrl) await removeProfileImage(profile.coverUrl);
  }
  return redirectToPath(`${home}?photo=saved#profile-photos`);
}
