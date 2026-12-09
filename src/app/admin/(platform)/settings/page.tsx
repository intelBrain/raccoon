import Link from "next/link";
import { AdminFlash, ConfirmPost, StatusPill } from "@/components/admin-ui";
import { AdminSiteSettings } from "@/components/admin-site-settings";
import { DirectConnectFeeSettings } from "@/components/direct-connect-fee-settings";
import { SubscriptionSettings } from "@/components/subscription-settings";
import { GuideEditor } from "@/components/guide-editor";
import { HomepageFeedbackEditor } from "@/components/homepage-feedback-editor";
import { FeedbackReview } from "@/components/feedback-review";
import { Card } from "@/components/ui";
import {
  getCommissionBps,
  getNotificationTemplates,
  getPayoutCurrencies,
} from "@/lib/admin-actions";
import { oneParam, parseCommissionBps, parsePayoutCurrencies, safeFlash } from "@/lib/admin-control";
import { prisma } from "@/lib/db";
import { getDirectConnectOffer } from "@/lib/direct-connect-fee";
import { smtpIsConfigured } from "@/lib/email";
import { getGuidePairs } from "@/lib/guide-store";
import { getHomepageFeedback } from "@/lib/homepage-feedback-store";
import { pendingFeedback } from "@/lib/platform-feedback";
import { getHomepagePresentation } from "@/lib/homepage-header-store";
import { getHomepageStatOverrides } from "@/lib/homepage-stats-store";
import { getBlackNovemberPromo, readOffer } from "@/lib/promo";
import { getSubscriptionProgram } from "@/lib/subscription-store";
import { getSocialLinks } from "@/lib/social";
import { readHeroLibrary } from "@/lib/hero-photo-store";
import { getPathwaySettings } from "@/lib/pathways-store";
import { PathwaySettingsForm } from "@/components/pathway-settings-form";
import { SettingsMenu } from "@/components/settings-menu";
import { openJobWhere } from "@/lib/listing-visibility";

export const dynamic = "force-dynamic";

