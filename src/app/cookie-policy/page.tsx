import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Cookie Policy | Raccoon",
  description: "The cookies and browser storage used by the Raccoon service.",
};

const sections: LegalSection[] = [
  {
    title: "What cookies and browser storage do",
    content: (
      <p>
        Cookies are small files stored by your browser. Raccoon uses a first-party session cookie to keep
        you signed in and a preference cookie to remember your optional-cookie choice. The selected display
        theme is stored in browser local storage, which is similar browser storage but is not a cookie.
      </p>
    ),
  },
  {
    title: "Cookies currently in use",
    content: (
      <ul className="list-disc space-y-2 pl-5">
        <li><strong>nexus_session</strong> — essential authentication cookie; HTTP-only, SameSite=Lax, and valid for up to 12 hours.</li>
        <li><strong>nexus_cookie_consent</strong> — records whether optional cookies were accepted or rejected; first-party, SameSite=Lax, and stored for up to one year.</li>
        <li><strong>nexus-theme</strong> — local storage preference for the light or dark display theme; it remains in your browser until changed or cleared.</li>
      </ul>
    ),
  },
  {
    title: "Optional cookies and analytics",
    content: (
      <p>
        Optional analytics cookies are not currently active. Choosing “Accept optional” records your
        preference for future use; it does not turn on analytics cookies in the current product. Internal
        service events may be recorded in the application database and are not browser cookies.
      </p>
    ),
  },
  {
    title: "Your choices",
    content: (
      <p>
        The preference panel lets you accept or reject optional cookies. You can also clear cookies and
        local storage in your browser settings. Clearing the session cookie signs you out; blocking
        essential cookies may prevent sign-in and account features from working.
      </p>
    ),
  },
  {
    title: "Changes and contact",
    content: (
      <p>
        We will update this policy if the cookies or browser technologies used by Raccoon change. For
        questions about cookies or personal information, use the contact details below.
      </p>
    ),
  },
];

export default function CookiePolicyPage() {
  return (
    <LegalPage
      slug="cookie-policy"
      title="Cookie Policy"
      introduction={
        <p>
          This policy explains the small set of cookies and browser storage used for sign-in and
          preferences. Optional analytics cookies are not active at this time.
        </p>
      }
      sections={sections}
    />
  );
}
