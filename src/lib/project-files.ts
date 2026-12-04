import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, put } from "@vercel/blob";

export const MAX_PROJECT_FILE_SIZE = 10 * 1024 * 1024;
const FILE_DIRECTORY = path.join(process.cwd(), "private_uploads", "projects");

export type ProjectFileType = {
  extension: ".pdf" | ".png" | ".jpg" | ".jpeg" | ".docx";
  mimeType: "application/pdf" | "image/png" | "image/jpeg" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
};

export function projectFileType(filename: string): ProjectFileType | null {
  const extension = path.extname(filename).toLowerCase();
  if (extension === ".pdf") return { extension, mimeType: "application/pdf" };
  if (extension === ".png") return { extension, mimeType: "image/png" };
  if (extension === ".jpg" || extension === ".jpeg") return { extension, mimeType: "image/jpeg" };
  if (extension === ".docx") {
    return { extension, mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };
  }
  return null;
}

export function projectFileSignatureMatches(buffer: Buffer, extension: string) {
  if (extension === ".pdf") return buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  if (extension === ".png") {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (extension === ".jpg" || extension === ".jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (extension === ".docx") {
    return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  }
  return false;
}

function mimeMatches(reported: string, expected: string) {
  const type = reported.toLowerCase();
  if (!type || type === "application/octet-stream") return true;
  if (expected === "application/pdf") return type === "application/pdf" || type === "application/x-pdf";
  if (expected === "image/jpeg") return type === "image/jpeg" || type === "image/jpg" || type === "image/pjpeg";
  if (expected === "image/png") return type === "image/png" || type === "image/x-png";
  return type === expected;
}

export function inspectProjectFile(filename: string, reportedType: string, size: number, buffer: Buffer) {
  if (size <= 0 || buffer.length === 0) throw new Error("Choose a file to upload.");
  if (size > MAX_PROJECT_FILE_SIZE || buffer.length > MAX_PROJECT_FILE_SIZE) {
    throw new Error("Project files must be 10 MB or smaller.");
  }
  const type = projectFileType(filename);
  if (!type) throw new Error("Upload a PDF, PNG, JPG, or DOCX file.");
  if (reportedType && !mimeMatches(reportedType, type.mimeType)) {
    throw new Error("The selected file type does not match its extension.");
  }
  if (!projectFileSignatureMatches(buffer, type.extension)) {
    throw new Error("The file contents do not match a PDF, PNG, JPG, or DOCX.");
  }
  return type;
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

function resolveProjectPath(storagePath: string) {
  if (path.basename(storagePath) !== storagePath || !/^[\da-f-]+\.(pdf|png|jpe?g|docx)$/i.test(storagePath)) return null;
  return path.join(FILE_DIRECTORY, storagePath);
}

export async function saveProjectFile(buffer: Buffer, type: ProjectFileType) {
  const storageName = `${randomUUID()}${type.extension}`;
  if (isBlobConfigured()) {
    const blob = await put(`private/projects/${storageName}`, buffer, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: type.mimeType,
    });
    return blob.url;
  }
  if (process.env.VERCEL) throw new Error("Private project storage is not configured. Connect a private Blob store and retry.");
  await mkdir(FILE_DIRECTORY, { recursive: true });
  await writeFile(path.join(FILE_DIRECTORY, storageName), buffer, { flag: "wx", mode: 0o600 });
  return storageName;
}

export async function readProjectFile(storagePath: string) {
  if (isPrivateBlobUrl(storagePath)) {
    if (!isBlobConfigured()) {
      if (process.env.VERCEL) throw new Error("Private project storage is not configured.");
      return null;
    }
    const result = await get(storagePath, { access: "private" });
    if (!result || result.statusCode !== 200) return null;
    return Buffer.from(await new Response(result.stream).arrayBuffer());
  }
  const filePath = resolveProjectPath(storagePath);
  if (!filePath) return null;
  try {
    return await readFile(filePath);
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
    throw error;
  }
}

export async function removeProjectFile(storagePath: string | null | undefined) {
  if (!storagePath) return;
  if (isPrivateBlobUrl(storagePath)) {
    if (isBlobConfigured()) await del(storagePath);
    else if (process.env.VERCEL) throw new Error("Private project storage is not configured.");
    return;
  }
  const filePath = resolveProjectPath(storagePath);
  if (!filePath) return;
  try {
    await unlink(filePath);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
  }
}
