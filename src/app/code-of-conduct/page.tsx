import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Code of Conduct | Raccoon",
  description: "Community standards for job seekers and employers using Raccoon.",
};

const sections: LegalSection[] = [
  {
    title: "Respectful, professional communication",
    content: (
      <p>
        Treat other members fairly and professionally. Do not harass, threaten, stalk, discriminate against,
        or retaliate against anyone. Keep messages relevant to the opportunity, respect boundaries, and do
        not use Raccoon to send spam or unwanted solicitations.
      </p>
    ),
  },
  {
    title: "Standards for job seekers",
    content: (
      <p>
        Use your own identity and keep your profile, CV, qualifications, work history, and application
        statements accurate. Apply only for roles you are genuinely considering. Do not impersonate another
        person, submit forged documents, share account credentials, or ask another person to apply or
        complete an assessment on your behalf.
      </p>
    ),
  },
  {
    title: "Standards for employers",
    content: (
      <p>
        Post genuine, current opportunities that you are authorized to represent. Clearly describe the
        employer, responsibilities, location or remote status, compensation, and material requirements.
        Do not mislead candidates, collect payment from them for access to a job, request sensitive
        information unrelated to recruitment, or use applications for a purpose candidates were not told
        about. Apply fair, job-related criteria and remain responsible for your hiring decisions and legal
        obligations.
      </p>
    ),
  },
  {
    title: "Privacy, safety, and assessments",
    content: (
      <p>
        Use candidate and employer information only for the recruitment purpose for which it was shared.
        Keep CVs, contact details, interview materials, and assessment results confidential; do not copy,
        publish, or disclose them without permission or a lawful basis. Assessments should be relevant,
        accessible, and administered by an authorized person. Do not use automated tools as the sole basis
        for a significant hiring decision.
      </p>
    ),
  },
  {
    title: "Payments, account security, and prohibited activity",
    content: (
      <p>
        Use only the payment flow shown in Raccoon and never misrepresent a payment or request off-platform
        payment to bypass safeguards. Keep passwords private, report suspected account compromise, and do
        not probe, disrupt, or attempt to gain unauthorized access to the platform or another account.
        Fraud, fake jobs, identity misuse, discriminatory conduct, and attempts to evade account restrictions
        are prohibited.
      </p>
    ),
  },
  {
    title: "Reporting and enforcement",
    content: (
      <p>
        Report suspected misconduct through Raccoon support and include relevant details without sharing
        unnecessary personal information. We may review reports, preserve relevant records, remove content,
        limit features, or suspend or close accounts where reasonably needed to protect members, comply with
        law, or enforce this Code and our Terms. Enforcement is subject to applicable law and any required
        notice or appeal process.
      </p>
    ),
  },
];

export default function CodeOfConductPage() {
  return (
    <LegalPage
      slug="code-of-conduct"
      title="Code of Conduct"
      introduction={
        <p>
          Raccoon works best when seekers and employers can connect in a trustworthy, safe, and respectful
          environment. These standards apply to profiles, listings, applications, messages, assessments, and
          all other interactions on the platform.
        </p>
      }
      sections={sections}
    />
  );
}
