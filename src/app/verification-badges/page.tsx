import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Verification Badge Policy | Raccoon",
  description: "What Raccoon's gold, green, and blue verification checkmarks mean.",
};

const sections: LegalSection[] = [
  {
    title: "What the checkmarks mean",
    content: (
      <p>
        Raccoon uses a familiar checkmark-in-circle badge to show which account type has completed its
        applicable review. The colour identifies the account category; it does not promise a job, a safe
        transaction, or a particular outcome.
      </p>
    ),
  },
  {
    title: "Gold — Raccoon team",
    content: (
      <p>
        Gold marks platform and department administrator accounts operated by the Raccoon team. It identifies
        a staff role within the service; it is not an identity check or endorsement of a user&apos;s statements.
      </p>
    ),
  },
  {
    title: "Green — job seekers",
    content: (
      <p>
        Green is shown to a job seeker after Human Resources has marked the seeker&apos;s identity review as
        verified and the seeker has a paid Direct Connect recorded for an active or hired connection.
        The checkmark reflects those recorded steps only. It does not certify qualifications, work
        authorization, experience, or suitability for a role.
      </p>
    ),
  },
  {
    title: "Blue — employers",
    content: (
      <p>
        Blue is shown to an employer after Human Resources has approved all company verification documents
        on file and the employer account&apos;s review status is verified. It indicates that document review
        recorded by Raccoon; it is not a guarantee of a company&apos;s conduct, solvency, job listing, or offer.
      </p>
    ),
  },
  {
    title: "Status changes and reporting",
    content: (
      <p>
        Badges may be removed when the relevant review status or eligibility changes, or where an account is
        restricted. Do not copy, alter, or display a Raccoon checkmark in a way that could mislead others.
        Report suspected misuse to the support address below.
      </p>
    ),
  },
];

export default function VerificationBadgesPage() {
  return (
    <LegalPage
      slug="verification-badges"
      title="Verification Badge Policy"
      introduction={
        <p>
          This policy explains the role-based checkmarks shown on Raccoon accounts and company listings,
          including the reviews required for each badge.
        </p>
      }
      sections={sections}
    />
  );
}