export default async function PlatformSettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const confirm = oneParam(query.confirm);
  const [
    commission,
    currencies,
    templates,
    promo,
    christmas,
    january,
    socialLinks,
    directConnect,
    subscription,
    flags,
    homepageStats,
    homepagePresentation,
    guidePairs,
    feedbackPosts,
    waitingFeedback,
    liveOpenJobs,
    liveSeekers,
    liveEmployers,
    heroLibrary,
    pathways,
  ] = await Promise.all([
    getCommissionBps(),
    getPayoutCurrencies(),
    getNotificationTemplates(),
    getBlackNovemberPromo(),
    readOffer("christmas"),
    readOffer("january"),
    getSocialLinks(),
    getDirectConnectOffer(),
    getSubscriptionProgram(),
    prisma.featureFlag.findMany({ select: { id: true, key: true, enabled: true }, orderBy: { key: "asc" } }),
    getHomepageStatOverrides(),
    getHomepagePresentation(),
    getGuidePairs(),
    getHomepageFeedback(),
    pendingFeedback(),
    prisma.job.count({ where: openJobWhere }),
    prisma.user.count({ where: { role: "seeker", status: "active", deletedAt: null } }),
    prisma.user.count({ where: { role: "employer", status: "active", deletedAt: null } }),
    readHeroLibrary(),
    getPathwaySettings(),
  ]);
  let draftBps: number | null = null;
  let commissionError = "";
  if (confirm === "commission") {
    try {
      draftBps = parseCommissionBps(oneParam(query.draftBps));
    } catch (error) {
      commissionError = error instanceof Error ? error.message : "Enter a whole number from 0 to 2000.";
    }
  }
  let draftCodes: string[] | null = null;
  let currencyError = "";
  if (confirm === "currencies") {
    try {
      draftCodes = parsePayoutCurrencies(oneParam(query.draftCodes));
    } catch (error) {
      currencyError = error instanceof Error ? error.message : "Enter 3-letter currency codes.";
    }
  }
  const mailReady = smtpIsConfigured();

  return (
    <div className="admin-page">
      <header className="admin-page-head">
        <h1>Platform settings</h1>
        <p>Fees, notices, and homepage.</p>
      </header>
      <AdminFlash notice={safeFlash(oneParam(query.notice))} error={safeFlash(oneParam(query.error) || commissionError || currencyError)} />
      <SettingsMenu />
      <section className="admin-panel" id="commission">
        <h2>Commission</h2>
        <p className="admin-note">Basis points, 0 to 2000. 100 is 1%. Saving does not move a payment.</p>
        <p>Current: {commission} basis points</p>
        {confirm === "commission" && draftBps !== null ? (
          <ConfirmPost
            fields={{ action: "settings-commission", basisPoints: String(draftBps), returnTo: "/admin/settings" }}
            consequence={`This sets the platform commission to ${draftBps} basis points. No payment is moved.`}
            submitLabel="Save commission"
            cancelHref="/admin/settings"
          />
        ) : (
          <form className="admin-filters" method="get">
            <input type="hidden" name="confirm" value="commission" />
            <label>Basis points<input name="draftBps" defaultValue={oneParam(query.draftBps) || String(commission)} inputMode="numeric" /></label>
            <button type="submit">Review commission</button>
          </form>
        )}
      </section>
      <section className="admin-panel" id="currencies">
        <h2>Payout currencies</h2>
        <p className="admin-note">3-letter codes. No conversion.</p>
        <p>{currencies.length ? currencies.join(", ") : "None enabled."}</p>
        {confirm === "currencies" && draftCodes ? (
          <ConfirmPost
            fields={{ action: "settings-currencies", codes: draftCodes.join(","), returnTo: "/admin/settings" }}
            consequence={draftCodes.length
              ? `This enables payout currencies ${draftCodes.join(", ")}. No exchange rates are saved.`
              : "This clears the payout currency allow-list. No exchange rates are saved."}
            submitLabel="Save currencies"
            cancelHref="/admin/settings"
          />
        ) : (
          <form className="admin-filters" method="get">
            <input type="hidden" name="confirm" value="currencies" />
            <label>Codes<input name="draftCodes" defaultValue={oneParam(query.draftCodes) || currencies.join(", ")} placeholder="USD, KES, GBP" /></label>
            <button type="submit">Review currencies</button>
          </form>
        )}
      </section>
      <section className="admin-panel" id="templates">
        <h2>Notification templates</h2>
        <p className="admin-note">{mailReady
          ? "SMTP is configured. These templates are sent only when a notice is dispatched."
          : "SMTP is not configured, so these templates are stored and are not sent."}</p>
        <form action="/api/admin/control" method="post" className="admin-stack">
          <input type="hidden" name="action" value="settings-templates" />
          <input type="hidden" name="confirm" value="yes" />
          <input type="hidden" name="returnTo" value="/admin/settings" />
          {templates.map((template) => (
            <fieldset key={template.key} className="admin-template">
              <legend>{template.label}</legend>
              <label>Subject<input name={`subject_${template.key}`} required maxLength={120} defaultValue={template.subject} /></label>
              <label>Body<textarea name={`body_${template.key}`} required maxLength={2000} rows={4} defaultValue={template.body} /></label>
            </fieldset>
          ))}
          <p className="admin-note">{"{{name}}"}, {"{{project}}"}, and {"{{reason}}"} fill in when a notice is sent.</p>
          <button type="submit">Save templates</button>
        </form>
      </section>
      <section className="admin-panel" id="subscription">
        <SubscriptionSettings initial={subscription} />
      </section>
      <section className="admin-panel" id="direct-connect">
        <DirectConnectFeeSettings initialFeeMinor={directConnect.baseFeeMinor} initialEnabled={directConnect.enabled} />
      </section>
      <section className="admin-panel" id="pathways">
        <h2>Students, teams, and first jobs</h2>
        <p className="admin-note">Show or hide students, teams, and junior labels.</p>
        <PathwaySettingsForm settings={pathways} returnTo="/admin/settings" />
      </section>
      <section className="admin-panel" id="flags">
        <h2>Feature flags</h2>
        <ul className="admin-list">
          {flags.map((flag) => (
            <li key={flag.id} className="admin-flag">
              <span>{flag.key}</span>
              <StatusPill tone={flag.enabled ? "good" : "neutral"}>{flag.enabled ? "On" : "Off"}</StatusPill>
              <form action="/api/admin/flags" method="post">
                <input type="hidden" name="key" value={flag.key} />
                <input type="hidden" name="enabled" value={flag.enabled ? "0" : "1"} />
                <button type="submit" className="admin-quiet-button">{flag.enabled ? "Disable" : "Enable"}</button>
              </form>
            </li>
          ))}
          {flags.length === 0 ? <li>No feature flags yet.</li> : null}
        </ul>
      </section>
      <section className="admin-panel" id="homepage-feedback">
        <h2>Homepage feedback</h2>
        <Card>
          <p className="mb-3 text-sm text-slate-500">Public feedback. An empty list shows the examples.</p>
          <FeedbackReview initial={waitingFeedback.map((post) => ({ id: post.id, name: post.user.name, role: post.role, stars: post.stars, quote: post.quote }))} />
          <div className="mt-4"><HomepageFeedbackEditor initial={feedbackPosts} /></div>
        </Card>
      </section>
      <section className="admin-panel" id="raccoon-guide">
        <h2>Raccoon guide</h2>
        <Card>
          <GuideEditor initial={guidePairs} />
        </Card>
      </section>
      <AdminSiteSettings
        initialPromo={promo}
        christmas={christmas}
        january={january}
        initialSocialLinks={socialLinks}
        homepageStats={homepageStats}
        liveHomepageStats={{ openOpportunities: liveOpenJobs, jobSeekers: liveSeekers, employers: liveEmployers }}
        homepageHeader={homepagePresentation.header}
        homepageCopy={homepagePresentation.copy}
        heroSlides={heroLibrary.slides}
        hiddenHeroPhotos={heroLibrary.hidden}
      />
      <p className="admin-note"><Link href="/admin/departments">Department workspaces</Link> stay separate from this control panel.</p>
    </div>
  );
}
