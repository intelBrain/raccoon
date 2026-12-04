import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms of Use | Raccoon",
  description: "Terms for using the Raccoon jobs and hiring platform.",
};

const sections: LegalSection[] = [
  {
    title: "The service and agreement",
    content: (
      <>
        <p>
          Raccoon provides an online marketplace where job seekers can explore opportunities and employers
          can publish roles and manage applications. By using the service, you agree to these terms. If you
          use Raccoon for an organization, you confirm that you are authorized to accept them for it.
        </p>
        <p>
          You must have legal capacity to use the service and meet any minimum age or employment requirements
          that apply where you live and for the role. Provide accurate account information, keep credentials
          confidential, and promptly tell us if you suspect unauthorized access.
        </p>
      </>
    ),
  },
  {
    title: "Accounts, listings, and user conduct",
    content: (
      <>
        <p>
          Keep profiles and job listings truthful, lawful, current, and relevant. Do not impersonate anyone,
          misrepresent a role or employer, upload material you do not have permission to use, or interfere
          with the security or operation of Raccoon. The Acceptable Use Policy forms part of these terms.
        </p>
        <p>
          Employers are responsible for their listings, hiring processes, legal compliance, and decisions.
          Seekers are responsible for assessing opportunities and protecting their personal information.
          Raccoon may review, remove, or restrict content and accounts where reasonably necessary for
          safety, compliance, or service integrity.
        </p>
      </>
    ),
  },
  {
    title: "Direct Connect, applications, and payments",
    content: (
      <>
        <p>
          Some application flows require a completed profile, CV, and paid Direct Connect for the specific
          role. Seekers must also have an HR-reviewed identity status before they can pay or apply. Any
          Direct Connect price and available method must be shown before you confirm. Read the
          Direct Connect Policy before paying or using a wallet balance.
        </p>
        <p>
          Where configured, one-time credit or debit card payments are processed through Stripe Checkout.
          Direct Connect fees are collected by Paystack. The connection opens only after the signed Paystack webhook matches the amount, currency, and payment reference. Binance Pay is not offered. Stripe must be
          configured with a verified webhook before production checkout is enabled. A sandbox transaction
          in a non-production environment is only a simulation and is not a real payment.
        </p>
        <p>
          Raccoon does not guarantee an interview, response, successful introduction, job offer, or hiring
          outcome. Wallet balances are service ledger entries, not bank deposits. The Risk Disclosure and
          Direct Connect Policy explain these limitations.
        </p>
      </>
    ),
  },
  {
    title: "Your content and CVs",
    content: (
      <p>
        You keep ownership of content you submit. You grant Raccoon a limited, non-exclusive permission to
        host, process, display, and share it as necessary to provide the service you request. You must have
        the rights and permissions needed to submit it. CV text is sent to OpenAI for an employer-facing
        summary only if you give separate, explicit consent.
      </p>
    ),
  },
  {
    title: "Our role and service availability",
    content: (
      <p>
        Raccoon provides tools and listings; unless expressly agreed otherwise, it is not the employer and is
        not a party to any employment agreement between users. We work to keep the service available and
        secure but cannot promise uninterrupted, error-free access. We may change or discontinue features.
        We are not responsible for another user&apos;s statements or conduct, subject to rights and liabilities
        that cannot lawfully be excluded.
      </p>
    ),
  },
  {
    title: "Suspension, changes, and applicable law",
    content: (
      <p>
        We may suspend or close access where these terms or law are breached, where needed to protect users
        or the service, or where required by law. We may update these terms; material changes will be posted
        with a new effective date. These terms are governed by the laws of England and Wales, subject to
        mandatory consumer protections that apply where you live.
      </p>
    ),
  },
  {
    title: "Contact and other policies",
    content: (
      <p>
        The Privacy, Cookie, AML &amp; Compliance, Acceptable Use, Risk Disclosure, and Direct Connect policies
        supplement these terms. Questions can be sent to Raccoon Inc. using the contact
        details below.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      slug="terms"
      title="Terms of Use"
      introduction={
        <p>
          These Terms of Service govern access to the Raccoon recruitment marketplace, including account
          creation, job listings, applications, and Direct Connect features.
        </p>
      }
      sections={sections}
    />
  );
}
