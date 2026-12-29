# WebTech India
A Next.js App Router, TypeScript and Tailwind CSS v4 digital toolkit for webtechindia.online. Browser-based tools run without a database or account. Live SEO checks can contact public websites and public data services.

## Run locally
Use Node.js 24 and npm from the project directory:
```sh
npm ci
npm run dev
```
Open http://localhost:3000. In Windows PowerShell, use `npm.cmd` in place of `npm` if script execution is disabled.

To verify the production build, stop the development server and run:

```sh
npm run typecheck
npm test
npm run build
npm start
```

Public tool pages and local utilities work without environment variables. For account and contact features, follow the Neon setup below. If you open the app at a different hostname or port, match that address in `APP_ORIGIN`.

## What's included
- Homepage, searchable/filterable catalog, 114 individual metadata-enabled tool pages and six category pages, mobile navigation, sitemap and robots.
- 4 image tools (compression, resize, WebP, PNG); 3 text tools (word counter, case conversion, cleanup); 3 SEO tools (slug, metadata, UTM); 7 developer tools (JSON, Base64, URL encoding, password, UUID, SHA-256, timestamps); 3 business tools (GST estimate, discount, print-to-PDF invoice).
- 94 additional tools for keyword research, on-page analysis, technical checks, performance, content, schema, local SEO, social previews and ranking. See the [tool manifest](TOOL_MANIFEST.md).
- Three original free resources with real downloads, one clearly disabled planned paid listing, pricing, four service landing pages, contact enquiry, privacy and terms starter pages.
- Neon schema, email/password auth using salted scrypt hashes, opaque hashed server sessions, fixed-window SQL rate limiting, admin-only read-only dashboards, and enquiry persistence.
- Razorpay **test mode** server order creation and signed capture-webhook scaffolding. No live keys, recurring billing, paid fulfillment, client checkout UI, payment links or purchase capability is enabled.

## Live SEO data

- Every SEO tool works without an API key. The backlink tools verify up to ten public source URLs you provide. The authority scores measure the supplied samples, using referring domains, link attributes and linking pages. The ranking tools read organic result URLs you paste in order.
- Website Speed Test measures HTTP timing, redirects and the main response body from the app server. Core Web Vitals Checker compares user-supplied p75 field measurements with the published thresholds in the browser. Browser lab metrics are pending an isolated worker.
- URL checks use public HTTP or HTTPS targets, follow up to five redirects, and cap response bodies at 2 MiB. Broken-link checks sample up to ten same-host destinations per run. The site audit checks one page plus its crawler signals. The plagiarism tool compares supplied text and sources, and the profile audit uses a self-audit checklist.
- Keyword analysis runs locally on supplied text. The competition estimator reports exact phrase prevalence across the supplied documents. Search volume, CPC and market-wide rankings are unavailable from this sample.
- Ranking snapshots and citation lists are saved in browser storage. Technical outputs such as XML, JSON-LD, CSV and Markdown are downloadable.

## Optional Neon configuration
1. Create a Neon PostgreSQL database only if you choose to. Use a pooled connection URL for runtime and a migration-capable connection separately. Execute `db/001_initial.sql` in the SQL editor or via psql using a migration role.
2. Copy `.env.example` to `.env.local`. Set DATABASE_URL, RATE_SECRET (at least 32 random bytes, e.g. openssl rand -hex 32), and APP_ORIGIN exactly matching your browser origin, with no trailing slash.
3. Restart Next.js. Register an account at /account, then sign in and test contact submissions. Do not use production mode over local HTTP for secure-cookie testing; use development or HTTPS.
4. Promote a specifically verified owner account using the database migration/admin role:
```sql
UPDATE users SET role='admin' WHERE email='owner@example.com';
```
Replace the example with the verified account email; no default accounts or hardcoded passwords exist. /admin hides itself from non-admins. The dashboard is read-only and shows the latest 50 enquiries/orders and counts.
5. Use a least-privileged runtime role with SELECT/INSERT/UPDATE/DELETE only on required tables; no DDL ownership. Keep migration privileges separate. Ensure data access, backups, monitoring and cost limits are configured.

### Authentication limits before launch
This is a starter email/password flow, not a fully hardened identity service. Email ownership verification, password resets, MFA, session revocation UI, email sending, admin audit trail and user data export/deletion workflow are not implemented. Registration uses minimum 12 characters, salted memory-hard hashes, expiring session tokens, SameSite/HttpOnly cookies, origin checks and database-backed fixed windows. Apply trusted proxy header configuration, abuse monitoring and independent security review before inviting customers. Only trust IP headers set by your hosting proxy; the rate limiter uses x-vercel-forwarded-for or x-real-ip, and falls back to a shared unknown bucket. Add edge rate limiting/CAPTCHA for public traffic. Account emails are not verification-backed and must not be used as proof of ownership. Admin promotion must be manual and identity-verified.
Schedule a maintenance job (not installed):
```sql
DELETE FROM sessions WHERE expires_at < now();
DELETE FROM rate_limits WHERE window_start < extract(epoch FROM now())-86400;
```
Set appropriate retention rules for enquiries, orders, events and backups after business/privacy review.

