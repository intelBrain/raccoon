import type { ReactNode } from "react";
import { getContactEmails } from "@/lib/contacts";
import { getPublishedLegalDocument } from "@/lib/legal-content";
import type { LegalDocumentSlug } from "@/lib/legal-content-settings";

export type LegalSection = {
  title: string;
  content: ReactNode;
};

function paragraphs(text: string) {
  return text.split(/\r?\n\s*\r?\n/).map((paragraph) => paragraph.trim()).filter(Boolean).map((paragraph, index) => (
    <p key={`${index}-${paragraph.slice(0, 20)}`} className="whitespace-pre-wrap">{paragraph}</p>
  ));
}

export async function LegalPage({
  title,
  introduction,
  sections,
  slug,
}: {
  title: string;
  introduction: ReactNode;
  sections: LegalSection[];
  slug?: LegalDocumentSlug;
}) {
  const override = slug ? await getPublishedLegalDocument(slug) : null;
  const supportEmail = getContactEmails().support;
  const pageTitle = override?.title ?? title;
  const pageIntroduction = override ? paragraphs(override.introduction) : introduction;
  const pageSections = override
    ? override.sections.map((section) => ({ title: section.title, content: paragraphs(section.body) }))
    : sections;
  const effectiveDate = override
    ? new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${override.effectiveDate}T00:00:00.000Z`))
    : "1 December 2026";

  return (
    <article className="legal-document">
      <header className="legal-document-header">
        <p className="eyebrow-label">Raccoon · Legal &amp; trust</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{pageTitle}</h1>
        <p className="mt-3 text-sm text-slate-500">Effective {effectiveDate}</p>
        <div className="mt-6 max-w-3xl space-y-3 leading-7">{pageIntroduction}</div>
      </header>
      <div className="space-y-8 px-6 py-8 sm:px-10 sm:py-10">
        {pageSections.map((section, index) => (
          <section key={section.title}>
            <h2 className="flex items-start gap-3 text-lg font-semibold tracking-tight">
              <span className="legal-section-index">{index + 1}</span>
              {section.title}
            </h2>
            <div className="legal-section-body">{section.content}</div>
          </section>
        ))}
        {!override ? (
          <aside className="legal-note">
            This policy describes the Raccoon service and does not provide legal, employment, financial, or tax advice.
            Nothing here limits rights that cannot be limited by law.
          </aside>
        ) : null}
      </div>
      <address className="legal-document-footer">
        <span className="font-semibold">Raccoon Inc.</span>
        <br />
        International House, 50 Essex Street, London, UK
        <br />
        Policy questions: <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
      </address>
    </article>
  );
}
