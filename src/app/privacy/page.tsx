import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy | Raccoon",
  description: "How Raccoon handles personal information when you use the platform.",
};

const sections: LegalSection[] = [
  {
    title: "Who is responsible",
    content: (
      <p>
        Raccoon Inc. operates the Raccoon service from International House, 50 Essex Street,
        London, UK. For service and privacy questions, use the contact details at the end of this policy.
        Please confirm the registered legal entity and contact details before relying on them for formal notices.
      </p>
    ),
  },
  {
    title: "Information we collect",
    content: (
      <>
        <p>
          We process information you provide, including your name, email address, account credentials, role,
          department, contact details, employer or seeker profile, job listings, applications, and support
          requests. Passwords are stored as password hashes, not readable passwords.
        </p>
        <p>
          When you upload a CV, we process the file and extracted text for your profile, matching, and
          applications. If you separately consent to an AI-generated summary, the extracted text is sent to
          OpenAI for that purpose. The original CV is stored in private application storage and is available
          to an employer only in connection with an application to that employer&apos;s job, subject to access
          controls.
        </p>
        <p>
          We create operational records such as sign-in sessions, security and audit events, application
          activity, connection and wallet ledger entries, payment status, and internal service analytics.
          Successful and failed sign-ins may include IP address and browser information. We do not store
          your plaintext password. We also store your identity-review request and status; the current
          service does not provide seeker identity-document uploads or automated identity/liveness checks.
        </p>
      </>
    ),
  },
  {
    title: "How we use information",
    content: (
      <p>
        We use information to create and secure accounts, display jobs and applications, provide matching and
        connection features, process wallet ledger activity, communicate service updates, investigate misuse,
        maintain audit records, improve the service, and meet legal obligations. Under applicable UK data
        protection law, the basis may include performing our contract with you, legitimate interests in
        operating and securing the marketplace, legal obligations, or your consent. You may withdraw consent
        where processing relies on it; withdrawal does not affect processing already carried out.
      </p>
    ),
  },
  {
    title: "When information is shared",
    content: (
      <p>
        Employers receive the profile and application information needed to consider your application,
        including your three application-specific fit statements, uploaded recruitment documents,
        interview/assessment responses, and sign-off records with the account name and time.
        Hosting, private file storage, email delivery, and AI-summary providers process information for the
        services they provide. OpenAI receives extracted CV text only after you give the specific summary
        consent. When Stripe Checkout is enabled, Stripe processes payment and billing information under its
        own privacy terms; Raccoon stores transaction references, amounts, currency, and status, but does not
        receive full card numbers. Direct Connect is the fee that unlocks the next step. Raccoon stores the amount, currency, payment reference, and status, and does not ask for or store a PIN or card number. Binance Pay is not offered.
        We may disclose
        information when required by law or reasonably necessary to protect users, the service, or legal
        rights. Employers are responsible for their own handling of candidate information they receive.
      </p>
    ),
  },
  {
    title: "International transfers",
    content: (
      <p>
        Our service providers may process information outside the UK. Where data protection law requires
        safeguards for a restricted international transfer, we will use an appropriate transfer mechanism
        and supplementary protections.
      </p>
    ),
  },
  {
    title: "Retention and security",
    content: (
      <p>
        We retain information while an account is active and as needed for service delivery, disputes,
        security, legal obligations, and legitimate recordkeeping. The period depends on the information
        and purpose; contact us to ask about a particular record. We use access controls and other safeguards,
        but no internet service can guarantee absolute security. CV files are stored in private server or
        private object storage according to deployment configuration.
      </p>
    ),
  },
  {
    title: "Automated tools and AI",
    content: (
      <p>
        CV summaries and matching tools may use automated processing to organize or summarize information.
        An AI-generated summary may be incomplete or inaccurate and is not a hiring recommendation.
        Employers remain responsible for their decisions. We do not intend to make decisions with legal or
        similarly significant effects solely by automated means. See the Cookie Policy for browser storage
        details.
      </p>
    ),
  },
  {
    title: "Your data protection rights",
    content: (
      <p>
        Depending on the circumstances, you may have rights to access, correct, erase, restrict, or object
        to processing, receive a portable copy, and withdraw consent. These rights are subject to legal
        conditions and exemptions. Contact us using the details below; we may need to verify your identity.
        You may also complain to the UK Information Commissioner&apos;s Office (ICO).
      </p>
    ),
  },
  {
    title: "Updates and contact",
    content: (
      <p>
        We may update this policy as the service or law changes; the current version and effective date will
        appear here. For privacy questions or requests, email the contact address shown below or write to
        Raccoon Inc., International House, 50 Essex Street, London, UK.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      slug="privacy"
      title="Privacy Policy"
      introduction={
        <p>
          This policy explains how personal information is handled when you browse Raccoon, create an account,
          post or apply for a job, upload a CV, or use employer and department features.
        </p>
      }
      sections={sections}
    />
  );
}
