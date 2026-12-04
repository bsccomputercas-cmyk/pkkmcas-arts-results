const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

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

    /* Public delivery for images stored in Cloudflare R2 */
    if (url.pathname.startsWith("/images/") && request.method === "GET") {
      if (!env.IMAGES) return json({ error: "Image storage is not configured" }, 503);
      let key;
      try { key = decodeURIComponent(url.pathname.slice("/images/".length)); }
      catch { return json({ error: "Invalid image path" }, 400); }
      if (!key.startsWith("arts/") || key.includes("..")) return json({ error: "Invalid image path" }, 400);
      const object = await env.IMAGES.get(key);
      if (!object) return new Response("Image not found", { status: 404 });
      const headers = new Headers();
      object.writeHttpMetadata(headers);
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
      headers.set("X-Content-Type-Options", "nosniff");
      return new Response(object.body, { headers });
    }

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

    const imageRoute = url.pathname.match(/^\/api\/images\/([A-Za-z0-9_-]+)$/);
    if (imageRoute && (request.method === "POST" || request.method === "DELETE")) {
      if (!await validToken(request, env.AUTH_SECRET || "")) return json({ error: "Unauthorized" }, 401);
      if (!env.IMAGES) return json({ error: "Image storage is not configured. Create the R2 bucket and deploy again." }, 503);
      const itemId = imageRoute[1];

      if (request.method === "POST") {
        const contentType = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
        if (!["image/webp", "image/jpeg", "image/png"].includes(contentType)) {
          return json({ error: "Only JPG, PNG or WebP images are accepted" }, 415);
        }
        const declaredLength = Number(request.headers.get("Content-Length") || 0);
        if (declaredLength > MAX_IMAGE_BYTES) return json({ error: "Compressed image must be 2 MB or smaller" }, 413);
        const bytes = await request.arrayBuffer();
        if (bytes.byteLength === 0) return json({ error: "Empty image" }, 400);
        if (bytes.byteLength > MAX_IMAGE_BYTES) return json({ error: "Compressed image must be 2 MB or smaller" }, 413);

        const extension = contentType === "image/jpeg" ? "jpg" : contentType === "image/png" ? "png" : "webp";
        const key = `arts/${itemId}/${crypto.randomUUID()}.${extension}`;
        await env.IMAGES.put(key, bytes, {
          httpMetadata: {
            contentType,
            cacheControl: "public, max-age=31536000, immutable"
          }
        });
        return json({ ok: true, key, url: "/images/" + key });
      }

      let body;
      try { body = await request.json(); } catch { return json({ error: "Invalid JSON" }, 400); }
      if (typeof body.key !== "string" || !body.key.startsWith(`arts/${itemId}/`) || body.key.includes("..")) {
        return json({ error: "Invalid image key" }, 400);
      }
      await env.IMAGES.delete(body.key);
      return json({ ok: true });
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
