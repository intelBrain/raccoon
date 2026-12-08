import { NextRequest, NextResponse } from "next/server";
import { requirePlatformAdmin } from "@/lib/auth";
import { adminReturnPath } from "@/lib/admin-control";
import {
  deleteManagedAccount,
  forceCloseStoredProject,
  markMoneyResolved,
  refundMoneyRecord,
  releaseEscrowByAdmin,
  resolveStoredDispute,
  saveCardOutcome,
  saveCommissionBps,
  saveNotificationTemplates,
  savePayoutCurrencies,
  saveVerificationNote,
  setCardRevoked,
  setManagedAccountStatus,
  setReviewModerated,
} from "@/lib/admin-actions";
import type { DisputeResolutionKind, NotificationTemplateKey } from "@/lib/admin-control";
import type { Permission } from "@/lib/rbac";
import { confirmDirectConnectFee } from "@/lib/direct-connect-escrow";
import { confirmEscrowRailPayment } from "@/lib/projects";
import { completeEscrowPayment, confirmIncomingEscrow, freezeMisbehavingAccount, restoreMisbehavingAccount, setFundsFrozen } from "@/lib/ops-actions";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function permissionFor(action: string, resolution: string): Permission {
  if (action === "user-delete") return "users:delete";
  if (action === "refund") return "payments:refund";
  if (action === "escrow-release" || action === "mark-resolved" || action === "connect-confirm" || action === "escrow-receive" || action === "freeze-account" || action === "restore-account" || action === "freeze-funds" || action === "thaw-funds" || action === "complete-escrow" || action === "confirm-escrow") return "platform:payments";
  if (action === "dispute-resolve" && resolution === "refund") return "payments:refund";
  if (action === "dispute-resolve") return "platform:payments";
  if (action === "settings-commission") return "platform:fees";
  if (action === "card-revoke" || action === "card-restore") return "portfolio:revoke";
  return "admin:panel";
}

function withMessage(path: string, key: "notice" | "error", message: string) {
  const safe = message.replace(/[\u0000-\u001F]+/g, " ").trim().slice(0, 300);
  const join = path.includes("?") ? "&" : "?";
  return redirectToPath(`${path}${join}${key}=${encodeURIComponent(safe)}`);
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  const form = await request.formData();
  const returnTo = adminReturnPath(String(form.get("returnTo") || "/admin"));
  const action = String(form.get("action") || "");
  const resolution = String(form.get("resolution") || "");
  try {
    const admin = await requirePlatformAdmin(permissionFor(action, resolution));
    if (String(form.get("confirm") || "") !== "yes") {
      return withMessage(returnTo, "error", "Confirm this action before it is applied.");
    }
    const actor = { id: admin.id, role: admin.role, department: admin.department };
    let message = "";
    if (action === "user-status") {
      message = await setManagedAccountStatus(actor, String(form.get("userId") || ""), form.get("status"));
    } else if (action === "user-delete") {
      message = await deleteManagedAccount(actor, String(form.get("userId") || ""), String(form.get("confirmEmail") || ""));
    } else if (action === "user-note") {
      message = await saveVerificationNote(actor, String(form.get("userId") || ""), String(form.get("note") || ""));
    } else if (action === "force-close") {
      message = await forceCloseStoredProject(admin.id, String(form.get("projectId") || ""));
    } else if (action === "escrow-release") {
      message = await releaseEscrowByAdmin(admin.id, String(form.get("escrowId") || ""));
    } else if (action === "connect-confirm") {
      message = await confirmDirectConnectFee(admin.id, String(form.get("connectionId") || ""));
    } else if (action === "escrow-receive") {
      message = await confirmEscrowRailPayment(admin.id, String(form.get("escrowId") || ""));
    } else if (action === "freeze-account") {
      message = await freezeMisbehavingAccount(admin.id, String(form.get("userId") || ""), form.get("reason"));
    } else if (action === "restore-account") {
      message = await restoreMisbehavingAccount(admin.id, String(form.get("userId") || ""), form.get("reason"));
    } else if (action === "freeze-funds" || action === "thaw-funds") {
      message = await setFundsFrozen(admin.id, String(form.get("userId") || ""), action === "freeze-funds", form.get("reason"));
    } else if (action === "complete-escrow") {
      message = await completeEscrowPayment(admin.id, String(form.get("escrowId") || ""));
    } else if (action === "confirm-escrow") {
      message = await confirmIncomingEscrow(admin.id, String(form.get("escrowId") || ""));
    } else if (action === "refund") {
      message = await refundMoneyRecord(admin.id, String(form.get("kind") || ""), String(form.get("recordId") || ""));
    } else if (action === "mark-resolved") {
      message = await markMoneyResolved(admin.id, String(form.get("kind") || ""), String(form.get("recordId") || ""));
    } else if (action === "dispute-resolve") {
      const kind = resolution as DisputeResolutionKind;
      if (kind !== "release" && kind !== "refund" && kind !== "partial" && kind !== "close") {
        return withMessage(returnTo, "error", "Choose release, refund, partial settlement, or close.");
      }
      message = await resolveStoredDispute(admin.id, String(form.get("disputeId") || ""), {
        resolution: kind,
        partialAmount: form.get("partialAmountMinor"),
        partialCurrency: form.get("partialCurrency"),
        alsoRelease: form.get("alsoRelease") === "yes",
      });
    } else if (action === "review-hide" || action === "review-restore") {
      message = await setReviewModerated(admin.id, String(form.get("reviewId") || ""), action === "review-hide");
    } else if (action === "card-revoke" || action === "card-restore") {
      message = await setCardRevoked(admin.id, String(form.get("cardId") || ""), action === "card-revoke");
    } else if (action === "card-outcome") {
      message = await saveCardOutcome(admin.id, String(form.get("cardId") || ""), form.get("outcomeSummary"));
    } else if (action === "settings-commission") {
      message = await saveCommissionBps(admin.id, form.get("basisPoints"));
    } else if (action === "settings-currencies") {
      message = await savePayoutCurrencies(admin.id, form.get("codes"));
    } else if (action === "settings-templates") {
      const keys = ["account_notice", "dispute_opened", "payment_update"] as const;
      const fields = Object.fromEntries(keys.map((key) => [key, {
        subject: form.get(`subject_${key}`),
        body: form.get(`body_${key}`),
      }])) as Record<NotificationTemplateKey, { subject: unknown; body: unknown }>;
      message = await saveNotificationTemplates(admin.id, fields);
    } else {
      return withMessage(returnTo, "error", "That action is not available.");
    }
    const next = action === "user-delete" ? "/admin/users" : returnTo;
    return withMessage(adminReturnPath(next), "notice", message);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The action could not be completed.";
    if (message === "Unauthorized") return redirectToPath("/login");
    if (message === "Forbidden") return withMessage(returnTo, "error", "You do not have access to this action.");
    return withMessage(returnTo, "error", message);
  }
}
