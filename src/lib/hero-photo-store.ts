import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { cachedRead, dropRead } from "@/lib/read-cache";
import { MAX_HERO_UPLOADS, type HeroPhotoMime } from "@/lib/hero-photo-files";
import { heroPlaylist, isBuiltinHeroKey, type HiddenHeroPhoto, type HeroSlide } from "@/lib/hero-photos";

export type { HiddenHeroPhoto, HeroSlide };

export type HeroLibrary = {
  slides: HeroSlide[];
  hidden: HiddenHeroPhoto[];
};

type HeroDb = Prisma.TransactionClient | typeof prisma;

function storedPhotoBytes(buffer: Buffer) {
  const bytes = new Uint8Array(buffer.byteLength);
  bytes.set(buffer);
  return bytes;
}

function libraryFromRows(rows: { id: string; kind: string; builtinKey: string | null }[]): HeroLibrary {
  const hides = rows.filter((row): row is { id: string; kind: string; builtinKey: string } => row.kind === "hide" && !!row.builtinKey && isBuiltinHeroKey(row.builtinKey));
  const uploads = rows.filter((row) => row.kind === "upload");
  return {
    slides: heroPlaylist(hides, uploads),
    hidden: hides.map((row) => ({ id: row.id, label: `Built-in photo ${row.builtinKey.slice(-2)}` })),
  };
}

async function loadHeroLibrary(db: HeroDb): Promise<HeroLibrary> {
  const rows = await db.heroPhoto.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, kind: true, builtinKey: true },
  });
  return libraryFromRows(rows);
}

export async function readHeroLibrary(db: HeroDb = prisma): Promise<HeroLibrary> {
  if (db !== prisma) return loadHeroLibrary(db);
  return cachedRead("hero", 60_000, () => loadHeroLibrary(prisma));
}

export async function addHeroPhoto(buffer: Buffer, mimeType: HeroPhotoMime, actorId: string) {
  const library = await prisma.$transaction(async (tx) => {
    const count = await tx.heroPhoto.count({ where: { kind: "upload" } });
    if (count >= MAX_HERO_UPLOADS) {
      throw new Error("The homepage already has 20 added photos. Remove one before adding another.");
    }
    const photo = await tx.heroPhoto.create({
      data: { kind: "upload", mimeType, bytes: storedPhotoBytes(buffer), createdBy: actorId },
    });
    await tx.auditLog.create({
      data: {
        action: "site.hero_photo.added",
        entity: "HeroPhoto",
        entityId: photo.id,
        userId: actorId,
        metadata: JSON.stringify({ mimeType, sizeBytes: buffer.length }),
      },
    });
    return readHeroLibrary(tx);
  });
  dropRead("hero");
  return library;
}

export async function removeHeroSlide(id: string, actorId: string) {
  const library = await prisma.$transaction(async (tx) => {
    const library = await readHeroLibrary(tx);
    if (!library.slides.some((slide) => slide.id === id)) throw new Error("That photo is not in the set.");
    if (library.slides.length <= 1) throw new Error("Keep at least one photo playing on the homepage.");
    if (id.startsWith("builtin-")) {
      const builtinKey = id.slice("builtin-".length);
      if (!isBuiltinHeroKey(builtinKey)) throw new Error("That photo is not in the set.");
      await tx.heroPhoto.upsert({
        where: { builtinKey },
        update: { kind: "hide", createdBy: actorId },
        create: { kind: "hide", builtinKey, createdBy: actorId },
      });
      await tx.auditLog.create({
        data: {
          action: "site.hero_photo.removed",
          entity: "HeroPhoto",
          entityId: builtinKey,
          userId: actorId,
          metadata: JSON.stringify({ builtinKey }),
        },
      });
      return readHeroLibrary(tx);
    }
    const removed = await tx.heroPhoto.deleteMany({ where: { id, kind: "upload" } });
    if (removed.count !== 1) throw new Error("That photo is not in the set.");
    await tx.auditLog.create({
      data: {
        action: "site.hero_photo.removed",
        entity: "HeroPhoto",
        entityId: id,
        userId: actorId,
        metadata: JSON.stringify({ id }),
      },
    });
    return readHeroLibrary(tx);
  });
  dropRead("hero");
  return library;
}

export async function restoreHeroBuiltin(id: string, actorId: string) {
  const library = await prisma.$transaction(async (tx) => {
    const row = await tx.heroPhoto.findFirst({ where: { id, kind: "hide" }, select: { id: true, builtinKey: true } });
    if (!row?.builtinKey || !isBuiltinHeroKey(row.builtinKey)) throw new Error("That photo is already in the set.");
    await tx.heroPhoto.delete({ where: { id: row.id } });
    await tx.auditLog.create({
      data: {
        action: "site.hero_photo.restored",
        entity: "HeroPhoto",
        entityId: row.id,
        userId: actorId,
        metadata: JSON.stringify({ builtinKey: row.builtinKey }),
      },
    });
    return readHeroLibrary(tx);
  });
  dropRead("hero");
  return library;
}
