import test from "node:test";
import assert from "node:assert/strict";
import { TOOLS, handleMcp } from "../src/mcp.mjs";
import { createDraft, listDrafts, readDraft, findThreadMessages, resetTokenCacheForTests } from "../src/zoho.mjs";
import { signToken, verifyToken, pkceChallenge } from "../src/security.mjs";
import { register } from "../src/oauth.mjs";

test("tool surface contains no sending or destructive mail actions", () => {
  assert.deepEqual(TOOLS.map((tool) => tool.name), ["search_mail", "read_message", "list_drafts", "read_draft", "find_thread_messages", "create_draft"]);
  const surface = JSON.stringify(TOOLS).toLowerCase();
  for (const prohibited of ["send_mail", "delete_mail", "archive_mail", "move_mail", "spam_mail"]) assert.equal(surface.includes(prohibited), false);
});

test("unknown tools fail closed", async () => {
  const response = await handleMcp({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "send_mail", arguments: {} } }, {});
  assert.match(response.error.message, /prohibited/i);
});

test("initialize negotiates the client's MCP protocol version", async () => {
  const response = await handleMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, {});
  assert.equal(response.result.protocolVersion, "2025-06-18");
  assert.deepEqual(response.result.capabilities.tools, { listChanged: false });
});

test("draft requests force mode=draft and never accept a send mode", async () => {
  resetTokenCacheForTests();
  const calls = [];
  const fakeFetch = async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes("/oauth/v2/token")) return new Response(JSON.stringify({ access_token: "test", expires_in: 3600 }), { status: 200 });
    return new Response(JSON.stringify({ status: { code: 200 }, data: { messageId: "draft-1" } }), { status: 200 });
  };
  const env = { ZOHO_MAIL_REFRESH_TOKEN: "r", ZOHO_MAIL_CLIENT_ID: "i", ZOHO_MAIL_CLIENT_SECRET: "s", ZOHO_MAIL_ACCOUNT_ID: "a", ZOHO_MAIL_FROM_ADDRESS: "hello@example.com" };
  await createDraft({ to: "person@example.com", subject: "Hi", body: "Draft", mode: "send" }, env, fakeFetch);
  const payload = JSON.parse(calls[1].options.body);
  assert.equal(payload.mode, "draft");
  assert.equal(payload.askReceipt, "no");
  assert.equal(payload.mailFormat, "plaintext");
  await assert.rejects(createDraft({ to: "a@example.com,b@example.com", subject: "Hi", body: "Draft" }, env, fakeFetch), /one recipient/);
  await assert.rejects(createDraft({ to: "a@example.com", cc: "b@example.com", subject: "Hi", body: "Draft" }, env, fakeFetch), /one recipient/);
  assert.equal(calls.length, 2);
});

test("draft retrieval stays in the configured folder and reply lookup filters by exact thread ID", async () => {
  resetTokenCacheForTests();
  const calls = [];
  const fakeFetch = async (url, options) => {
    calls.push({ url: new URL(url), options });
    if (String(url).includes("/oauth/v2/token")) return Response.json({ access_token: "test" });
    return Response.json({ data: [{ messageId: "42", threadId: "55" }, { messageId: "43", threadId: "56" }] });
  };
  const env = { ZOHO_MAIL_REFRESH_TOKEN: "r", ZOHO_MAIL_CLIENT_ID: "i", ZOHO_MAIL_CLIENT_SECRET: "s", ZOHO_MAIL_ACCOUNT_ID: "1", ZOHO_MAIL_DRAFTS_FOLDER_ID: "9" };
  assert.equal((await listDrafts({ limit: 100 }, env, fakeFetch)).folder_id, "9");
  await readDraft({ message_id: "42", folder_id: "99" }, env, fakeFetch);
  const thread = await findThreadMessages({ query: "licensing", thread_id: "55" }, env, fakeFetch);
  assert.deepEqual(thread, { conversation_reference: "zoho-thread:55", complete: false, messages: [{ messageId: "42", threadId: "55" }] });
  assert.equal(calls[1].url.searchParams.get("folderId"), "9");
  assert.equal(calls[1].url.searchParams.get("limit"), "25");
  assert.match(calls[2].url.pathname, /\/folders\/9\/messages\/42\/content$/);
  assert.ok(calls.slice(1).every(call => !call.options.method));
});

test("signed connector tokens reject tampering and PKCE is deterministic", () => {
  const token = signToken({ typ: "access", exp: Date.now() + 1000 }, "secret");
  assert.equal(verifyToken(token, "secret", "access").typ, "access");
  assert.throws(() => verifyToken(`${token}x`, "secret", "access"));
  assert.equal(pkceChallenge("verifier"), pkceChallenge("verifier"));
});

test("OAuth registration allows secure URLs and desktop loopback callbacks only", async () => {
  const env = { CONNECTOR_AUTH_SECRET: "test-secret" };
  const request = new Request("https://connector.test/oauth/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: ["http://127.0.0.1:49152/callback", "http://localhost:8000/done", "https://chat.example/callback", "http://evil.example/callback"] }) });
  const response = await register(request, env);
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.deepEqual(body.redirect_uris, ["http://127.0.0.1:49152/callback", "http://localhost:8000/done", "https://chat.example/callback"]);
});
