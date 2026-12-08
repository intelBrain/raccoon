import path from "node:path";

export const MAX_HERO_PHOTO_BYTES = 4 * 1024 * 1024;
export const MAX_HERO_UPLOADS = 20;

export type HeroPhotoMime = "image/jpeg" | "image/png" | "image/webp";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function mimeForExtension(filename: string): HeroPhotoMime | null {
  const extension = path.extname(filename).toLowerCase();
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".png") return "image/png";
  if (extension === ".webp") return "image/webp";
  return null;
}

function reportedMimeMatches(reported: string, expected: HeroPhotoMime) {
  const type = reported.toLowerCase();
  if (!type || type === "application/octet-stream") return true;
  if (expected === "image/jpeg") return type === "image/jpeg" || type === "image/jpg" || type === "image/pjpeg";
  if (expected === "image/png") return type === "image/png" || type === "image/x-png";
  return type === "image/webp";
}

export function heroPhotoSignatureMatches(buffer: Buffer, mimeType: HeroPhotoMime) {
  if (mimeType === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE);
  }
  return buffer.length >= 12
    && buffer.subarray(0, 4).toString("ascii") === "RIFF"
    && buffer.subarray(8, 12).toString("ascii") === "WEBP";
}

export function inspectHeroPhoto(filename: string, reportedType: string, size: number, buffer: Buffer) {
  if (size <= 0 || buffer.length === 0) throw new Error("Choose a photo to add.");
  if (size > MAX_HERO_PHOTO_BYTES || buffer.length > MAX_HERO_PHOTO_BYTES) {
    throw new Error("Hero photos must be 4 MB or smaller.");
  }
  const mimeType = mimeForExtension(filename);
  if (!mimeType) throw new Error("Upload a JPEG, PNG, or WebP photo.");
  if (reportedType && !reportedMimeMatches(reportedType, mimeType)) {
    throw new Error("The selected file type does not match its extension.");
  }
  if (!heroPhotoSignatureMatches(buffer, mimeType)) {
    throw new Error("The file contents do not match a JPEG, PNG, or WebP photo.");
  }
  return mimeType;
}
