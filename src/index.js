const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});

function b64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromB64url(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function sign(payload, secret) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload))));
}
async function validToken(request, secret) {
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return false;
  const token = header.slice(7).split(".");
  if (token.length !== 2) return false;
  const expected = await sign(token[0], secret);
  if (expected !== token[1]) return false;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(token[0])));
    return payload.exp > Math.floor(Date.now() / 1000) && payload.role === "admin";
  } catch { return false; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/login" && request.method === "POST") {
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
      if (!env.ADMIN_PASSWORD || !env.AUTH_SECRET) return json({ error: "Server secrets are not configured" }, 500);
      if (typeof body.password !== "string" || body.password !== env.ADMIN_PASSWORD) {
        return json({ error: "Invalid password" }, 401);
      }
      const payload = b64url(new TextEncoder().encode(JSON.stringify({
        role: "admin", exp: Math.floor(Date.now() / 1000) + 8 * 60 * 60
      })));
      return json({ token: payload + "." + await sign(payload, env.AUTH_SECRET) });
    }

    if (url.pathname === "/api/data" && request.method === "GET") {
      const row = await env.DB.prepare("SELECT data FROM app_state WHERE id = 1").first();
      let items = [];
      if (row?.data) {
        try { items = JSON.parse(row.data); } catch { items = []; }
      }
      return json({ items: Array.isArray(items) ? items : [] });
    }

    if (url.pathname === "/api/data" && request.method === "PUT") {
      if (!await validToken(request, env.AUTH_SECRET || "")) return json({ error: "Unauthorized" }, 401);
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
      if (!Array.isArray(body.items)) return json({ error: "Expected items array" }, 400);
      if (JSON.stringify(body.items).length > 500000) return json({ error: "Data is too large" }, 413);
      await env.DB.prepare(
        "INSERT INTO app_state (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data"
      ).bind(JSON.stringify(body.items)).run();
      return json({ ok: true });
    }

    if (url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
    return env.ASSETS.fetch(request);
  }
};
