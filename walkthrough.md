# Security Summary

A full-codebase audit was performed across the Express backend (`server.ts`), serverless API entrypoints (`api/`), React storefront and admin portal (`src/`), Firebase Security Rules (`firestore.rules`, `storage.rules`), Supabase schema (`supabase/schema.sql`), PWA service worker (`public/sw.js`), and npm dependencies.

## Key Findings Resolved

| Area | Severity | Summary & Fix | Status |
| :--- | :--- | :--- | :--- |
| **Admin Authentication & Token Verification** | Critical | Removed a hardcoded owner passcode hash from the client bundle and server, removed client-side passcode verification, and removed a static bearer token bypass (`jiyoo_admin_sig.owner_passcode.*`) in `server.ts`. Added a one-time first-run owner password setup flow (`GET /api/admin/auth/setup-status` & `POST /api/admin/auth/setup-claim`) using salted `scrypt` hashing stored server-side, overridden whenever `ADMIN_PASSCODE` is set in Secrets. | Resolved |
| **Session Signing & Encryption Key** | Critical | Replaced a predictable fallback HMAC secret (previously derived from public Firebase config values) with a cryptographically random 256-bit runtime secret (`crypto.randomBytes(32)`) when `ADMIN_SESSION_SECRET` is not set. | Resolved |
| **Browser Token Storage** | High | Moved both admin bearer tokens (`src/utils/adminAuth.ts`) and custom customer bearer tokens (`src/utils/customerAuthFallback.ts`) into JavaScript memory only, purging legacy `localStorage`/`sessionStorage` auth keys so scripts cannot harvest persistent tokens. | Resolved |
| **Supabase Access Control & Role Escalation** | High | Removed trust in client-editable `user_metadata.role` from both `src/services/supabaseBridge.ts` and `public.is_admin()` in `supabase/schema.sql`, required verified emails for allowlisted admins, restricted `jiyoo_documents` public reads to public catalog collections only, and restricted direct reads of `public.coupons` and direct inserts to `public.reviews` to admins (matching `firestore.rules`). | Resolved |
| **Vulnerable Mailer Dependency** | High | Upgraded `nodemailer` from `9.1.1` to latest, eliminating 12 known advisories (2 High, 10 Moderate) flagged by `bun audit`. | Resolved |
| **SEO Host Header Handling** | Medium | Added strict protocol (`http`/`https`) and hostname regex validation before building canonical URLs in `/robots.txt` and `/sitemap.xml`, neutralizing spoofed `X-Forwarded-Host` / `X-Forwarded-Proto` headers. | Resolved |
| **Uploaded Media Confinement & Headers** | Medium | Added explicit `path.resolve` boundary checks (`startsWith(dir + path.sep)`) and `X-Content-Type-Options: nosniff` + `Content-Security-Policy: default-src 'none'; sandbox` headers to disk-served upload branches in `serveUploadedMedia`. | Resolved |
| **Admin Document & User ID Validation** | Medium | Enforced strict safe ID validation (`isValidDocId`) on `/api/admin/collection/:col/:id` (POST/DELETE), `/api/admin/users/:uid/role`, and `/api/admin/users/:uid/delete`. | Resolved |
| **Cookie CSRF Edge Case & Cron Cleanup** | Medium | Tightened cookie-backed CSRF validation in `server.ts` to always reject cross-origin `Origin` headers and cross-origin `Referer` headers when `Origin` is absent. Fixed `/api/cron/reconcile` to compare ISO date strings when purging expired `admin_sessions`. | Resolved |
| **Invoice Print Rendering & PWA Offline Cache** | Low | Replaced `document.write` in `AccountCenter.tsx` invoice printing with a sandboxed `iframe.srcdoc` flow while retaining HTML escaping on all order fields. Fixed `public/sw.js` to populate `Cache Storage` for same-origin static assets and clear outdated caches on activation. | Resolved |

## Remaining Follow-Up Items

- **Set Production Secrets Before Deployment**: Configure `ADMIN_PASSCODE` and `ADMIN_SESSION_SECRET` (plus `CRON_SECRET`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` if using online payments/cron) in your deployment Secrets so admin sessions remain valid across serverless cold starts and restarts.
- **Upstream Transitive Dependency (`@grpc/grpc-js`)**: Two advisories remain in transitive `@grpc/grpc-js` bundled inside `firebase` / `firebase-admin`. Because this app only acts as a Firestore client and does not host a gRPC server, practical risk is minimal; keep `firebase` and `firebase-admin` updated as new releases ship.
- **Supabase SQL Sync**: If you use Supabase alongside Firestore, re-apply the updated `supabase/schema.sql` policies in your Supabase SQL Editor so live database policies reflect the hardened `public.is_admin()` and table rules.

---

## PoC Verification

All checks below were executed live against the running application (`http://localhost:3000`) and test suites after remediation.

### 1. Forged Static Admin Bearer Token Rejected (HTTP 401)
- **Check**: Sent the previously accepted static `owner_passcode` bearer token to `/api/admin/collection/orders` and `/api/admin/auth/status`.
- **Result**: Both endpoints returned **HTTP 401 (`Authentication required`)**.

### 2. First-Run Admin Setup Status & Login Isolation
- **Check**: Queried `GET /api/admin/auth/setup-status` and inspected `http://localhost:3000/#admin` in a real browser.
- **Result**: API returned **HTTP 200** `{"success":true,"needsSetup":true,"configuredViaEnv":false}` and the `#admin` view rendered the **"Set Up Admin Password"** one-time claim screen. No Admin Panel button or link appears anywhere in the public storefront.

### 3. Host Header Injection Neutralized on `/robots.txt`
- **Check**: Requested `/robots.txt` with spoofed headers `X-Forwarded-Host: evil.com/hack` and `X-Forwarded-Proto: javascript`.
- **Result**: Server sanitized invalid headers and returned `Sitemap: https://jiyoo.com/sitemap.xml`.

### 4. Cross-Site Cookie CSRF Blocked (HTTP 403)
- **Check**: Sent `POST /api/orders/create` with `Cookie: session=fake` and cross-origin `Origin: https://evil.example`, and separately with `Referer: https://evil.example/page` (no `Origin`).
- **Result**: Both requests were blocked with **HTTP 403 (`Cross-site request blocked.`)**.

### 5. Path Traversal on Media Endpoint Rejected (HTTP 400)
- **Check**: Requested `GET /api/uploads/..%2F..%2Fpackage.json`.
- **Result**: Endpoint returned **HTTP 400**.

### 6. Automated Test, Validation & Browser Suites
- **Unit & Asset Integrity Tests** (`npx --yes tsx --test src/utils/*.test.ts src/services/*.test.ts`): **28/28 passed** (including verification of all 181 baseline product images).
- **Structural Validation** (`npm run validate`): **99/99 files parsed cleanly, all 22 structural checks passed**.
- **Security Regression Suite** (`node scripts/security-regression.mjs`): **27/27 passed**.
- **Dependency Audit** (`bun audit`): All 12 `nodemailer` vulnerabilities resolved (0 direct dependency vulnerabilities remaining).
- **Live Browser Audit** (`playwright-cli` at `1440x900` desktop and `390x844` mobile): Zero console/page errors, zero broken images, zero horizontal overflow, zero auth tokens written to `localStorage`/`sessionStorage`, and zero admin links in the customer storefront.
