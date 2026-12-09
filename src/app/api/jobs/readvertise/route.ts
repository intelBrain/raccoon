import { NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth";
import { ReadvertiseError, readvertiseJob } from "@/lib/readvertise";
import { redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  const user = await requirePermission("jobs:create");
  const form = await request.formData();
  const jobId = String(form.get("jobId") || "");
  try {
    await readvertiseJob(user, jobId);
  } catch (error) {
    const message = error instanceof ReadvertiseError ? error.message : "This role could not be advertised again.";
    return redirectToPath(`/employer?jobError=${encodeURIComponent(message)}`);
  }
  return redirectToPath("/employer?job=readvertised");
}
