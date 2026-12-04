import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Direct Connect Policy | Raccoon",
  description: "How Raccoon Direct Connect works, what a fee covers, and current payment limitations.",
};

const sections: LegalSection[] = [
  {
    title: "What Direct Connect provides",
    content: (
      <p>
        Direct Connect is a paid platform feature that may unlock the introduction or employer-contact
        access described on the relevant job or project page after Paystack confirms the fee. An identity
        document is not required.
        It is not a job placement, interview, endorsement,
        response, or guarantee of employment. Employers remain responsible for their own hiring decisions.
      </p>
    ),
  },
  {
    title: "Eligibility and application steps",
    content: (
      <p>
        Before applying to roles that require Direct Connect, you may need to complete your seeker bio,
        upload a supported CV, and activate a paid connection for that specific open role. Requirements
        appear in the application flow. An active connection does not guarantee an application outcome.
      </p>
    ),
  },
  {
    title: "Price and confirmation",
    content: (
      <p>
        The quoted fee can vary by role, experience, location, demand, currency, or eligible plan. Review
        the amount, currency, and payment method shown before confirming. A quote is for the connection
        identified in the flow; do not proceed if the details are unclear or differ from what you expect.
      </p>
    ),
  },
  {
    title: "Payment methods and wallet ledger",
    content: (
      <p>
        Where offered, an eligible Raccoon wallet balance may be debited and recorded in the wallet ledger.
        A wallet balance is an internal service ledger value, not a bank account, deposit, or investment,
        and is not represented as cash. Where configured, one-time card payments use Stripe Checkout and are
        verified through signed Stripe webhooks. Direct Connect fees are collected by Paystack and open only after the signed Paystack webhook matches the amount, currency, and payment reference. Binance Pay and M-Pesa STK push
        are not available. Any sandbox checkout is a non-production simulation, not a real payment.
      </p>
    ),
  },
  {
    title: "Activation, cancellation, and refunds",
    content: (
      <p>
        A connection is active only when the service records successful payment or an eligible wallet
        debit. If you believe you were charged incorrectly, the transaction is duplicated, or the feature
        did not activate, contact support with the account email, job link, and transaction reference.
        Refund requests are reviewed against transaction status, applicable law, and the circumstances;
        this policy does not remove any mandatory refund or consumer rights. Do not send full card details
        or passwords to support.
      </p>
    ),
  },
  {
    title: "Safe use",
    content: (
      <p>
        Only use Direct Connect through the Raccoon interface. Raccoon will not ask you to send a password,
        one-time sign-in code, or full payment credentials by message. Report anyone who promises a job in
        exchange for an off-platform payment. Read the Risk Disclosure for other marketplace and hiring
        risks.
      </p>
    ),
  },
];

export default function DirectConnectPolicyPage() {
  return (
    <LegalPage
      slug="direct-connect-policy"
      title="Direct Connect Policy"
      introduction={
        <p>
          This policy explains what Direct Connect does and does not provide, how pricing is presented,
          and the current limits on payment options.
        </p>
      }
      sections={sections}
    />
  );
}
