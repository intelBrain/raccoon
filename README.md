# Raccoon

Raccoon Inc. is a marketplace connecting job seekers with employers through job discovery, applications, hiring tools, paid Direct Connect introductions, email communications, Raccoon Verified badges, and platform analytics.

## Run locally

```bash
npm install
npm run db:setup
npm run dev
```

Open **http://127.0.0.1:3000**.

`npm run db:setup` seeds demo data and resets existing records in the configured database. Use it only with a disposable local database.

Seeded demo password for all accounts: `NexusDemo!2026`

| Role | Email |
| --- | --- |
| Seeker | seeker@raccoon.local |
| Employer | employer@raccoon.local |
| Admin | admin@raccoon.local |

## Included

- Seeker, employer, and admin roles with role- and attribute-based authorization
- Separate first- and last-name signup fields for seekers and employers, with email validation and password confirmation
- Email/password sessions and optional email OTP multi-factor authentication
- Transactional email via SMTP (logs to the server console when SMTP is not configured)
- Job search, applications, applicant pipeline, CSV job import, profile matching, and private CV uploads with employer-facing summaries; new employer and HR-posted jobs are immediately published as open/live
- Three application-specific fit statements, HR-reviewed seeker identity requests, and a gold **Raccoon Verified** badge after identity review plus a paid Direct Connect
- Interview and assessment file assignments, candidate responses, performance feedback/scores, requested document uploads, and employer-requested contract/code-of-conduct acknowledgement steps
- Direct Connect fee quotes and wallet ledger; Stripe-hosted card checkout with signed webhook fulfillment, plus a development-only card sandbox
- Payment webhook endpoints, admin analytics, moderation controls, refunds, feature flags, and audit logs
- API rate limiting and security headers, plus a progressive web app manifest
- TypeScript department administration and direct, audited administrator account creation with department-scoped sign-in
- Dedicated department dashboards with role-scoped account, finance, IT audit/security, and legal-work tools, charts, and optional AI-generated aggregate insights
- HR employer onboarding with one-time password-setup links, complete job listings, and audited employer/seeker status controls
- Platform-admin access to every department and audited suspend, block, and restore controls for departmental administrators
- Public Privacy, Terms of Service, AML & Compliance, Cookie, Acceptable Use, Risk Disclosure, and Direct Connect policies linked in the site footer
- Legal department publishing tools for public policy and trust pages plus footer FAQs; platform admins manage footer social profiles, including WhatsApp

## Departments and administrator accounts

The department directory contains Finance, Human Resources, Legal, Accounting, and IT. Platform administrators can view and manage all departments. Department administrators can access only their assigned department dashboard and directory. Only platform administrators can create or change departmental administrator names, login emails, departments, or passwords; credential changes invalidate existing sessions and are audited. Finance and Accounting have payment and account views, HR manages seeker/employer account status and manual seeker identity-review requests, IT monitors system audit events and failed sign-ins, and Legal records policy and compliance work and publishes public legal pages and footer FAQs. Dashboard APIs enforce these permissions independently of the UI. New employer and HR job submissions are immediately open/live; existing closed or draft jobs keep their status.

Platform administrators configure footer social profiles in Site Settings using a platform handle or public profile URL. WhatsApp accepts an international phone number (digits with optional common separators) or a WhatsApp profile URL. The Legal workspace can publish and revert the footer FAQs and public policy/trust pages; published text is rendered as plain text rather than HTML.

The platform administrator first reserves a department login email with the staff member's name and department, then sets its initial password to create the account. The reserved email is a login identity, not a provisioned mailbox; use an address the staff member can access for email verification or sign-in codes. Actual mailbox creation requires a separate integration with the organization's email provider. Passwords are stored as hashes and are never emailed; communicate credentials through a secure channel. Department administrators and staff land in their assigned department workspace after sign-in and receive the current permissions for that department. Platform admins can open all department workspaces, update a department login, and suspend, block, or restore departmental admins. Changing a department login invalidates all its sessions. Department administrators cannot change their own login credentials; contact the platform administrator to request an update.

HR can invite an employer using the contact name, login email, company name, and default salary currency. The invited employer creates their own password through a one-time link that expires after 24 hours; the invite token is hashed in the database and consumed atomically. HR can then publish a job for that employer with its role type, work arrangement, experience level, salary range/currency, location, skills, benefits, and description. HR account controls are limited to active/suspended states; employer profile edits and job-seeker profile edits are not included.

