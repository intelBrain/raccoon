import { NextRequest } from "next/server";
import { registerUser, setSessionCookie } from "@/lib/auth";
import { randomToken, sha256 } from "@/lib/crypto";
import { prisma } from "@/lib/db";
import { redirectToPath } from "@/lib/request-origin";

export async function POST(request: NextRequest) {
  const form = await request.formData();
  try {
    const firstName = String(form.get("firstName") || "").trim();
    const lastName = String(form.get("lastName") || "").trim();
    const password = String(form.get("password") || "");
    const confirmPassword = String(form.get("confirmPassword") || "");
    if (!firstName || firstName.length > 80 || !lastName || lastName.length > 80) {
      throw new Error("Enter a valid first and last name.");
    }
    if (password !== confirmPassword) {
      throw new Error("Passwords do not match.");
    }
    const user = await registerUser({
      email: String(form.get("email") || ""),
      password,
      name: `${firstName} ${lastName}`,
      role: String(form.get("role") || "seeker") === "employer" ? "employer" : "seeker",
      phone: String(form.get("phone") || "") || undefined,
      companyName: String(form.get("companyName") || "") || undefined,
    });
    const token = randomToken();
    await prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + 12 * 60 * 60 * 1000),
        ip: request.headers.get("x-forwarded-for") ?? undefined,
      },
    });
    await setSessionCookie(token);
    const dest = user.role === "employer" ? "/employer" : "/seeker";
    return redirectToPath(dest);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not register";
    return redirectToPath(`/register?error=${encodeURIComponent(message)}`);
  }
}
