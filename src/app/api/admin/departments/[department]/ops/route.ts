import { NextRequest } from "next/server";
import { requireDepartmentPermission } from "@/lib/auth";
import { isDepartmentId } from "@/lib/department-types";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { safeFlash } from "@/lib/admin-control";
import { OpsError, adjustWallet, cancelProjectForLegal, completeEscrowPayment, confirmIncomingEscrow, freezeMisbehavingAccount, issueInvoiceRecord, noteResolvedAlert, recordDataRequest, resolveLegalDispute, restoreMisbehavingAccount, setFundsFrozen, setPaymentFlag, suspendForLegal } from "@/lib/ops-actions";

function text(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}

function back(department: string, error?: string, notice?: string) {
  const params = new URLSearchParams();
  if (error) params.set("error", safeFlash(error));
  if (notice) params.set("notice", safeFlash(notice));
  const query = params.toString();
  return redirectToPath(query ? `/admin/departments/${department}?${query}` : `/admin/departments/${department}`);
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ department: string }> }) {
  if (!hasSameOrigin(request)) return back("finance", "Cross-origin request rejected.");
  const { department } = await params;
  if (!isDepartmentId(department)) return back("finance", "Department not found.");
  const form = await request.formData().catch(() => null);
  if (!form || text(form.get("confirm")) !== "yes") return back(department, "Confirm the action before it is saved.");
  const action = text(form.get("action"));
  try {
    if (department === "finance" && action === "resolve-alert") {
      const actor = await requireDepartmentPermission("finance:read", department);
      const notice = await noteResolvedAlert(actor.id, text(form.get("kind")), text(form.get("id")), form.get("reason"));
      return back(department, undefined, notice);
    }
    if (department === "accounting" && action === "adjust") {
      const actor = await requireDepartmentPermission("finance:accounts", department);
      const notice = await adjustWallet(actor.id, text(form.get("userId")), form.get("amount"), text(form.get("direction")), form.get("reason"));
      return back(department, undefined, notice);
    }
    if (department === "accounting" && action === "invoice") {
      const actor = await requireDepartmentPermission("finance:accounts", department);
      const notice = await issueInvoiceRecord(actor.id, text(form.get("userId")), text(form.get("paymentId")), form.get("reason"));
      return back(department, undefined, notice);
    }
    if (department === "accounting" && action === "flag") {
      const actor = await requireDepartmentPermission("finance:accounts", department);
      const notice = await setPaymentFlag(actor.id, text(form.get("userId")), text(form.get("paymentId")), text(form.get("flagged")) === "1", form.get("reason"));
      return back(department, undefined, notice);
    }
    if ((department === "finance" || department === "accounting") && action === "freeze-account") {
      const actor = await requireDepartmentPermission("oversight:money", department);
      const notice = await freezeMisbehavingAccount(actor.id, text(form.get("userId")), form.get("reason"));
      return back(department, undefined, notice);
    }
    if ((department === "finance" || department === "accounting") && action === "restore-account") {
      const actor = await requireDepartmentPermission("oversight:money", department);
      const notice = await restoreMisbehavingAccount(actor.id, text(form.get("userId")), form.get("reason"));
      return back(department, undefined, notice);
    }
    if ((department === "finance" || department === "accounting") && (action === "freeze-funds" || action === "thaw-funds")) {
      const actor = await requireDepartmentPermission("oversight:money", department);
      const notice = await setFundsFrozen(actor.id, text(form.get("userId")), action === "freeze-funds", form.get("reason"));
      return back(department, undefined, notice);
    }
    if ((department === "finance" || department === "accounting") && action === "complete-escrow") {
      const actor = await requireDepartmentPermission("oversight:money", department);
      const notice = await completeEscrowPayment(actor.id, text(form.get("escrowId")));
      return back(department, undefined, notice);
    }
    if ((department === "finance" || department === "accounting") && action === "confirm-escrow") {
      const actor = await requireDepartmentPermission("oversight:money", department);
      const notice = await confirmIncomingEscrow(actor.id, text(form.get("escrowId")));
      return back(department, undefined, notice);
    }
    if (department === "legal" && action === "resolve-dispute") {
      const actor = await requireDepartmentPermission("legal:enforce", department);
      const notice = await resolveLegalDispute(actor.id, text(form.get("disputeId")), text(form.get("resolution")), form.get("reason"), form.get("partialAmount"), form.get("partialCurrency"), text(form.get("alsoRelease")) === "1");
      return back(department, undefined, notice);
    }
    if (department === "legal" && action === "suspend-user") {
      const actor = await requireDepartmentPermission("legal:enforce", department);
      const notice = await suspendForLegal(actor.id, text(form.get("userId")), form.get("reason"));
      return back(department, undefined, notice);
    }
    if (department === "legal" && action === "cancel-project") {
      const actor = await requireDepartmentPermission("legal:enforce", department);
      const notice = await cancelProjectForLegal(actor.id, text(form.get("projectId")), form.get("reason"));
      return back(department, undefined, notice);
    }
    if (department === "legal" && action === "data-request") {
      const actor = await requireDepartmentPermission("legal:enforce", department);
      const notice = await recordDataRequest(actor.id, text(form.get("userId")), text(form.get("kind")), text(form.get("status")), form.get("reason"));
      return back(department, undefined, notice);
    }
    return back(department, "That action is not available in this department.");
  } catch (error) {
    const message = error instanceof OpsError ? error.message : error instanceof Error && (error.message === "Forbidden" || error.message === "Unauthorized") ? "You do not have access to that action." : "The action could not be saved.";
    return back(department, message);
  }
}
