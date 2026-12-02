"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  DEFAULT_SITE_FAQS,
  LEGAL_DOCUMENTS,
  type LegalDocumentContent,
  type LegalDocumentSlug,
  type PublishedLegalDocument,
  type SiteFaq,
} from "@/lib/legal-content-settings";
import { Card } from "@/components/ui";

type EditorState = {
  documents: Partial<Record<LegalDocumentSlug, PublishedLegalDocument>>;
  faqs: SiteFaq[];
};

function emptyDraft(slug: LegalDocumentSlug): LegalDocumentContent {
  const definition = LEGAL_DOCUMENTS.find((document) => document.slug === slug)!;
  return {
    slug,
    title: definition.label,
    introduction: "",
    effectiveDate: new Date().toISOString().slice(0, 10),
    sections: [{ title: "", body: "" }],
  };
}

export function LegalContentManager() {
  const [selectedSlug, setSelectedSlug] = useState<LegalDocumentSlug>(LEGAL_DOCUMENTS[0].slug);
  const [publishedDocuments, setPublishedDocuments] = useState<EditorState["documents"]>({});
  const [drafts, setDrafts] = useState<Partial<Record<LegalDocumentSlug, LegalDocumentContent>>>({});
  const [faqs, setFaqs] = useState<SiteFaq[]>(DEFAULT_SITE_FAQS);
  const [loading, setLoading] = useState(true);
  const [savingDocument, setSavingDocument] = useState(false);
  const [savingFaqs, setSavingFaqs] = useState(false);
  const [reverting, setReverting] = useState(false);
  const [error, setError] = useState("");
  const [documentMessage, setDocumentMessage] = useState("");
  const [faqMessage, setFaqMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/admin/departments/legal/content", { cache: "no-store" });
        const result = await response.json() as EditorState & { error?: string };
        if (!response.ok) throw new Error(result.error || "Could not load legal content.");
        if (active) {
          setPublishedDocuments(result.documents);
          setDrafts(result.documents);
          setFaqs(result.faqs);
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load legal content.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  const selectedDefinition = LEGAL_DOCUMENTS.find((document) => document.slug === selectedSlug)!;
  const draft = drafts[selectedSlug] ?? emptyDraft(selectedSlug);

  function updateDraft(patch: Partial<LegalDocumentContent>) {
    setDrafts((current) => ({
      ...current,
      [selectedSlug]: { ...draft, ...patch },
    }));
    setDocumentMessage("");
  }

  async function publishDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingDocument(true);
    setError("");
    setDocumentMessage("");
    try {
      const response = await fetch("/api/admin/departments/legal/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document: draft }),
      });
      const result = await response.json() as { document?: PublishedLegalDocument; error?: string };
      if (!response.ok || !result.document) throw new Error(result.error || "Could not publish the document.");
      setPublishedDocuments((current) => ({ ...current, [selectedSlug]: result.document }));
      setDrafts((current) => ({ ...current, [selectedSlug]: result.document }));
      setDocumentMessage(`${selectedDefinition.label} published on the public site.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not publish the document.");
    } finally {
      setSavingDocument(false);
    }
  }

  async function revertDocument() {
    setReverting(true);
    setError("");
    setDocumentMessage("");
    try {
      const response = await fetch("/api/admin/departments/legal/content", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: selectedSlug }),
      });
      const result = await response.json() as { reverted?: boolean; error?: string };
      if (!response.ok) throw new Error(result.error || "Could not restore the default document.");
      setPublishedDocuments((current) => {
        const next = { ...current };
        delete next[selectedSlug];
        return next;
      });
      setDrafts((current) => {
        const next = { ...current };
        delete next[selectedSlug];
        return next;
      });
      setDocumentMessage("The default legal document has been restored.");
    } catch (revertError) {
      setError(revertError instanceof Error ? revertError.message : "Could not restore the default document.");
    } finally {
      setReverting(false);
    }
  }

  async function publishFaqs(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingFaqs(true);
    setError("");
    setFaqMessage("");
    try {
      const response = await fetch("/api/admin/departments/legal/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ faqs }),
      });
      const result = await response.json() as { faqs?: SiteFaq[]; error?: string };
      if (!response.ok || !result.faqs) throw new Error(result.error || "Could not publish FAQs.");
      setFaqs(result.faqs);
      setFaqMessage("FAQs published to the site footer.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not publish FAQs.");
    } finally {
      setSavingFaqs(false);
    }
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-700">Legal publishing</p>
            <h2 className="mt-1 text-xl font-semibold">Policies &amp; trust pages</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
              Legal department changes publish immediately to the public site and are recorded in the audit log.
              Until you publish a replacement, each page keeps its current default wording.
            </p>
          </div>
          <Link className="admin-action-button" href={selectedDefinition.href} target="_blank" rel="noopener noreferrer">
            Preview published page ↗
          </Link>
        </div>
        {error ? <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p> : null}
        {loading ? <p className="py-6 text-sm text-slate-500" role="status">Loading publishing settings…</p> : (
          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(13rem,0.7fr)_minmax(0,1.3fr)]">
            <nav aria-label="Select a legal page" className="flex gap-2 overflow-x-auto pb-2 xl:flex-col xl:overflow-visible">
              {LEGAL_DOCUMENTS.map((document) => (
                <button
                  type="button"
                  key={document.slug}
                  aria-current={selectedSlug === document.slug ? "page" : undefined}
                  onClick={() => {
                    setSelectedSlug(document.slug);
                    setDocumentMessage("");
                  }}
                  className={`shrink-0 rounded-xl border px-3 py-2 text-left text-sm font-medium transition ${selectedSlug === document.slug ? "border-sky-700 bg-sky-700 text-white" : "border-slate-200 bg-white text-slate-700 hover:border-sky-300"}`}
                >
                  {document.label}
                  {publishedDocuments[document.slug] ? <span className="ml-2 text-xs opacity-80">Published</span> : null}
                </button>
              ))}
            </nav>
            <form className="grid gap-4" onSubmit={publishDocument}>
              <p className="text-sm text-slate-500">
                {publishedDocuments[selectedSlug]
                  ? `Current override published ${new Date(publishedDocuments[selectedSlug].publishedAt).toLocaleString()}.`
                  : "The existing built-in policy is public. Publish a complete replacement below when ready."}
              </p>
              <label className="block text-sm">
                <span className="text-slate-600">Page title</span>
                <input required minLength={3} maxLength={120} value={draft.title} onChange={(event) => updateDraft({ title: event.target.value })} className="theme-input mt-1 min-h-11 w-full rounded-xl border px-3 py-2" />
              </label>
              <label className="block text-sm">
                <span className="text-slate-600">Introduction</span>
                <textarea required minLength={20} maxLength={3000} rows={3} value={draft.introduction} onChange={(event) => updateDraft({ introduction: event.target.value })} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
              </label>
              <label className="block max-w-xs text-sm">
                <span className="text-slate-600">Effective date</span>
                <input required type="date" value={draft.effectiveDate} onChange={(event) => updateDraft({ effectiveDate: event.target.value })} className="theme-input mt-1 min-h-11 w-full rounded-xl border px-3 py-2" />
              </label>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Policy sections</h3>
                  <button type="button" className="admin-action-button" onClick={() => updateDraft({ sections: [...draft.sections, { title: "", body: "" }] })} disabled={draft.sections.length >= 30}>
                    Add section
                  </button>
                </div>
                {draft.sections.map((section, index) => (
                  <fieldset key={`${selectedSlug}-section-${index}`} className="grid gap-3 rounded-xl border border-slate-200 p-4">
                    <legend className="px-1 text-xs font-semibold text-slate-500">Section {index + 1}</legend>
                    <label className="block text-sm">
                      <span className="text-slate-600">Heading</span>
                      <input required minLength={2} maxLength={120} value={section.title} onChange={(event) => {
                        const sections = [...draft.sections];
                        sections[index] = { ...section, title: event.target.value };
                        updateDraft({ sections });
                      }} className="theme-input mt-1 min-h-11 w-full rounded-xl border px-3 py-2" />
                    </label>
                    <label className="block text-sm">
                      <span className="text-slate-600">Text (plain text; separate paragraphs with a blank line)</span>
                      <textarea required minLength={20} maxLength={15000} rows={5} value={section.body} onChange={(event) => {
                        const sections = [...draft.sections];
                        sections[index] = { ...section, body: event.target.value };
                        updateDraft({ sections });
                      }} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
                    </label>
                    {draft.sections.length > 1 ? <button type="button" className="w-fit text-xs font-semibold text-rose-700 underline" onClick={() => updateDraft({ sections: draft.sections.filter((_, sectionIndex) => sectionIndex !== index) })}>Remove section</button> : null}
                  </fieldset>
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                <button type="submit" disabled={savingDocument || reverting} className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
                  {savingDocument ? "Publishing…" : "Publish policy"}
                </button>
                {publishedDocuments[selectedSlug] ? (
                  <button type="button" disabled={savingDocument || reverting} onClick={() => void revertDocument()} className="admin-action-button disabled:opacity-60">
                    {reverting ? "Restoring…" : "Restore default policy"}
                  </button>
                ) : null}
              </div>
              {documentMessage ? <p className="text-sm text-emerald-700" role="status">{documentMessage}</p> : null}
            </form>
          </div>
        )}
      </Card>

      <Card>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-700">Footer content</p>
          <h2 className="mt-1 text-xl font-semibold">Frequently asked questions</h2>
          <p className="mt-2 text-sm text-slate-500">Edit, reorder, add, or remove the FAQs shown to visitors in the footer.</p>
        </div>
        <form className="mt-5 grid gap-4" onSubmit={publishFaqs}>
          {faqs.map((faq, index) => (
            <fieldset key={`faq-${index}`} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
              <legend className="px-1 text-xs font-semibold text-slate-500">Question {index + 1}</legend>
              <label className="block text-sm">
                <span className="text-slate-600">Question</span>
                <input required minLength={8} maxLength={180} value={faq.question} onChange={(event) => setFaqs((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, question: event.target.value } : item))} className="theme-input mt-1 min-h-11 w-full rounded-xl border px-3 py-2" />
              </label>
              <label className="block text-sm">
                <span className="text-slate-600">Answer</span>
                <textarea required minLength={20} maxLength={1500} rows={3} value={faq.answer} onChange={(event) => setFaqs((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, answer: event.target.value } : item))} className="theme-input mt-1 w-full rounded-xl border px-3 py-2" />
              </label>
              {faqs.length > 1 ? <button type="button" className="w-fit text-xs font-semibold text-rose-700 underline sm:col-span-2" onClick={() => setFaqs((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove question</button> : null}
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="admin-action-button" disabled={faqs.length >= 12} onClick={() => setFaqs((current) => [...current, { question: "", answer: "" }])}>Add FAQ</button>
            <button type="submit" disabled={savingFaqs} className="button-primary min-h-11 rounded-xl px-4 text-sm font-semibold disabled:opacity-60">
              {savingFaqs ? "Publishing…" : "Publish FAQs"}
            </button>
          </div>
          {faqMessage ? <p className="text-sm text-emerald-700" role="status">{faqMessage}</p> : null}
        </form>
      </Card>
    </div>
  );
}
