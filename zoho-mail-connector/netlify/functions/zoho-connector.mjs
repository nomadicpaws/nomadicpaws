import { metadata, register, authorize, token, requireAccess } from "../../src/oauth.mjs";
import { handleMcp, TOOLS } from "../../src/mcp.mjs";
import { createHash, randomUUID } from "node:crypto";

const json = (value, status = 200, headers = {}) => new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });

export default async (request) => {
  const env = process.env;
  const url = new URL(request.url);
  const route = url.searchParams.get("route") || url.pathname.replace(/^\//, "");
  if (!env.CONNECTOR_BASE_URL || !env.CONNECTOR_AUTH_SECRET || !env.CONNECTOR_ACCESS_CODE) return json({ error: "Connector is not configured" }, 503);
  if (["oauth-authorization-server", ".well-known/oauth-authorization-server"].includes(route)) return json(metadata(env));
  if (["oauth-protected-resource", ".well-known/oauth-protected-resource"].includes(route)) return json({ resource: `${env.CONNECTOR_BASE_URL}/mcp`, authorization_servers: [env.CONNECTOR_BASE_URL] });
  if (route === "oauth/register" && request.method === "POST") return register(request, env);
  if (route === "oauth/authorize" && ["GET", "POST"].includes(request.method)) return authorize(request, env);
  if (route === "oauth/token" && request.method === "POST") return token(request, env);
  if (route === "mcp") {
    let actor;
    try { actor = requireAccess(request, env); } catch { return json({ error: "unauthorized" }, 401, { "www-authenticate": `Bearer resource_metadata=\"${env.CONNECTOR_BASE_URL}/.well-known/oauth-protected-resource\"` }); }
    if (request.method === "GET") return new Response(null, { status: 405, headers: { allow: "POST" } });
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST" } });
    let message;
    try { message = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
    const response = await handleMcp(message, env);
    if (message?.method === "tools/call") {
      const tool = TOOLS.find(entry => entry.name === message.params?.name)?.name ?? "prohibited";
      console.info(JSON.stringify({
        event: "zoho_mail_tool", timestamp: new Date().toISOString(), requestId: randomUUID(),
        actor: actor.sub, session: createHash("sha256").update(actor.nonce || "").digest("hex").slice(0, 16),
        tool, outcome: response?.error ? "error" : "success"
      }));
    }
    return response ? json(response) : new Response(null, { status: 202 });
  }
  return json({ error: "not_found" }, 404);
};
