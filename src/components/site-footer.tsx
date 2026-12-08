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
    <footer className="site-footer">
      <div className="footer-shell mx-auto w-full max-w-7xl px-4 py-9 text-sm text-slate-500">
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
            <a href="/" aria-label="Raccoon home" className="inline-flex rounded-lg bg-white p-1">
              <Image src="/raccoon-logo.png" alt="" width={881} height={245} className="h-auto w-36" />
            </a>
            <p><Link className="footer-link" href="/portfolio">Verified work</Link></p>
            <p className="made-in-london">
              Raccoon Technology Limited · Made in London<img src="/uk-flag.svg" width={20} height={10} alt="United Kingdom" className="uk-flag" style={{ width: 20, height: 10 }} />
            </p>
            <address className="not-italic">International House, 50 Essex Street, London, UK</address>
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-700 dark:text-slate-300">Contact us</p>
              <p>Information: <a className="footer-link" href={`mailto:${contacts.information}`}>{contacts.information}</a></p>
              <p>Service: <a className="footer-link" href={`mailto:${contacts.service}`}>{contacts.service}</a></p>
              <p>Support: <a className="footer-link" href={`mailto:${contacts.support}`}>{contacts.support}</a></p>
            </div>
          </div>
          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-slate-700 dark:text-slate-300">Legal &amp; trust</p>
            <nav aria-label="Legal and service policies" className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
              {LEGAL_DOCUMENTS.map((item) => (
                <Link
                  key={item.slug}
                  className="footer-link"
                  href={item.href}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
        <section className="footer-social-block border-b border-slate-200 py-7 dark:border-white/10" aria-labelledby="footer-social-title">
          <h2 id="footer-social-title" className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-slate-700 dark:text-slate-300">
            Follow Raccoon
          </h2>
          <nav aria-label="Raccoon social media" className="footer-social-row flex flex-wrap gap-2">
            {SOCIAL_PLATFORMS.map((platform) => {
              const href = socialLinks[platform.id];
              return href ? (
                <a
                  key={platform.id}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-chip footer-social-logo"
                  aria-label={`${platform.label} (opens in a new tab)`}
                >
                  <BrandSocialIcon platform={platform.id} className="footer-social-icon" />
                </a>
              ) : null;
            })}
            {Object.values(socialLinks).every((href) => !href) ? (
              <p className="text-sm">Official social profiles will be listed here once configured.</p>
            ) : null}
          </nav>
        </section>
        <div className="footer-legal">
          <p>Raccoon® is a registered trademark of Raccoon Technology Limited.</p>
          <p>© {new Date().getFullYear()} Raccoon Technology Limited.</p>
        </div>
      </div>
    </footer>
  );
}
