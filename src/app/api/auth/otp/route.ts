import { NextRequest } from "next/server";
import { setSessionCookie, verifyOtp } from "@/lib/auth";
import { isDepartmentId } from "@/lib/department-types";
import { postProjectReturn } from "@/lib/post-project-return";
import { redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  const form = await request.formData();
  try {
    const requestedDestination = String(form.get("redirectTo") || "");
    const { session, user } = await verifyOtp(String(form.get("userId") || ""), String(form.get("code") || ""));
    await setSessionCookie(session);
    const composer = user.role === "employer" ? postProjectReturn(requestedDestination) : null;
    const adminDestination = user.department && isDepartmentId(user.department)
      ? `/admin/departments/${user.department}`
      : "/admin";
    const dest = composer ?? (user.role === "admin" ? adminDestination : user.role === "employer" ? "/employer" : "/seeker");
    return redirectToPath(dest);
  } catch (error) {
    const message = error instanceof Error ? error.message : "OTP failed";
    return redirectToPath(`/login?error=${encodeURIComponent(message)}`);
  }
}
