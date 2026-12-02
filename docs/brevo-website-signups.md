# Brevo website signups

The homepage, Trail Journal index, article template, and storefront share the Pack signup script. Product pages that include the same script also use Brevo. The training guide signup is on Cheeto’s Checklist.

Set these environment variables for Netlify Functions in the preview environment before deploying the changes.

| Variable | Value |
| --- | --- |
| `BREVO_API_KEY` | Brevo API key stored as a Netlify secret |
| `BREVO_DOI_TEMPLATE_ID` | Numeric ID of an active Brevo double opt-in email template |

Use the verified sender `hello@nomadicpaws.co` in the Brevo templates. The confirmation button must use Brevo’s double opt-in link. The API signup and the separate Brevo-hosted form have their own confirmation settings.

Create a welcome automation triggered when a confirmed contact joins **Pack Perks** (list 3). Confirm the actual perks and any redemption instructions before enabling it. Create a guide delivery automation for **Cat Leash Training Guides** (list 4) and reuse the content in `zoho/training-guide-delivery.html`. Replace the Zoho-specific personalization and unsubscribe fields with Brevo equivalents before activating the template. The guide signup opts into the Pack too, so it requests both lists in one confirmation.

Test with an owner-controlled address through both preview forms. Verify that neither delivery automation sends before confirmation, the right lists are populated after confirmation, both guide links work, and repeated signups do not repeatedly deliver the welcome email. Review the sender, replies, and unsubscribe link before moving the Netlify settings and site changes to production.
