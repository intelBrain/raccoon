import { NextRequest } from "next/server";
import { loginUser, setSessionCookie } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isDepartmentId } from "@/lib/department-types";
import { recaptchaConfigured, verifyRecaptcha } from "@/lib/recaptcha";
import { postProjectReturn } from "@/lib/post-project-return";
import { redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch (error) {
    console.error("Could not parse sign-in form:", error);
    return redirectToPath(`/login?error=${encodeURIComponent("We could not process your sign-in. Please try again.")}`);
  }

  function loginError(message: string) {
    const params = new URLSearchParams({ error: message });
    const requested = String(form.get("redirectTo") || "");
    if (requested.startsWith("/") && !requested.startsWith("//") && !requested.includes("\\")) params.set("redirectTo", requested.slice(0, 300));
    return redirectToPath(`/login?${params}`);
  }

  try {
    const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
    const secret = process.env.RECAPTCHA_SECRET_KEY;
    if (Boolean(siteKey) !== Boolean(secret)) {
      return loginError("Sign-in verification is not configured.");
    }
    if (secret && recaptchaConfigured(siteKey, secret)) {
      const human = await verifyRecaptcha(String(form.get("g-recaptcha-response") || ""), secret, request.headers.get("x-forwarded-for")?.split(",")[0]?.trim());
      if (!human) return loginError("Confirm you are human, then try again.");
    }
    const result = await loginUser(String(form.get("email") || ""), String(form.get("password") || ""), {
      ip: request.headers.get("x-forwarded-for") ?? undefined,
      userAgent: request.headers.get("user-agent") ?? undefined,
    });
    const requestedDestination = String(form.get("redirectTo") || "");
    const composer = postProjectReturn(requestedDestination);
    if (result.mfaRequired) {
      const message = process.env.NODE_ENV === "production"
        ? "Enter the one-time code sent to your email."
        : `Enter the OTP. Dev preview: ${result.previewOtp}`;
      const params = new URLSearchParams({ mfa: "1", userId: result.userId, error: message });
      if (requestedDestination.startsWith("/") && !requestedDestination.startsWith("//")) params.set("redirectTo", requestedDestination);
      return redirectToPath(`/login?${params}`);
    }
    await setSessionCookie(result.session);
    const safeSeekerDestination =
      result.user.role === "seeker" && requestedDestination.startsWith("/") && !requestedDestination.startsWith("//")
        ? requestedDestination
        : null;
    const adminDestination = result.user.department && isDepartmentId(result.user.department)
      ? `/admin/departments/${result.user.department}`
      : "/admin";
    const dest = result.user.role === "employer" && composer
      ? composer
      : safeSeekerDestination ?? (result.user.role === "admin" ? adminDestination : result.user.role === "employer" ? "/employer" : "/seeker");
    return redirectToPath(dest);
  } catch (error) {
    if (error instanceof Error && error.message === "Invalid credentials.") {
      try {
        await prisma.auditLog.create({
          data: {
            action: "auth.login.failed",
            entity: "Authentication",
            ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
            metadata: JSON.stringify({ reason: "invalid_credentials" }),
          },
        });
      } catch (auditError) {
        console.error("Could not record a failed sign-in attempt:", auditError);
      }
      return loginError("Email or password is incorrect.");
    }
    console.error("Sign-in could not be completed:", error);
    return loginError("Sign-in is temporarily unavailable. Please try again.");
  }
}
