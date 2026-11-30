# Nomadic Paws Business Center

## Baseline audit

GitHub main was verified at 0fb2e8d. Work took place in an isolated snapshot because the existing checkout contains unrelated local edits. The website is static HTML with Netlify Functions and an edge layout layer. The Trail Journal uses Decap CMS, Netlify Identity and Git Gateway, Markdown in _posts, a scheduled visibility check and a dynamic sitemap. Studio also has a distinct Apple-based role and session system. Events has its own authentication. Do not grant Business Center access through Events credentials.

Direct Stripe Checkout and Events share the existing server-owned SKU catalog, Postgres stock reservations, signed webhooks, order records and reconciliation. The Phase 1 catalog is for public product information. Checkout continues to use its approved existing catalog. R2/Netlify media and the existing on-site product photography can be reused. The separate Zoho connector already refreshes a server-side token and exposes search, read and forced unsent draft operations. Existing mailbox configuration, hosting variables, production schema contents, backups and account access could not be verified from source.

## Implementation sequence

1. Use the existing web sign-in and database for a private Business Center. Add source-backed contact imports, human-reviewed drafts, audit events and independently approved product pages. Verify on an isolated Netlify deploy.
2. Build the US prospect list toward 250–500 after agreeing on qualification and continuing with public company sources. Compare free discovery and verification allowances before adding paid providers. Add suppliers, qualification, response tracking and follow-up suppression before considering campaign delivery.
3. Connect approved suppliers and reconcile inventory in a sandbox. Extend the existing commerce inventory and order records with per-line routing, idempotent supplier submission and an exception queue. Add collections, variants and curated Journal relationships.
4. Add supervised scheduling, reports, agent-specific authorization, profitability, SEO monitoring, backups and recovery exercises. Enable external actions only after testing and explicit approval.

## Setup

- Apply the business migration to an isolated Netlify Database branch first. Deploy the code there and keep search indexing disabled for the preview.
- Set BUSINESS_IDENTITY_ORIGIN to that environment's existing Netlify Identity origin. Set BUSINESS_ADMIN_USER_ID to the owner's server-verified Identity user UUID. Scope both variables to Functions. Use distinct settings for production and previews. The Business Center appears at /admin/business/ and checks Identity on each private request.
- Find prospects from official retailer and supplier websites. Record the source URL and location. A publicly listed address is not a verified deliverable address. CSV imports always start as unverified. Importing an existing domain skips that row for review. The contact export is spreadsheet-safe.
- Create local outreach drafts and approve the exact saved version from the Business Center. Approval is a review record. Mailbox draft creation remains available separately through the existing private connector. See zoho-mail-connector/SETUP.md for its OAuth and client setup.
- Add a draft product with original copy, on-site photography and meaningful alt text. Confirm its actual price and availability before approving the exact saved revision. Choose a future UTC release time if needed. Archiving a listing removes it from the catalog and sitemap. Stable slugs remain reserved. Use the existing storefront for checkout and preserve the signature scratcher's existing listing until its content is explicitly approved for migration.
- For recovery, disable Business Center access by removing BUSINESS_ADMIN_USER_ID. Export contacts and take a database snapshot before rollout. Rolling back the code removes the public catalog routes. Keep the additive database tables for recovery.

## Preview acceptance

Use dummy data on an isolated database branch. As the configured owner, sign in from the Trail Journal admin, import a two-row CSV with a duplicate website, export the result, and save and approve a draft. Test a second Identity account for a 403. At desktop and narrow mobile widths, navigate by keyboard and check focus, labels and the approval confirmation. Publish a fixture listing at a future time and verify it returns 404 and is absent from the sitemap before release. Confirm its listing, category heading, canonical URL, image, Product and Offer markup, and sitemap entry after release. Archive it and check that the product URL returns 404 and the sitemap entry expires after the sitemap's five-minute cache window. Check that web checkout and Journal publishing still operate on their existing paths.

## Email policy

[Zoho Mail usage policy](https://www.zoho.com/mail/help/usage-policy.html) prohibits marketing, bulk and automated mail. Keep outreach delivery disabled. For a permission-based list, evaluate Zoho Campaigns subject to its [anti-spam policy](https://www.zoho.com/policy.html). The [FTC CAN-SPAM guide](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business) applies to US commercial B2B email. Any future delivery integration requires accurate headers and subjects, appropriate disclosure, a valid postal address, a functioning opt-out, durable suppression and verified provider permission for the intended audience.
