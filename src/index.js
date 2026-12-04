const json = (data, status = 200, extraHeaders = {}) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders }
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
  if (typeof secret !== "string" || secret.length < 32) return false;
  const header = request.headers.get("Authorization") || "";
  if (!header.startsWith("Bearer ")) return false;
  const token = header.slice(7).split(".");
  if (token.length !== 2) return false;
  const expected = await sign(token[0], secret);
  if (expected.length !== token[1].length) return false;
  let same = true;
  for (let i = 0; i < expected.length; i++) if (expected[i] !== token[1][i]) same = false;
  if (!same) return false;
  try {
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(token[0])));
    return payload.exp > Math.floor(Date.now() / 1000) && payload.role === "admin";
  } catch { return false; }
}
let stateSchemaReady;
async function ensureStateSchema(db) {
  if (!stateSchemaReady) {
    stateSchemaReady = (async () => {
      await db.prepare("CREATE TABLE IF NOT EXISTS app_state (id INTEGER PRIMARY KEY, data TEXT NOT NULL)").run();
      try { await db.prepare("ALTER TABLE app_state ADD COLUMN revision INTEGER NOT NULL DEFAULT 1").run(); }
      catch (error) {
        const columns = await db.prepare("PRAGMA table_info(app_state)").all();
        if (!(columns.results || []).some(column => column.name === "revision")) throw error;
      }
      await db.prepare("INSERT OR IGNORE INTO app_state (id, data, revision) VALUES (1, '[]', 1)").run();
    })().catch(error => { stateSchemaReady = null; throw error; });
  }
  return stateSchemaReady;
}

async function clientKey(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  return b64url(new Uint8Array(digest));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/login" && request.method === "POST") {
      if (!env.ADMIN_PASSWORD || typeof env.AUTH_SECRET !== "string" || env.AUTH_SECRET.length < 32) {
        return json({ error: "Server authentication secrets are missing or too weak. Contact the administrator." }, 503);
      }
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
      if (typeof body.password !== "string" || body.password.length > 256) return json({ error: "Invalid password" }, 401);

      const key = await clientKey(request);
      await env.DB.prepare(`CREATE TABLE IF NOT EXISTS admin_login_attempts (
        ip_hash TEXT PRIMARY KEY, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL
      )`).run();
      await env.DB.prepare(`INSERT INTO admin_login_attempts (ip_hash, window_start, attempts)
        VALUES (?, unixepoch(), 1)
        ON CONFLICT(ip_hash) DO UPDATE SET
          attempts = CASE WHEN window_start < unixepoch() - 900 THEN 1 ELSE attempts + 1 END,
          window_start = CASE WHEN window_start < unixepoch() - 900 THEN unixepoch() ELSE window_start END
      `).bind(key).run();
      const attempt = await env.DB.prepare("SELECT attempts, window_start FROM admin_login_attempts WHERE ip_hash = ?").bind(key).first();
      if (attempt && attempt.attempts > 5) {
        const retryAfter = Math.max(1, 900 - (Math.floor(Date.now() / 1000) - attempt.window_start));
        return json({ error: "Too many attempts. Try again later." }, 429, { "Retry-After": String(retryAfter) });
      }
      if (body.password !== env.ADMIN_PASSWORD) return json({ error: "Invalid password" }, 401);
      await env.DB.prepare("DELETE FROM admin_login_attempts WHERE ip_hash = ?").bind(key).run();

      const payload = b64url(new TextEncoder().encode(JSON.stringify({
        role: "admin", exp: Math.floor(Date.now() / 1000) + 8 * 60 * 60
      })));
      return json({ token: payload + "." + await sign(payload, env.AUTH_SECRET) });
    }

    if (url.pathname === "/api/data" && request.method === "GET") {
      await ensureStateSchema(env.DB);
      const row = await env.DB.prepare("SELECT data, revision FROM app_state WHERE id = 1").first();
      let items = [];
      if (row?.data) {
        try { items = JSON.parse(row.data); } catch { return json({ error: "Stored results are invalid" }, 500); }
      }
      return json({ items: Array.isArray(items) ? items : [], revision: Number(row?.revision || 1) });
    }

    if (url.pathname === "/api/data" && request.method === "PUT") {
      await ensureStateSchema(env.DB);
      if (typeof env.AUTH_SECRET !== "string" || env.AUTH_SECRET.length < 32 ||
          !await validToken(request, env.AUTH_SECRET)) return json({ error: "Unauthorized" }, 401);
      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
      if (!Array.isArray(body.items)) return json({ error: "Expected items array" }, 400);
      if (!Number.isSafeInteger(body.revision) || body.revision < 1) return json({ error: "Reload the latest results before saving." }, 400);
      if (body.items.length > 5000) return json({ error: "Too many arts items (maximum 5,000)" }, 413);
      const ids = new Set();
      for (const item of body.items) {
        if (!item || typeof item !== "object" || Array.isArray(item) ||
            typeof item.id !== "string" || !item.id || typeof item.name !== "string" ||
            !item.name.trim() || item.name.length > 200 || ids.has(item.id)) {
          return json({ error: "Each item must have a unique ID and a name of 1–200 characters." }, 400);
        }
        ids.add(item.id);
        for (const place of ["first", "second", "third"]) {
          if (item[place] !== undefined && typeof item[place] !== "string") return json({ error: "Winner names must be text." }, 400);
          const score = item[place + "Score"];
          if (score !== undefined && (!Number.isFinite(Number(score)) || Number(score) < 0 || Number(score) > 100000)) {
            return json({ error: "Scores must be between 0 and 100,000." }, 400);
          }
          const group = item[place + "Group"];
          if (group !== undefined && !["", "1", "2", "3"].includes(String(group))) return json({ error: "Invalid group selection." }, 400);
        }
      }
      const serialized = JSON.stringify(body.items);
      if (serialized.length > 500000) return json({ error: "Data is too large (maximum 500 KB)" }, 413);
      const update = await env.DB.prepare(
        "UPDATE app_state SET data = ?, revision = revision + 1 WHERE id = 1 AND revision = ?"
      ).bind(serialized, body.revision).run();
      if (!update.meta || update.meta.changes !== 1) {
        const current = await env.DB.prepare("SELECT revision FROM app_state WHERE id = 1").first();
        return json({ error: "Another administrator saved first. Latest results were not overwritten; reload and review your changes.", conflict: true, revision: Number(current?.revision || 1) }, 409);
      }
      return json({ ok: true, revision: body.revision + 1 });
    }

    if (url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
    return env.ASSETS.fetch(request);
  }
};
