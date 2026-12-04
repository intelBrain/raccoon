import { NextRequest } from "next/server";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasSameOrigin, redirectToPath } from "@/lib/request-origin";
import { kycFileType, MAX_KYC_FILE_SIZE, removeKycFile, saveKycFile } from "@/lib/kyc-files";

export const runtime = "nodejs";

const SEEKER_DOCUMENT_KINDS = ["identity_document", "passport", "proof_of_address"];
const EMPLOYER_DOCUMENT_KINDS = ["business_registration", "tax_certificate", "proof_of_address", "representative_identity"];

function mimeMatchesExtension(reported: string, expected: string) {
  const type = reported.toLowerCase();
  if (type === "application/octet-stream") return true;
  if (expected === "application/pdf") return type === "application/pdf" || type === "application/x-pdf";
  if (expected === "image/jpeg") return type === "image/jpeg" || type === "image/jpg" || type === "image/pjpeg";
  return type === "image/png" || type === "image/x-png";
}

function isValidFile(buffer: Buffer, mimeType: string) {
  if (mimeType === "application/pdf") return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  if (mimeType === "image/jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  return mimeType === "image/png" &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
}

export async function POST(request: NextRequest) {
  if (!hasSameOrigin(request)) return redirectToPath("/login?error=Cross-origin%20request%20rejected.");
  const user = await currentUser();
  if (!user || (user.role !== "seeker" && user.role !== "employer")) return redirectToPath("/login");
  const destination = user.role === "seeker" ? "/seeker" : "/employer";
  let storagePath: string | undefined;
  try {
    const form = await request.formData();
    const kind = form.get("kind");
    const file = form.get("document");
    const allowedKinds = user.role === "seeker" ? SEEKER_DOCUMENT_KINDS : EMPLOYER_DOCUMENT_KINDS;
    if (typeof kind !== "string" || !allowedKinds.includes(kind)) {
      throw new Error("Choose a supported verification document type.");
    }
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a document to upload.");
    if (file.size > MAX_KYC_FILE_SIZE) throw new Error("Verification documents must be 10 MB or smaller.");
    const type = kycFileType(file.name);
    if (!type) throw new Error("Upload a PDF, JPG, JPEG, or PNG document.");
    if (file.type && !mimeMatchesExtension(file.type, type.mimeType)) {
      throw new Error("The selected document type does not match its file extension.");
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!isValidFile(buffer, type.mimeType)) throw new Error("The selected file is not a valid PDF or image.");
    const employerId = user.role === "employer" ? user.employer?.id : null;
    if (user.role === "employer" && !employerId) throw new Error("Your company profile is not available. Contact support.");

    storagePath = await saveKycFile(buffer, type);
    await prisma.$transaction(async (transaction) => {
      await transaction.kycDocument.create({
        data: {
          ownerUserId: user.id,
          employerId,
          kind,
          filename: file.name.slice(0, 255),
          storagePath,
          mimeType: type.mimeType,
          sizeBytes: file.size,
          status: "accepted",
        },
      });
      await transaction.user.update({ where: { id: user.id }, data: { kycStatus: "verified" } });
      await transaction.auditLog.create({
        data: {
          action: "kyc.document.accepted",
          entity: "KycDocument",
          userId: user.id,
          metadata: JSON.stringify({ kind, sizeBytes: file.size, role: user.role, check: "file_signature" }),
        },
      });
    });
    return redirectToPath(`${destination}?kyc=uploaded`);
  } catch (error) {
    if (storagePath) await removeKycFile(storagePath);
    const message = error instanceof Error ? error.message : "The verification document could not be uploaded.";
    console.error("Could not save a verification document:", error);
    return redirectToPath(`${destination}?kycError=${encodeURIComponent(message)}`);
  }
}
