# Nomadic Paws private Zoho Mail connector

This is a separate, private remote MCP service. It searches mail, reads messages and saved drafts, finds reply candidates, and saves unsent drafts for one recipient. For approval, the owner opens the exact draft in Zoho Mail, verifies its recipient and wording, and clicks Send there.

## Safety boundary

Zoho uses the same `ZohoMail.messages.CREATE` permission for saving a draft and sending mail. The connector compensates by exposing only `create_draft`, always inserting `mode: draft` server-side, and having no code path or MCP tool that sends mail.

## Required Zoho scopes

- `ZohoMail.messages.READ`
- `ZohoMail.messages.CREATE`

The runtime uses the configured account and Drafts folder IDs. For one-time setup or discovery, use a separate short-lived token with `ZohoMail.accounts.READ` and `ZohoMail.folders.READ` to call the accounts and folders APIs. Remove those discovery scopes from the runtime grant. Do not grant `ZohoMail.messages.ALL`, `UPDATE`, or `DELETE`.

Check the mailbox plan in **Zoho Mail Admin Console → Subscription**. Zoho's REST API guide requires a valid mailbox, the necessary admin permissions and OAuth access. Zoho's public plan documentation does not establish REST access for this particular account. Verify against the existing subscription by listing Drafts, saving an owner-addressed unsent test, and reading it back. An API denial should be investigated with Zoho before considering any upgrade.

## Separate Netlify site

Create a new Netlify site with this directory as its base directory. Do not attach these secrets to the main Nomadic Paws website site.

Add the variables listed in `.env.example`. Generate unique values for `CONNECTOR_AUTH_SECRET` and `CONNECTOR_ACCESS_CODE`. The access code is entered only on the connector's private authorization screen.

The Zoho client ID, secret, and refresh token must be entered directly in Netlify, never in ChatGPT, Claude, source files, or GitHub.

## Connector URLs

After deployment, both clients use:

`https://YOUR-CONNECTOR-SITE.netlify.app/mcp`

### Codex on the existing Plus subscription

After deploying the separate connector site and adding its environment variables, run these in the Codex CLI:

```sh
codex mcp add nomadic-paws-mail --url https://YOUR-CONNECTOR-SITE.netlify.app/mcp
codex mcp login nomadic-paws-mail --oauth-client-registration dcr
codex mcp list
```

Use the second command if the first doesn't complete sign-in. In the browser, enter the private connector access code only on your own connector domain. Restart or reopen Codex if the tools don't appear. Start with a specific mail search or a draft addressed to yourself. [Codex MCP setup](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)

### ChatGPT web

ChatGPT Plus does not support connecting this private custom MCP directly. Pro's custom MCP access is read/fetch only. Full custom MCP with writes is documented for Business and Enterprise/Edu. There is no setup step in Plus that enables draft writes for this connector.

For a supported Business or Enterprise/Edu workspace, on ChatGPT web open **Workspace settings → Apps → Add custom MCP server**, enter the HTTPS MCP URL, and connect using OAuth. Follow the workspace's app review and publish flow, then add the app to the conversation with the composer’s plus menu. Use Codex plus Zoho Mail on your current subscription. [ChatGPT custom MCP plan and setup guide](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)

### Link mail to the CRM and inspect audit events

Search for the correspondent or subject, then pass the Zoho thread ID to `find_thread_messages`. This returns up to 25 search matches filtered to that exact ID. It is a bounded search, and may miss replies. Read each result with `read_message`. Copy the returned `zoho-thread:<id>` to **Business Center → Partnership correspondence**, select the CRM contact/company, and optionally set a follow-up date. CRM writes use the existing owner login and database audit trail.

In the connector's Netlify function logs, filter for `zoho_mail_tool`. Each event includes timestamp, request ID, tool name, outcome, and a pseudonymous session fingerprint. Mail bodies, recipients, search terms, and credentials are excluded. Retention follows the hosting plan. Owner sends are visible in Zoho Sent, outside the connector log.
