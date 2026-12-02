import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Acceptable Use Policy | Raccoon",
  description: "Rules for safe, lawful, and fair use of the Raccoon jobs marketplace.",
};

const sections: LegalSection[] = [
  {
    title: "Use the service lawfully",
    content: (
      <p>
        Use Raccoon only for lawful job-searching, hiring, and related activities. Follow applicable
        employment, equality, privacy, consumer, intellectual-property, and financial-crime laws. You are
        responsible for understanding the rules that apply to you and your location.
      </p>
    ),
  },
  {
    title: "Honest accounts and job listings",
    content: (
      <p>
        Do not use a false identity, impersonate another person or employer, misstate qualifications or
        job conditions, advertise a nonexistent role, or use a job listing to obtain money or sensitive
        information under false pretences. Do not discriminate unlawfully, harass, threaten, or exploit
        another person.
      </p>
    ),
  },
  {
    title: "Respect privacy and intellectual property",
    content: (
      <p>
        Do not publish another person&apos;s contact details, CV, application, or confidential information
        without authority. Do not upload content that infringes copyright, trade marks, confidentiality,
        or privacy rights. Use applicant information only for the hiring purpose for which it was shared
        and retain it only as permitted by law.
      </p>
    ),
  },
  {
    title: "No spam, scraping, or unauthorized automation",
    content: (
      <p>
        Do not send unsolicited bulk messages, harvest user data, scrape listings or profiles, create
        accounts in bulk, or use bots or scripts to access the service without written authorization.
        Do not bypass rate limits or interfere with platform availability.
      </p>
    ),
  },
  {
    title: "Protect platform security",
    content: (
      <p>
        Do not probe, scan, or test systems without authorization; access another user&apos;s account; bypass
        permissions; introduce malware; exploit a vulnerability; or disrupt the service. Report a suspected
        security issue privately to the support contact below and do not access or disclose other users&apos;
        data.
      </p>
    ),
  },
  {
    title: "Enforcement and reporting",
    content: (
      <p>
        We may investigate reports, remove content, limit features, or suspend or block accounts where
        reasonably necessary to enforce this policy, protect users, or comply with law. We may preserve
        records and refer suspected unlawful activity to competent authorities where appropriate. Contact
        support to report a concern and include relevant URLs or account details without sending passwords.
      </p>
    ),
  },
];

export default function AcceptableUsePage() {
  return (
    <LegalPage
      slug="acceptable-use"
      title="Acceptable Use Policy"
      introduction={
        <p>
          These rules help keep job seekers, employers, and the Raccoon marketplace safer. They apply to
          every account and form part of the Terms of Service.
        </p>
      }
      sections={sections}
    />
  );
}
