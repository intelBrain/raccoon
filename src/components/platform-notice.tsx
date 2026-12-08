import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import { parseJson } from "@/lib/json";

const loadNotice = unstable_cache(
  async () => {
    const flag = await prisma.featureFlag.findUnique({
      where: { key: "platform.notice" },
      select: { enabled: true, payload: true },
    });
    return flag ? { enabled: flag.enabled, payload: flag.payload } : null;
  },
  ["platform-notice"],
  { tags: ["platform-notice"] },
);

export async function PlatformNotice() {
  try {
    const flag = await loadNotice();
    if (!flag?.enabled) return null;
    const payload = parseJson<{ message?: string; maintenance?: boolean }>(flag.payload, {});
    if (!payload.message && !payload.maintenance) return null;
    return (
      <p className={payload.maintenance ? "ops-banner is-maintenance" : "ops-banner"} role="status">
        {payload.maintenance ? "Maintenance: " : ""}
        {payload.message || "Raccoon is undergoing maintenance. You can still sign in."}
      </p>
    );
  } catch {
    return null;
  }
}
