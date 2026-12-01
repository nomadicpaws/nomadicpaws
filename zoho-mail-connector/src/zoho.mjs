let cachedAccessToken = null;

const required = (name, env) => {
  const value = env[name];
  if (!value) throw new Error(`Missing server configuration: ${name}`);
  return value;
};

async function accessToken(env, fetchImpl = fetch) {
  if (cachedAccessToken && cachedAccessToken.expiresAt > Date.now() + 60_000) return cachedAccessToken.value;
  const body = new URLSearchParams({
    refresh_token: required("ZOHO_MAIL_REFRESH_TOKEN", env),
    client_id: required("ZOHO_MAIL_CLIENT_ID", env),
    client_secret: required("ZOHO_MAIL_CLIENT_SECRET", env),
    grant_type: "refresh_token"
  });
  const response = await fetchImpl(`${env.ZOHO_ACCOUNTS_URL || "https://accounts.zoho.com"}/oauth/v2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Zoho authorization failed");
  cachedAccessToken = { value: data.access_token, expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000 };
  return cachedAccessToken.value;
}

async function zohoRequest(path, env, options = {}, fetchImpl = fetch) {
  const token = await accessToken(env, fetchImpl);
  const response = await fetchImpl(`${env.ZOHO_MAIL_API_URL || "https://mail.zoho.com/api"}${path}`, {
    ...options,
    headers: {
      accept: "application/json",
      authorization: `Zoho-oauthtoken ${token}`,
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...options.headers
    }
  });
  const data = await response.json();
  if (!response.ok || (data.status?.code && Number(data.status.code) >= 400)) {
    throw new Error(`Zoho Mail request failed (${data.status?.code || response.status})`);
  }
  return data;
}

function safePlainSearch(value) {
  return String(value || "").replace(/[\r\n]/g, " ").replace(/[:]{1,2}/g, " ").trim().slice(0, 300);
}

export async function searchMail(args, env, fetchImpl = fetch) {
  const query = safePlainSearch(args.query);
  if (!query) throw new Error("A search query is required");
  const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 25);
  const params = new URLSearchParams({ searchKey: `entire:${query}`, start: "1", limit: String(limit), includeto: "true" });
  const accountId = required("ZOHO_MAIL_ACCOUNT_ID", env);
  const result = await zohoRequest(`/accounts/${encodeURIComponent(accountId)}/messages/search?${params}`, env, {}, fetchImpl);
  return { messages: result.data || [] };
}

export async function readMessage(args, env, fetchImpl = fetch) {
  const accountId = required("ZOHO_MAIL_ACCOUNT_ID", env);
  if (!args.folder_id || !args.message_id) throw new Error("folder_id and message_id are required");
  return zohoRequest(`/accounts/${encodeURIComponent(accountId)}/folders/${encodeURIComponent(args.folder_id)}/messages/${encodeURIComponent(args.message_id)}/content?includeBlockContent=true`, env, {}, fetchImpl);
}

export async function listDrafts(args, env, fetchImpl = fetch) {
  const account = encodeURIComponent(required("ZOHO_MAIL_ACCOUNT_ID", env));
  const folder = required("ZOHO_MAIL_DRAFTS_FOLDER_ID", env);
  const limit = Math.min(Math.max(Math.trunc(Number(args.limit)) || 10, 1), 25);
  const params = new URLSearchParams({ folderId: folder, start: "1", limit: String(limit), includeto: "true" });
  const result = await zohoRequest(`/accounts/${account}/messages/view?${params}`, env, {}, fetchImpl);
  return { folder_id: folder, drafts: result.data || [] };
}

export async function readDraft(args, env, fetchImpl = fetch) {
  return readMessage({ folder_id: required("ZOHO_MAIL_DRAFTS_FOLDER_ID", env), message_id: args.message_id }, env, fetchImpl);
}

export async function findThreadMessages(args, env, fetchImpl = fetch) {
  const threadId = String(args.thread_id || "");
  if (!/^\d{1,30}$/.test(threadId)) throw new Error("A Zoho numeric thread_id is required");
  const { messages } = await searchMail({ query: args.query, limit: 25 }, env, fetchImpl);
  return {
    conversation_reference: `zoho-thread:${threadId}`,
    complete: false,
    messages: messages.filter(message => String(message.threadId) === threadId)
  };
}

export async function createDraft(args, env, fetchImpl = fetch) {
  const accountId = required("ZOHO_MAIL_ACCOUNT_ID", env);
  const to = typeof args.to === "string" ? args.to.trim() : "";
  if (to.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(to) || args.cc || args.bcc) {
    throw new Error("Enter one recipient address. CC and BCC are disabled.");
  }
  if (typeof args.subject !== "string" || !args.subject.trim() || args.subject.length > 250 || /[\r\n]/.test(args.subject) ||
      typeof args.body !== "string" || !args.body.trim() || args.body.length > 30000) {
    throw new Error("Enter a subject and draft body within the allowed lengths.");
  }
  const payload = {
    mode: "draft",
    fromAddress: required("ZOHO_MAIL_FROM_ADDRESS", env),
    toAddress: to,
    subject: String(args.subject),
    content: String(args.body),
    mailFormat: "plaintext",
    askReceipt: "no"
  };
  const result = await zohoRequest(`/accounts/${encodeURIComponent(accountId)}/messages`, env, {
    method: "POST",
    body: JSON.stringify(payload)
  }, fetchImpl);
  return { status: "draft_saved", draft: result.data || result };
}

export function resetTokenCacheForTests() {
  cachedAccessToken = null;
}

