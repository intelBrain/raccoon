import {
  containsRetiredPayNumber,
  isGuidePaymentQuestion,
  matchGuidePair,
  type GuidePair,
} from "./guide-match.ts";

export type HelpChatLink = { label: string; href: string };

export const PAYSTACK_PAYMENT_ANSWER =
  "Pay the Direct Connect fee with Paystack (card) from the pricing page or the job. You confirm the payment on Paystack.";

const paymentLinks: HelpChatLink[] = [
  { label: "Payment and pricing details", href: "/pricing" },
  { label: "Browse jobs", href: "/jobs" },
];

export function answerQuestion(question: string, pairs: readonly GuidePair[] = []): { text: string; links: HelpChatLink[] } {
  const saved = matchGuidePair(question, pairs);
  if (saved && !(isGuidePaymentQuestion(question) && containsRetiredPayNumber(saved.answer))) {
    return { text: saved.answer, links: [] };
  }

  const query = question.toLowerCase().replace(/[’‘]/g, "'");

  if (/^(hi|hello|hey|good morning|good afternoon)\b/.test(query)) {
    return {
      text: "Hi. I can help with jobs, applications, employer accounts, Direct Connect, and payments.",
      links: [{ label: "Browse jobs", href: "/jobs" }],
    };
  }

  if (isGuidePaymentQuestion(question)) {
    return { text: PAYSTACK_PAYMENT_ANSWER, links: paymentLinks };
  }

  if (/\b(employer|hiring|hire|recruit|recruiting|company profile|post(?:ing)? (?:a )?jobs?)\b/.test(query)) {
    return {
      text: "Register as an employer to set up your company and post roles. You manage applicants from the employer dashboard.",
      links: [
        { label: "Create employer account", href: "/register?role=employer" },
        { label: "Sign in", href: "/login" },
      ],
    };
  }

  if (/\b(verif|badge|gold|checkmark|bio)\b/.test(query)) {
    return {
      text: "The green seeker badge needs a sample project with a title and summary, a CV on file, three skill points, and a paid Direct Connect. An identity document is not required.",
      links: [
        { label: "Open seeker workspace", href: "/seeker" },
        { label: "Verification badge policy", href: "/verification-badges" },
        { label: "Browse jobs", href: "/jobs" },
      ],
    };
  }

  if (/\b(direct connect|connect|contact (?:an? )?employer|introduction|introduce me)\b/.test(query)) {
    return {
      text: "Open a job or project, review the fee, and pay it with Paystack (card). Being awarded the work also needs a sample project, a CV, and three skill points. An identity document is not required.",
      links: [
        { label: "Explore jobs", href: "/jobs" },
        { label: "View pricing", href: "/pricing" },
      ],
    };
  }

  if (/\b(profile|resume|résumé|cv|bio|upload)\b/.test(query)) {
    return {
      text: "Sign in and open your seeker workspace to add a sample project, three skill points, and your CV. An identity document is not required to be awarded work.",
      links: [
        { label: "Open seeker workspace", href: "/seeker" },
        { label: "Sign in", href: "/login" },
      ],
    };
  }

  if (/\b(job|jobs|role|roles|search|find work|find a job|career|apply|application|applications)\b/.test(query)) {
    return {
      text: "Search open roles by keyword, location, or work mode. To be awarded work, add a sample project, upload your CV, write three skill points, and pay Direct Connect for that job or project with Paystack (card).",
      links: [
        { label: "Browse jobs", href: "/jobs" },
        { label: "Create seeker account", href: "/register" },
      ],
    };
  }

  if (/\b(login|log in|sign in|account|register|registration|password|otp|mfa|two.factor)\b/.test(query)) {
    return {
      text: "Sign in with your email and password, or register as a job seeker or employer. If a one-time code is on, enter it after you sign in.",
      links: [
        { label: "Sign in", href: "/login" },
        { label: "Create account", href: "/register" },
      ],
    };
  }

  return {
    text: "I can help with jobs, applications, employer accounts, Direct Connect, and payments. Try a suggested question, or use the links below.",
    links: [
      { label: "Browse jobs", href: "/jobs" },
      { label: "View pricing", href: "/pricing" },
    ],
  };
}
