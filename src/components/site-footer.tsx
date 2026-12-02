import Link from "next/link";
import Image from "next/image";
import { getContactEmails } from "@/lib/contacts";
import { getSocialLinks } from "@/lib/social";
import { SOCIAL_PLATFORMS } from "@/lib/social-settings";
import { getPublishedSiteFaqs } from "@/lib/legal-content";
import { LEGAL_DOCUMENTS } from "@/lib/legal-content-settings";
import { BrandSocialIcon } from "@/components/brand-social-icon";

export async function SiteFooter() {
  const contacts = getContactEmails();
  const [socialLinks, faqs] = await Promise.all([getSocialLinks(), getPublishedSiteFaqs()]);

  return (
    <footer className="border-t border-slate-200 bg-white/70 dark:border-white/10 dark:bg-slate-950/30">
      <div className="mx-auto w-full max-w-7xl px-4 py-9 text-sm text-slate-500">
        <section className="border-b border-slate-200 pb-6 dark:border-white/10" aria-labelledby="footer-faq-title">
          <details className="footer-faq-disclosure">
            <summary id="footer-faq-title" className="footer-faq-summary">
              <span>Frequently asked questions</span>
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="footer-faq-chevron">
                <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </summary>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {faqs.map((faq) => (
                <details key={faq.question} className="rounded-xl border border-slate-200 bg-white/70 p-4 dark:border-white/10 dark:bg-slate-900/50">
                  <summary className="cursor-pointer font-semibold text-slate-800 dark:text-slate-100">{faq.question}</summary>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{faq.answer}</p>
                </details>
              ))}
            </div>
          </details>
        </section>
        <div className="grid gap-9 border-b border-slate-200 pb-8 dark:border-white/10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
          <div className="space-y-3">
            <Link href="/" aria-label="Raccoon home" className="inline-flex rounded-lg bg-white p-1">
              <Image src="/raccoon-logo.png" alt="" width={881} height={245} className="h-auto w-36" />
            </Link>
            <p>Raccoon Inc. · Made in London</p>
            <address className="not-italic">International House, 50 Essex Street, London, UK</address>
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-700 dark:text-slate-300">Contact us</p>
              <p>Information: <a className="font-medium transition hover:text-sky-700" href={`mailto:${contacts.information}`}>{contacts.information}</a></p>
              <p>Service: <a className="font-medium transition hover:text-sky-700" href={`mailto:${contacts.service}`}>{contacts.service}</a></p>
              <p>Support: <a className="font-medium transition hover:text-sky-700" href={`mailto:${contacts.support}`}>{contacts.support}</a></p>
            </div>
          </div>
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-slate-700 dark:text-slate-300">Legal &amp; trust</p>
            <nav aria-label="Legal and service policies" className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
              {LEGAL_DOCUMENTS.map((item) => (
                <Link
                  key={item.slug}
                  className="w-fit rounded-md underline decoration-slate-300 underline-offset-4 transition hover:text-sky-700 hover:decoration-sky-500 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-600"
                  href={item.href}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
        <section className="border-b border-slate-200 py-7 dark:border-white/10" aria-labelledby="footer-social-title">
          <h2 id="footer-social-title" className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-slate-700 dark:text-slate-300">
            Follow Raccoon
          </h2>
          <nav aria-label="Raccoon social media" className="flex flex-wrap gap-2">
            {SOCIAL_PLATFORMS.map((platform) => {
              const href = socialLinks[platform.id];
              return href ? (
                <a
                  key={platform.id}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-sky-300 hover:text-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
                >
                  <BrandSocialIcon platform={platform.id} className="h-4 w-4" />
                  {platform.label} <span aria-hidden="true">↗</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              ) : null;
            })}
            {Object.values(socialLinks).every((href) => !href) ? (
              <p className="text-sm">Official social profiles will be listed here once configured.</p>
            ) : null}
          </nav>
        </section>
        <p className="pt-5 text-xs">© 2026 Raccoon Inc. All rights reserved.</p>
      </div>
    </footer>
  );
}