HR may add an HTTPS source-listing URL to a job. The public job detail page opens that source in a separate tab; applications on Raccoon still follow the normal Direct Connect and profile requirements. LinkedIn-origin links are identified by their host and are accepted only for remote roles. Raccoon does not scrape or automatically import LinkedIn listings; use only listings that Raccoon is authorized to republish.

Platform administrators can flag any transaction for review without changing the payment provider's recorded result. Stripe refunds are sent to Stripe and reconciled with idempotent refund requests and signed refund webhooks; wallet refunds use a single atomic ledger credit. The full payment export is an Excel-compatible CSV and includes both payment status and review status. Live Stripe checkout and refunds require test-mode validation followed by production Stripe credentials and webhook configuration.

Apply additive Prisma schema changes with `npx prisma db push` before using new recruitment workflow features with an existing local database. Do not run the demo seed command against a database containing data.

## Provider setup

Copy `.env.example` to `.env` and configure credentials for the integrations you intend to use.

### Email (SMTP)

```env
SMTP_HOST="smtp.example.com"
SMTP_PORT="587"
SMTP_USER="your-user"
SMTP_PASS="your-password"
SMTP_FROM="Raccoon Inc. <notifications@yourdomain.com>"
RACCOON_INFO_EMAIL="info@raccoon.com"
RACCOON_SERVICE_EMAIL="service@raccoon.com"
RACCOON_SUPPORT_EMAIL="support@raccoon.com"
RACCOON_EMAIL_DOMAIN="raccoon.com"
INBOUND_EMAIL_SECRET="replace-with-a-random-secret-at-least-32-characters-long"
```

Configure SMTP with credentials for a domain you own. In development without SMTP credentials, outbound email is logged to the server console; in production, missing SMTP configuration is reported as an error. Contact addresses are displayed as `mailto:` links and must be provisioned with your email provider. The default examples use `@raccoon.com`; change them if that domain is not owned and configured by Raccoon. The application cannot register domains or create mailboxes.

### Departmental inbound email

The app stores signed inbound messages in each department's dashboard inbox. Configure `RACCOON_EMAIL_DOMAIN` to a domain you own, point its MX records to an inbound email provider, and set `INBOUND_EMAIL_SECRET` to a random secret of at least 32 characters. The provider or a trusted adapter must POST JSON to `/api/inbound-email` with `to`, `from`, `subject`, `text`, and a stable `providerMessageId`; `senderName` is optional. Sign the exact raw JSON body using HMAC-SHA256 with `INBOUND_EMAIL_SECRET` over `<unix-timestamp-seconds>.<raw-body>`, then send `x-raccoon-timestamp` and `x-raccoon-signature: sha256=<hex-digest>`. Signatures expire after five minutes. Department aliases are `finance`, `human-resources`, `legal`, `accounting`, and `it`; `info` routes to Human Resources and `service`/`support` route to IT. Department users can read only their own inbox. No mail domain, MX records, provider route, or SMTP credentials are provisioned by this repository, so live delivery requires those external setup steps.

### Stripe card checkout

Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` for the intended Stripe mode. Configure a Stripe webhook endpoint at `https://<your-domain>/api/payments/webhooks/stripe` for `checkout.session.completed`, `checkout.session.expired`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, and refund update events. Production checkout is hidden unless both values are present, uses Stripe-hosted card entry, and activates a Direct Connect only after the signed webhook confirms the session amount, currency, user, and connection. Use test-mode keys and a test webhook secret for end-to-end testing before switching to live mode. Visa and Mastercard are accepted as card networks where supported by Stripe and the account. Stripe's published payment-method support does not list M-Pesa; this integration does not offer M-Pesa, Binance Pay, or any separate payment provider. Without Stripe credentials, non-production environments use a clearly labelled simulation only.

AI department insights and CV summaries require `OPENAI_API_KEY`. Department insights send aggregate counts only; names, email addresses, CVs, and legal notes are not included. CV summaries are generated only after the seeker consents; extracted CV text is sent to OpenAI, while original PDF/DOCX files remain in private server storage. Employers can access an applicant's summary and download their original CV only for jobs they own; HR CV downloads are restricted to HR/platform administrators and audited. Employer KYC records currently store document metadata/status only; file upload/storage is not implemented.

The public policies describe current intended service behavior and known payment/KYC limitations; they do not establish financial-services authorization or certify regulatory compliance. Have qualified counsel confirm the operating entity, contact details, applicable jurisdictions, consumer terms, privacy obligations, and AML/payment-services scope before public commercial launch.