## Razorpay scaffolding
Keep RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET server-only; the endpoint accepts only rzp_test_ keys. Set RAZORPAY_WEBHOOK_SECRET independently. A signed-in account may POST /api/checkout with Origin matching APP_ORIGIN; it creates a server-priced test order of 29,900 paise and records it in Neon. It returns the public test key ID and order ID, not the secret. Implement a hosted Checkout integration using those values only after testing. There is deliberately no browser purchase flow or subscription activation. Never grant paid access based on client-reported payment.
Configure the test-mode payment.captured webhook at /api/webhook/razorpay over HTTPS. It checks raw-body HMAC, event ID, amount/currency and stored order before atomically recording a paid status. Repeated events are processed idempotently. There is no refund or dispute handling, reconciliation worker, retry-safe provider order idempotency or entitlement logic. Unmatched valid events are acknowledged; monitor and reconcile provider records manually in testing.
Before real sales: implement and verify checkout UI, payment reconciliation, order idempotency, entitlement/asset authorization, refunds, tax invoicing, verified business details, subscriptions and webhook event coverage; complete Razorpay approval and independent security review.

## Deployment

Push the project to a Git repository accessible to both hosts. Each host runs the full Next.js app, including its API routes. Node.js 24 is selected in `package.json`.

### Render

Create a Blueprint from the repository using [render.yaml](render.yaml). It defines a Free Node web service, installs the locked dependencies, builds Next.js, and starts the server on the port Render provides. For manual setup, choose **Web Service** and copy the build and start commands from the Blueprint. Open the service's `.onrender.com` URL when the deploy is live. [Render Next.js guide](https://render.com/docs/deploy-nextjs-app)

### Vercel

Import the same repository as a new project. Keep the root directory at the repository root and use the Next.js preset. [vercel.json](vercel.json) sets the install command and Vercel uses the Next.js default build. Open the project's `.vercel.app` URL when the deploy is ready. Vercel's Hobby plan is available for personal, non-commercial use. [Vercel Git deployments](https://vercel.com/docs/git) · [Vercel plan terms](https://vercel.com/legal/terms)

### Environment and verification

- Start with the public site. Open the home page, browse `/tools`, try a tool, download a marketplace resource, and confirm `/admin` returns 404 while signed out.
- To enable accounts and enquiries, run [the Neon migration](db/001_initial.sql), then set `DATABASE_URL`, `RATE_SECRET`, and `APP_ORIGIN` in each host's environment settings. Set `APP_ORIGIN` to the exact HTTPS origin used on that deployment, without a trailing slash. Use each host's stable URL when enabling the forms on both hosts. Redeploy after applying environment changes.
- Add the Razorpay test variables only when testing payments. Verify registration, sign-in, sign-out, enquiries and sandbox webhook delivery against the configured deployment.
- The site's canonical domain and sitemap are set to `webtechindia.online`. To connect that domain, attach it to the host that will serve it, apply the DNS records it provides, and update that deployment's `APP_ORIGIN` to `https://webtechindia.online`.

## Cost and quality
Browser processing avoids paid compute and file storage for most utility use. PNG output may be larger than a compressed input; JPEG quality controls do not guarantee size reductions. Local image input cap is 20 MB/40 MP; resizing up to 8192 pixels each direction. Password and hash features use Web Crypto (secure context required). The invoice is a simple printable document, not a GST tax invoice. No tracking, ads or externally hosted fonts are required. Local tools run in the browser; live SEO lookups use remote requests. Hosting, database, domains and payment provider charges depend on usage/plan; no paid account is created by this package.

## File layout
app/ routes, metadata and API endpoints; components/ responsive UI and tools; lib/ catalog, logic, server and payment helpers; db/ schema; public/downloads/ free assets; tests/ unit tests. All source is included; dependencies are installed separately with npm ci.

## Verification

Run `npm test`, `npm run typecheck` and `npm run build` with Node 24. For the Playwright smoke suite, install `playwright` and `pillow` with pip, run `python -m playwright install chromium`, start the app, then run `python tests/browser_smoke.py`. Set `WTI_TEST_URL` to use another local address or `CHROMIUM_PATH` to use an installed Chromium-based browser.

[Implementation progress and test results](PROGRESS.md) ? [Architecture and SEO API](ARCHITECTURE.md)
