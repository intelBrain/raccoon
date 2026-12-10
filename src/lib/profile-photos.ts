import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, put } from "@vercel/blob";

export const MAX_PROFILE_PHOTO_BYTES = 2_000_000;

const LOCAL_DIRECTORY = path.join(process.cwd(), "public", "profile-photos");

export function profileImageType(buffer: Buffer): { extension: "jpg" | "png" | "webp"; mimeType: string } | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { extension: "jpg", mimeType: "image/jpeg" };
  }
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { extension: "png", mimeType: "image/png" };
  }
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    return { extension: "webp", mimeType: "image/webp" };
  }
  return null;
}

function blobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || (process.env.BLOB_STORE_ID && process.env.VERCEL_OIDC_TOKEN));
}

export async function saveProfileImage(buffer: Buffer) {
  const type = profileImageType(buffer);
  if (!type) throw new Error("Use a JPG, PNG, or WebP.");
  if (buffer.length > MAX_PROFILE_PHOTO_BYTES) throw new Error("Use a photo under 2 MB.");
  const storageName = `${randomUUID()}.${type.extension}`;
  if (blobConfigured()) {
    const blob = await put(`public/profiles/${storageName}`, buffer, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: type.mimeType,
    });
    return blob.url;
  }
  if (process.env.VERCEL) throw new Error("Photo storage is not configured.");
  await mkdir(LOCAL_DIRECTORY, { recursive: true });
  await writeFile(path.join(LOCAL_DIRECTORY, storageName), buffer, { flag: "wx" });
  return `/profile-photos/${storageName}`;
}

export async function removeProfileImage(url: string | null | undefined) {
  if (!url) return;
  if (url.startsWith("/profile-photos/")) {
    const name = path.basename(url);
    if (name && name === path.basename(name)) {
      await unlink(path.join(LOCAL_DIRECTORY, name)).catch(() => undefined);
    }
    return;
  }
  if (url.startsWith("https://")) await del(url).catch(() => undefined);
}