Social sign-in, live provider payments, and external infrastructure such as Redis, search, and analytics require provider credentials and services; they are not active just by setting up the local demo.

Local development uses SQLite. PostgreSQL and Redis services are defined in `docker-compose.yml` for deployments that configure the app to use them.

## Public deployment on a Docker VPS

The production Compose setup builds the Next.js app, routes public traffic through Caddy, and persists the SQLite database (including departments and invite records), uploaded CVs, and TLS certificates in named volumes.

1. Point the domain's DNS A/AAAA records to the VPS and allow inbound TCP ports 80 and 443 (and UDP 443 for HTTP/3).
2. Install Docker Engine and the Compose plugin on the VPS. Copy the project without `.env`, `.env.production`, local database files, or uploaded files.
3. Copy `.env.production.example` to `.env.production`, set `DOMAIN` and the support email, and generate a random secret of at least 32 characters for `AUTH_SECRET`. Set production SMTP credentials before relying on email flows.
4. Start the stack with `docker compose --env-file .env.production -f docker-compose.production.yml up -d --build`.
5. Check `docker compose --env-file .env.production -f docker-compose.production.yml ps` and review service logs if a container is unhealthy.

The web app applies additive Prisma schema changes at startup and does not seed or reset production data. This deployment uses SQLite and is intended for a single web instance; back up the `nexus_data` and `nexus_uploads` volumes before upgrades and on a regular schedule. Do not scale the web service horizontally without first migrating to a production database and shared session/rate-limit storage. Live payment processing remains disabled until provider checkout and webhook verification are fully configured and tested.

Timestamps display the viewer's browser time zone; the app does not request or store physical location.

## Public deployment on Vercel

The Vercel deployment uses PostgreSQL and a **private** Vercel Blob store. SQLite and local filesystem uploads are for local development and the single-server Docker deployment only; Vercel instances are ephemeral and must not use them for production data.

1. Import the repository into Vercel and connect a Neon PostgreSQL database and a private Vercel Blob store. Keep the Blob store private; CVs are served only through authenticated application routes.
2. Set `DATABASE_URL` to Neon's pooled connection string and `DATABASE_POSTGRES_URL_NON_POOLING` to its direct connection string. When Neon is connected through the Vercel Marketplace, these variables are provisioned automatically. Connect the Blob store to the Vercel project so `BLOB_STORE_ID` and Vercel OIDC are available. The Blob SDK uses short-lived OIDC tokens on Vercel; do not commit a Blob token.
3. Configure `AUTH_SECRET` as a random secret of at least 32 characters, plus `APP_URL`, SMTP credentials, and any provider credentials used by the app. Do not copy `.env` or `.env.production` into deployment settings.
4. Vercel uses `vercel.json` and runs `npm run vercel:build`. That command generates the PostgreSQL Prisma client, applies checked-in database migrations with `prisma migrate deploy`, and builds Next.js. Preview deployments need their own PostgreSQL database/branch and environment variables.
5. Bootstrap the first platform administrator once, after the database migration succeeds. Run `npm run platform-admin:create:vercel` from an authorized workstation with `DIRECT_URL`, `PLATFORM_ADMIN_EMAIL`, `PLATFORM_ADMIN_NAME`, `PLATFORM_ADMIN_PASSWORD` (at least 16 characters), and `PLATFORM_ADMIN_CONFIRM_CREATE=yes` set in that shell. This command never prints the password, refuses to run without explicit confirmation, and refuses to create a second platform administrator. Store the generated login details in your organization’s password manager.

The seeded demo login (`admin@raccoon.local` / `NexusDemo!2026`) is for a disposable local database only; never use it on a public deployment. The demo seed deletes existing records and is disabled when `NODE_ENV=production`. Existing SQLite database records and local CV files are **not** automatically migrated to Neon or Blob; transfer and verify any real data before directing users to the new deployment. Without an existing platform-admin account, bootstrap the first one before inviting HR or departmental administrators. Email, live payment, and identity-provider integrations require implemented provider integrations, valid credentials, and end-to-end configuration; credentials alone do not enable production checkout, and webhook callbacks remain fail-closed until payment verification is complete. Seeker identity review is manual through HR; no external KYC or liveness provider is integrated, so the app cannot determine whether a verified account holder has shared credentials.

## Tests

```powershell
npm test
npm run lint
```
