import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { resumeFileType } from "@/lib/resume";

export const MAX_RECRUITMENT_FILE_SIZE = 5 * 1024 * 1024;
const FILE_DIRECTORY = path.join(process.cwd(), "private_uploads", "recruitment");

export function recruitmentFileType(filename: string) {
  return resumeFileType(filename);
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

function resolveFilePath(storageName: string) {
  if (path.basename(storageName) !== storageName || !/^[\da-f-]+\.(pdf|docx)$/i.test(storageName)) return null;
  return path.join(FILE_DIRECTORY, storageName);
}

export async function saveRecruitmentFile(buffer: Buffer, extension: ".pdf" | ".docx", mimeType: string) {
  const storageName = `${randomUUID()}${extension}`;
  if (isBlobConfigured()) {
    const blob = await put(`private/recruitment/${storageName}`, buffer, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: mimeType,
    });
    return blob.url;
  }
  if (process.env.VERCEL) throw new Error("Private recruitment storage is not configured. Connect a private Blob store and retry.");
  await mkdir(FILE_DIRECTORY, { recursive: true });
  await writeFile(path.join(FILE_DIRECTORY, storageName), buffer, { flag: "wx", mode: 0o600 });
  return storageName;
}

export async function readRecruitmentFile(storageName: string) {
  if (isPrivateBlobUrl(storageName)) {
    if (!isBlobConfigured()) {
      if (process.env.VERCEL) throw new Error("Private recruitment storage is not configured.");
      return null;
    }
    const result = await get(storageName, { access: "private" });
    if (!result || result.statusCode !== 200) return null;
    return Buffer.from(await new Response(result.stream).arrayBuffer());
  }
  const filePath = resolveFilePath(storageName);
  if (!filePath) return null;
  try {
    return await readFile(filePath);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}

export async function removeRecruitmentFile(storageName: string | null | undefined) {
  if (!storageName) return;
  if (isPrivateBlobUrl(storageName)) {
    if (isBlobConfigured()) await del(storageName);
    else if (process.env.VERCEL) throw new Error("Private recruitment storage is not configured.");
    return;
  }
  const filePath = resolveFilePath(storageName);
  if (!filePath) return;
  try {
    await unlink(filePath);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
  }
}
