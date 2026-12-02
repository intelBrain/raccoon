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
    <article className="mx-auto max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-200 bg-gradient-to-br from-sky-50 via-white to-indigo-50 px-6 py-8 sm:px-10 sm:py-10">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-700">Raccoon · Legal &amp; trust</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{pageTitle}</h1>
        <p className="mt-3 text-sm text-slate-500">Effective {effectiveDate}</p>
        <div className="mt-6 max-w-3xl space-y-3 leading-7 text-slate-700">{pageIntroduction}</div>
      </header>
      <div className="space-y-8 px-6 py-8 sm:px-10 sm:py-10">
        {pageSections.map((section, index) => (
          <section key={section.title}>
            <h2 className="flex items-start gap-3 text-lg font-semibold tracking-tight text-slate-900">
              <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-bold text-sky-800">
                {index + 1}
              </span>
              {section.title}
            </h2>
            <div className="mt-3 space-y-3 pl-9 leading-7 text-slate-600">{section.content}</div>
          </section>
        ))}
        {!override ? (
          <aside className="rounded-2xl border border-sky-100 bg-sky-50/70 p-4 text-sm leading-6 text-slate-600">
            This policy describes the Raccoon service and does not provide legal, employment, financial, or tax advice.
            Nothing here limits rights that cannot be limited by law.
          </aside>
        ) : null}
      </div>
      <address className="border-t border-slate-200 bg-slate-50/80 px-6 py-6 text-sm not-italic leading-6 text-slate-500 sm:px-10">
        <span className="font-semibold text-slate-700">Raccoon Inc.</span>
        <br />
        International House, 50 Essex Street, London, UK
        <br />
        Policy questions: <a className="font-medium text-sky-700 underline underline-offset-2" href={`mailto:${supportEmail}`}>{supportEmail}</a>
      </address>
    </article>
  );
}
