import Link from "next/link";
import { getContactEmails } from "@/lib/contacts";
import { getSocialLinks } from "@/lib/social";
import { SOCIAL_PLATFORMS } from "@/lib/social-settings";
import { getPublishedSiteFaqs } from "@/lib/legal-content";
import { LEGAL_DOCUMENTS } from "@/lib/legal-content-settings";
import { BrandSocialIcon } from "@/components/brand-social-icon";

export async function SiteFooter() {
  const contacts = getContactEmails();
  const [socialLinks, faqs] = await Promise.all([getSocialLinks(), getPublishedSiteFaqs()]);
  const socialProfiles = SOCIAL_PLATFORMS.flatMap((platform) => {
    const href = socialLinks[platform.id];
    return href ? [{ ...platform, href }] : [];
  });

  return (
    <footer className="site-footer home-footer" data-footer="home">
      <div className="footer-shell mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <a href="/" aria-label="Raccoon. A Future You Love" className="footer-brand">
          <img src="/raccoon-logo-footer.webp?v=2" alt="" width={309} height={51} decoding="async" className="footer-brand-mark" />
          <span className="footer-brand-slogan">A Future You Love</span>
        </a>

        <div className="footer-columns">
          <section aria-labelledby="footer-company-title">
            <h2 id="footer-company-title">Company</h2>
            <p><Link className="footer-link" href="/portfolio">Verified work</Link></p>
            <p><Link className="footer-link" href="/about">About us</Link></p>
          </section>

          <section aria-labelledby="footer-contact-title">
            <h2 id="footer-contact-title">Contact</h2>
            <div className="footer-contact">
              <a className="footer-link" href={`mailto:${contacts.information}`}>
                <span>Information</span>
                {contacts.information}
              </a>
              <a className="footer-link" href={`mailto:${contacts.service}`}>
                <span>Service</span>
                {contacts.service}
              </a>
              <a className="footer-link" href={`mailto:${contacts.support}`}>
                <span>Support</span>
                {contacts.support}
              </a>
            </div>
          </section>

          <section aria-labelledby="footer-policies-title">
            <h2 id="footer-policies-title">Policies</h2>
            <nav aria-label="Legal and service policies" className="footer-policies">
              {LEGAL_DOCUMENTS.map((item) => (
                <Link key={item.slug} className="footer-link" href={item.href}>
                  {item.label}
                </Link>
              ))}
            </nav>
          </section>
        </div>

        {socialProfiles.length ? (
          <section className="footer-social-block" aria-labelledby="footer-social-title">
            <h2 id="footer-social-title">Follow Raccoon</h2>
            <nav aria-label="Raccoon social media" className="footer-social-row">
              {socialProfiles.map((platform) => (
                <a
                  key={platform.id}
                  href={platform.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-chip footer-social-logo"
                  aria-label={`${platform.label} (opens in a new tab)`}
                >
                  <BrandSocialIcon platform={platform.id} className="footer-social-icon" />
                </a>
              ))}
            </nav>
          </section>
        ) : null}

        <details className="footer-faq-disclosure">
          <summary id="footer-faq-title" className="footer-faq-summary">
            <span>FAQs</span>
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="footer-faq-chevron">
              <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </summary>
          <div className="footer-faq-grid">
            {faqs.map((faq) => (
              <details key={faq.question}>
                <summary>{faq.question}</summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </details>

        <div className="footer-place">
          <p className="made-in-london">
            Raccoon Technology Limited · Made in London<img src="/uk-flag.svg" width={20} height={10} alt="United Kingdom" className="uk-flag" style={{ width: 20, height: 10 }} />
          </p>
          <address className="not-italic">International House, 50 Essex Street, London, UK</address>
        </div>

        <div className="footer-legal">
          <p>Raccoon® is a registered trademark of Raccoon Technology Limited.</p>
          <p>© {new Date().getFullYear()} Raccoon Technology Limited.</p>
        </div>
      </div>
    </footer>
  );
}
