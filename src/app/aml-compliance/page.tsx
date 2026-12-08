import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "AML & Compliance Policy | Raccoon",
  description: "Raccoon's financial-crime prevention and compliance commitments and current service limitations.",
};

const sections: LegalSection[] = [
  {
    title: "Purpose and scope",
    content: (
      <p>
        This policy describes how the Raccoon recruitment marketplace addresses misuse and financial-crime
        risk. It applies to job seekers, employers, administrators, and anyone using Raccoon. It is a
        service policy, not a statement that Raccoon is authorized to provide regulated financial services
        or that every control described here is technically automated.
      </p>
    ),
  },
  {
    title: "What the service does",
    content: (
      <p>
        Raccoon provides job listings, applications, and Direct Connect features. It is not intended to be a
        bank, investment platform, crypto exchange, money-transfer service, or custodian of customer funds.
        A wallet balance shown in the service is an internal ledger value for eligible platform features;
        it is not a bank deposit and is not represented as cash or electronic money. The legal treatment of
        any stored-value feature depends on how it is operated and must be confirmed before commercial
        launch.
      </p>
    ),
  },
  {
    title: "Current payment limitations",
    content: (
      <p>
        Card checkout is processed by Stripe only when account credentials and signed webhook verification
        are configured. Direct Connect is the fee that unlocks the next step, and it is accepted only when the payment matches the amount, currency, and reference. Binance Pay is not offered. Non-production sandbox checkout
        simulates a payment and must not be used as proof of a real transaction. Do not send funds to an
        account or wallet based on an unverified message claiming to represent Raccoon.
      </p>
    ),
  },
  {
    title: "Prohibited financial-crime activity",
    content: (
      <p>
        Do not use Raccoon to launder proceeds of crime, finance terrorism, evade sanctions, commit fraud,
        impersonate a person or company, use stolen payment credentials, conceal the source or destination
        of funds, or facilitate bribery, trafficking, or other unlawful conduct. Do not offer jobs as a
        pretext to collect money, banking credentials, identity documents, or other sensitive information
        without a lawful and clearly disclosed reason.
      </p>
    ),
  },
  {
    title: "Account review and platform controls",
    content: (
      <p>
        We may review account, listing, payment-ledger, and security records; request information where
        lawful and appropriate; restrict or suspend access; and cooperate with lawful requests from
        competent authorities. Reviews may be manual and may be limited by available information. The
        current product does not provide identity-document storage or automated sanctions screening.
        Seeker identity status is reviewed manually by HR; a status label is not, by itself, proof that an
        identity or business has been independently verified.
      </p>
    ),
  },
  {
    title: "Reporting concerns",
    content: (
      <p>
        Report suspected fraud, account takeover, payment misuse, or a suspicious job through the support
        contact below. Include the relevant account email, job link, and transaction reference if available;
        do not email passwords, full card numbers, or unnecessary identity documents. We may preserve
        relevant records and provide information to authorities where required or permitted by law.
      </p>
    ),
  },
  {
    title: "Compliance status and future changes",
    content: (
      <p>
        Applicable anti-money laundering, sanctions, payment-services, and reporting duties depend on the
        service, jurisdictions, providers, and transaction flows. Before enabling live payments, holding
        customer funds, or expanding financial features, the operator must obtain qualified legal advice,
        determine any registration or licensing requirements, and implement suitable controls and provider
        verification. This policy does not certify regulatory compliance or replace those steps.
      </p>
    ),
  },
];

export default function AmlCompliancePage() {
  return (
    <LegalPage
      slug="aml-compliance"
      title="AML & Financial Crime Compliance"
      introduction={
        <p>
          Raccoon prohibits the use of its hiring marketplace for financial crime. This policy is
          deliberately clear about the current product: live external checkout and automated sanctions
          screening are not enabled.
        </p>
      }
      sections={sections}
    />
  );
}
