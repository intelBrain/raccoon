import { prisma } from "@/lib/db";
import { readPathwaySettings, type PathwaySettings } from "@/lib/pathways";
import { cachedRead, dropRead } from "@/lib/read-cache";

export async function getPathwaySettings() {
  return cachedRead("pathways", 60_000, async () => {
    const flag = await prisma.featureFlag.findUnique({ where: { key: "pathways" } });
    return readPathwaySettings(flag);
  });
}

export async function savePathwaySettings(settings: PathwaySettings) {
  const payload = JSON.stringify({
    studentPath: settings.studentPath,
    teamProjects: settings.teamProjects,
    firstJobs: settings.firstJobs,
    outcomeGallery: settings.outcomeGallery,
  });
  await prisma.featureFlag.upsert({
    where: { key: "pathways" },
    create: { key: "pathways", enabled: true, payload },
    update: { enabled: true, payload },
  });
  dropRead("pathways");
}
