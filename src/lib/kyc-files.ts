import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";

export const MAX_KYC_FILE_SIZE = 10 * 1024 * 1024;
const KYC_DIRECTORY = path.join(process.cwd(), "private_uploads", "kyc");

export type KycFileType = {
  extension: ".pdf" | ".jpg" | ".jpeg" | ".png";
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
};

export function kycFileType(filename: string): KycFileType | null {
  const extension = path.extname(filename).toLowerCase();
  if (extension === ".pdf") return { extension, mimeType: "application/pdf" };
  if (extension === ".jpg" || extension === ".jpeg") return { extension, mimeType: "image/jpeg" };
  if (extension === ".png") return { extension, mimeType: "image/png" };
  return null;
}

function isBlobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || (process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN));
}

function isPrivateBlobUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.endsWith(".private.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

function resolveKycPath(storagePath: string) {
  if (path.basename(storagePath) !== storagePath || !/^[\da-f-]+\.(pdf|jpe?g|png)$/i.test(storagePath)) return null;
  return path.join(KYC_DIRECTORY, storagePath);
}

export async function saveKycFile(buffer: Buffer, type: KycFileType) {
  const storageName = `${randomUUID()}${type.extension}`;
  if (isBlobConfigured()) {
    const blob = await put(`private/kyc/${storageName}`, buffer, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: type.mimeType,
    });
    return blob.url;
  }
  if (process.env.VERCEL) throw new Error("Private KYC storage is not configured. Connect a private Vercel Blob store and retry.");
  await mkdir(KYC_DIRECTORY, { recursive: true });
  await writeFile(path.join(KYC_DIRECTORY, storageName), buffer, { flag: "wx", mode: 0o600 });
  return storageName;
}

export async function readKycFile(storagePath: string) {
  if (isPrivateBlobUrl(storagePath)) {
    if (!isBlobConfigured()) {
      if (process.env.VERCEL) throw new Error("Private KYC storage is not configured.");
      return null;
    }
    const result = await get(storagePath, { access: "private" });
    if (!result || result.statusCode !== 200) return null;
    return Buffer.from(await new Response(result.stream).arrayBuffer());
  }
  const filePath = resolveKycPath(storagePath);
  if (!filePath) return null;
  try {
    return await readFile(filePath);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}

export async function removeKycFile(storagePath: string | null | undefined) {
  if (!storagePath) return;
  if (isPrivateBlobUrl(storagePath)) {
    if (isBlobConfigured()) await del(storagePath);
    else if (process.env.VERCEL) throw new Error("Private KYC storage is not configured.");
    return;
  }
  const filePath = resolveKycPath(storagePath);
  if (!filePath) return;
  try {
    await unlink(filePath);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
  }
}
