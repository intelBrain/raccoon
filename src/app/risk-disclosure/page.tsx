import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Risk Disclosure | Raccoon",
  description: "Important job-search, marketplace, technology, and payment risks for Raccoon users.",
};

const sections: LegalSection[] = [
  {
    title: "Hiring outcomes are not guaranteed",
    content: (
      <p>
        Raccoon is a marketplace, not a hiring decision-maker. A listing, profile, match score, application,
        or paid Direct Connect does not guarantee that a job is genuine, that an employer will respond, or
        that you will receive an interview or offer. Employers make their own hiring decisions.
      </p>
    ),
  },
  {
    title: "Verify people and opportunities",
    content: (
      <p>
        User-submitted profiles and job listings may be incomplete, inaccurate, outdated, or fraudulent.
        Account, KYC, or verification labels are limited to the status shown and are not a guarantee of
        identity, financial standing, safety, or employer conduct. Independently verify the employer,
        role, contract, location, and any request for money or documents before acting.
      </p>
    ),
  },
  {
    title: "Direct Connect and wallet balances",
    content: (
      <p>
        Direct Connect charges for the platform feature described at checkout, not for a job, interview,
        response, or successful introduction. Prices may differ by role, location, currency, or eligibility
        and should be reviewed before confirmation. Wallet figures are internal platform ledger entries,
        not bank deposits or investment products. Review the Direct Connect Policy for payment and refund
        information.
      </p>
    ),
  },
  {
    title: "Payment and sandbox risk",
    content: (
      <p>
        Production card checkout is available only when Stripe keys and signed webhook processing are
        configured. Direct Connect fees are collected by Paystack
        and stay pending until the signed Paystack webhook matches the amount, currency, and payment reference. Binance Pay is not available. A sandbox payment shown in a development or test environment is simulated and has no
        real settlement value. Never rely on a screenshot, email, or third-party message as proof of payment;
        check the transaction status in the service and with your payment provider.
      </p>
    ),
  },
  {
    title: "Technology, third parties, and AI",
    content: (
      <p>
        The service may be unavailable, delayed, or affected by security incidents, network failures, or
        third-party providers. Matching and AI-generated CV summaries can be inaccurate or incomplete and
        are not professional, legal, employment, financial, or tax advice. Review information before
        relying on it; hiring decisions should not be based solely on an automated summary or score.
      </p>
    ),
  },
  {
    title: "Your decisions and local requirements",
    content: (
      <p>
        You are responsible for your decisions, contracts, taxes, work authorization, and compliance with
        laws where you live and work. Do not pay a person who claims that a job or interview is guaranteed.
        If you suspect a scam or unauthorized charge, stop communicating, preserve relevant evidence, and
        contact the support address below and your relevant provider or authority.
      </p>
    ),
  },
];

export default function RiskDisclosurePage() {
  return (
    <LegalPage
      slug="risk-disclosure"
      title="Risk Disclosure"
      introduction={
        <p>
          Please review these important limitations before relying on a job listing, profile, match,
          introduction, wallet balance, or payment status on Raccoon.
        </p>
      }
      sections={sections}
    />
  );
}
