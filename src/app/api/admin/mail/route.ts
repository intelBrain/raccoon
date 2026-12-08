import { NextRequest } from "next/server";
import { requirePlatformAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sendUserEmail } from "@/lib/email";
import { normalizeEmail } from "@/lib/email-policy";
import { issueRaccoonMailbox } from "@/lib/mailbox";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return redirectToPath("/admin/mail?error=Check%20the%20form%20and%20try%20again.");
  try {
    await requirePlatformAdmin("admin:panel");
    const form = await request.formData();
    const action = String(form.get("action") || "");
    if (action === "mailbox") {
      const accountEmail = normalizeEmail(String(form.get("accountEmail") || ""));
      const label = String(form.get("label") || "").trim();
      if (!accountEmail || label.length < 2) return redirectToPath("/admin/mail?error=Enter%20an%20account%20and%20a%20name.");
      const account = await prisma.user.findUnique({ where: { email: accountEmail }, select: { id: true } });
      if (!account) return redirectToPath("/admin/mail?error=No%20account%20uses%20that%20email.");
      const mailbox = await issueRaccoonMailbox(account.id, label);
      return redirectToPath(`/admin/mail?mailbox=${encodeURIComponent(mailbox.address)}`);
    }
    const to = normalizeEmail(String(form.get("to") || ""));
    const subject = String(form.get("subject") || "").trim().slice(0, 120);
    const body = String(form.get("body") || "").trim().slice(0, 4000);
    if (!to || subject.length < 2 || body.length < 2) return redirectToPath("/admin/mail?error=Enter%20a%20recipient,%20subject,%20and%20message.");
    await sendUserEmail({ to, subject, text: body });
    return redirectToPath("/admin/mail?sent=1");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not send email.";
    if (message === "Unauthorized" || message === "Forbidden") return redirectToPath("/login");
    return redirectToPath(`/admin/mail?error=${encodeURIComponent(message.slice(0, 180))}`);
  }
}
