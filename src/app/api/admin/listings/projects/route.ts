import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parsePayRange, parseProjectInput } from "@/lib/project-loop";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";

function major(minor: number) {
  return (minor / 100).toFixed(2);
}

function payIsOpen(escrow: { status: string; depositMinor: number | null } | null) {
  if (!escrow) return true;
  if (escrow.depositMinor && escrow.depositMinor > 0) return false;
  return escrow.status === "awaiting_payment" || escrow.status === "failed";
}

function deadlineValue(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return "";
  const raw = value.trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) return `${raw}:00.000Z`;
  return raw;
}

function fail(projectId: string, error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "Unauthorized") return redirectToPath("/login");
  if (message === "Forbidden") return redirectToPath("/admin/departments");
  const safe = message && message.length <= 240 && !/prisma|sql|stack/i.test(message)
    ? message
    : "The listing could not be saved.";
  return redirectToPath(`/admin/listings/projects/${encodeURIComponent(projectId)}?error=${encodeURIComponent(safe)}`);
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return new NextResponse("Forbidden", { status: 403 });
  const form = await request.formData();
  const projectId = typeof form.get("projectId") === "string" ? String(form.get("projectId")) : "";
  if (!projectId) return redirectToPath("/admin/listings?error=missing");
  try {
    const user = await requirePermission("hr:jobs");
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: { escrow: { select: { id: true, status: true, depositMinor: true } } },
    });
    if (!project) throw new Error("This project is no longer listed.");
    const openPay = payIsOpen(project.escrow);
    const storedMax = major(project.budgetMaxMinor ?? project.budgetMinor);
    const parsed = parseProjectInput({
      title: form.get("title"),
      deliverables: form.get("deliverables"),
      skills: form.get("skills"),
      timeline: form.get("timeline"),
      budget: openPay ? form.get("budgetMax") : storedMax,
      currency: openPay ? form.get("currency") : project.currency,
      deadlineAt: deadlineValue(form.get("deadlineAt")),
      teamSize: form.get("teamSize"),
      paymentSplit: form.get("paymentSplit"),
      experienceFit: form.get("experienceFit"),
      showTeamNames: form.get("showTeamNames") === "yes" ? "yes" : "no",
      responseHours: form.get("responseHours"),
    }, { minDeliverables: 2 });
    const range = openPay ? parsePayRange(form.get("budgetMin"), form.get("budgetMax")) : null;
    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: project.id },
        data: {
          title: parsed.title,
          deliverables: parsed.deliverables,
          skills: JSON.stringify(parsed.skills),
          timeline: parsed.timeline,
          responseHours: parsed.responseHours,
          deadlineAt: parsed.deadlineAt,
          teamSize: parsed.teamSize,
          paymentSplit: parsed.paymentSplit,
          experienceFit: parsed.experienceFit,
          showTeamNames: parsed.showTeamNames,
          ...(range
            ? {
                budgetMinor: range.maxMinor,
                budgetMinMinor: range.minMinor,
                budgetMaxMinor: range.maxMinor,
                currency: parsed.currency,
              }
            : {}),
        },
      });
      if (range && project.escrow) {
        await tx.projectEscrow.update({
          where: { id: project.escrow.id },
          data: { amountMinor: range.maxMinor, currency: parsed.currency },
        });
      }
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: "listing.project.updated",
          entity: "Project",
          entityId: project.id,
          metadata: JSON.stringify({ title: parsed.title, payUpdated: Boolean(range) }),
        },
      });
    });
    return redirectToPath(`/admin/listings/projects/${encodeURIComponent(project.id)}?saved=1`);
  } catch (error) {
    return fail(projectId, error);
  }
}
