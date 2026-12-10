import { prisma } from "@/lib/db";
import { cachedRead, dropRead } from "@/lib/read-cache";
import {
  DEFAULT_SITE_FAQS,
  LEGAL_DOCUMENTS,
  isLegalDocumentSlug,
  parseLegalDocumentInput,
  parsePublishedLegalDocument,
  parseSiteFaqPayload,
  parseSiteFaqs,
  type LegalDocumentContent,
  type LegalDocumentSlug,
  type PublishedLegalDocument,
  type SiteFaq,
} from "@/lib/legal-content-settings";

const FAQS_KEY = "legal_site_faqs";

function documentKey(slug: LegalDocumentSlug) {
  return `legal_document_${slug}`;
}

function readDocumentFlag(flag: { key: string; enabled: boolean; payload: string } | undefined) {
  if (!flag || !flag.enabled) return null;
  const document = parsePublishedLegalDocument(flag.payload);
  if (!document || !isLegalDocumentSlug(flag.key.replace(/^legal_document_/, "")) ||
    document.slug !== flag.key.replace(/^legal_document_/, "")) {
    console.error(`Ignoring invalid published legal document in feature flag ${flag.key}.`);
    return null;
  }
  return document;
}

export async function getPublishedLegalDocument(slug: LegalDocumentSlug) {
  return cachedRead(`legal:${slug}`, 60_000, async () => {
    const flag = await prisma.featureFlag.findUnique({ where: { key: documentKey(slug) } });
    return readDocumentFlag(flag ?? undefined);
  });
}

export async function getPublishedSiteFaqs(): Promise<SiteFaq[]> {
  return cachedRead("faqs", 60_000, async () => {
    const flag = await prisma.featureFlag.findUnique({ where: { key: FAQS_KEY } });
    if (!flag || !flag.enabled) return DEFAULT_SITE_FAQS;
    const faqs = parseSiteFaqPayload(flag.payload);
    if (!faqs) {
      console.error("Ignoring invalid published FAQ feature flag.");
      return DEFAULT_SITE_FAQS;
    }
    return faqs;
  });
}

export async function getLegalEditorState() {
  const keys = [...LEGAL_DOCUMENTS.map(({ slug }) => documentKey(slug)), FAQS_KEY];
  const flags = await prisma.featureFlag.findMany({ where: { key: { in: keys } } });
  const byKey = new Map(flags.map((flag) => [flag.key, flag]));
  const documents: Partial<Record<LegalDocumentSlug, PublishedLegalDocument>> = {};
  for (const { slug } of LEGAL_DOCUMENTS) {
    const document = readDocumentFlag(byKey.get(documentKey(slug)));
    if (document) documents[slug] = document;
  }
  const faqFlag = byKey.get(FAQS_KEY);
  const faqs = faqFlag?.enabled ? parseSiteFaqPayload(faqFlag.payload) : null;
  return { documents, faqs: faqs ?? DEFAULT_SITE_FAQS };
}

export async function saveLegalDocument(input: LegalDocumentContent, actorId: string) {
  const document = parseLegalDocumentInput(input);
  if (!document) throw new Error("LEGAL_DOCUMENT_INVALID");
  const key = documentKey(document.slug);
  const publishedAt = new Date().toISOString();
  const published: PublishedLegalDocument = { ...document, publishedAt };
  const payload = JSON.stringify(published);
  return prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: { key },
      update: { enabled: true, payload },
      create: { key, enabled: true, payload },
    });
    await transaction.auditLog.create({
      data: {
        action: "legal.content.published",
        entity: "LegalDocument",
        entityId: flag.id,
        userId: actorId,
        metadata: JSON.stringify({ slug: document.slug, effectiveDate: document.effectiveDate, publishedAt }),
      },
    });
    dropRead(`legal:${document.slug}`);
    return published;
  });
}

export async function saveSiteFaqs(input: unknown, actorId: string) {
  const faqs = parseSiteFaqs(input);
  if (!faqs) throw new Error("LEGAL_FAQS_INVALID");
  const payload = JSON.stringify(faqs);
  return prisma.$transaction(async (transaction) => {
    const flag = await transaction.featureFlag.upsert({
      where: { key: FAQS_KEY },
      update: { enabled: true, payload },
      create: { key: FAQS_KEY, enabled: true, payload },
    });
    await transaction.auditLog.create({
      data: {
        action: "legal.faqs.published",
        entity: "FeatureFlag",
        entityId: flag.id,
        userId: actorId,
        metadata: JSON.stringify({ faqCount: faqs.length }),
      },
    });
    dropRead("faqs");
    return faqs;
  });
}

export async function revertLegalDocument(slug: LegalDocumentSlug, actorId: string) {
  const key = documentKey(slug);
  return prisma.$transaction(async (transaction) => {
    const existing = await transaction.featureFlag.findUnique({ where: { key }, select: { id: true } });
    if (!existing) return false;
    await transaction.featureFlag.delete({ where: { key } });
    await transaction.auditLog.create({
      data: {
        action: "legal.content.reverted",
        entity: "LegalDocument",
        entityId: existing.id,
        userId: actorId,
        metadata: JSON.stringify({ slug }),
      },
    });
    dropRead(`legal:${slug}`);
    return true;
  });
}
