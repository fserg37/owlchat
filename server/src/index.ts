import { ChatRoom } from "./room";
import { SUPPORTED_LANGS, normalizeLang, parseDefaultRooms, sanitizeRoom } from "./protocol";
import { translateText } from "./translate";
import { renderWebHtml } from "./web";

export { ChatRoom };

export interface Env {
  CHAT_ROOMS: DurableObjectNamespace<ChatRoom>;
  AI?: Ai;
  DEFAULT_ROOMS?: string;
  MAX_MESSAGE_LENGTH?: string;
  ALLOWED_ORIGINS?: string;
  ADMIN_TOKEN?: string;
  SYSTEMS_DEPLOY_TOKEN?: string;
  GITHUB_API_TOKEN?: string;
  GITHUB_REPOSITORY?: string;
  WORKERS_SUBDOMAIN?: string;
  PRODUCTION_URL?: string;
  BUILD_BRANCH?: string;
  BUILD_COMMIT?: string;
}

function isOriginAllowed(request: Request, env: Env): boolean {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  const allowed = env.ALLOWED_ORIGINS?.trim();
  if (!allowed) {
    try {
      const reqHost = new URL(request.url).host;
      return new URL(origin).host === reqHost;
    } catch {
      return false;
    }
  }
  if (allowed === "*") return true;
  const list = allowed.split(",").map((s) => s.trim()).filter(Boolean);
  return list.includes(origin);
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self' https://*.workers.dev ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json(
        {
          ok: true,
          service: "owlchat",
          version: env.BUILD_BRANCH === "1.3.0" ? "1.3.0" : "1.2.7",
          branch: env.BUILD_BRANCH ?? "main",
          commit: env.BUILD_COMMIT ?? null,
          rooms: parseDefaultRooms(env.DEFAULT_ROOMS),
          languages: SUPPORTED_LANGS.length,
          aiBound: Boolean(env.AI),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    if (["/systems", "/systems/election", "/systems/vote", "/systems/activate"].includes(url.pathname)) {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
          },
        });
      }
      if (
        (url.pathname === "/systems" || url.pathname === "/systems/election") &&
        request.method !== "GET"
      ) {
        return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
      }
      if (
        (url.pathname === "/systems/vote" || url.pathname === "/systems/activate") &&
        request.method !== "POST"
      ) {
        return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
      }
      const stub = env.CHAT_ROOMS.get(env.CHAT_ROOMS.idFromName("general"));
      return stub.fetch(new Request(url.toString(), request));
    }

    if (url.pathname === "/translate") {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
          },
        });
      }
      if (request.method !== "POST") {
        return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
      }
      let body: { text?: string; target?: string; source?: string };
      try {
        body = (await request.json()) as { text?: string; target?: string; source?: string };
      } catch {
        return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
      }
      const target = normalizeLang(body.target);
      if (!target || typeof body.text !== "string" || !body.text.trim()) {
        return Response.json({ ok: false, error: "invalid_params" }, { status: 400 });
      }
      const res = await translateText(env, body.text.slice(0, 1000), target, body.source);
      if (!res) {
        return Response.json({ ok: false, error: "translate_failed" }, { status: 502 });
      }
      return Response.json(
        { ok: true, ...res },
        { headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" } },
      );
    }

    if (url.pathname === "/upload") {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
          },
        });
      }
      if (request.method !== "POST") {
        return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
      }
      let body: { room?: string; dataBase64?: string; mime?: string; private?: boolean };
      try {
        body = (await request.json()) as { room?: string; dataBase64?: string; mime?: string; private?: boolean };
      } catch {
        return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
      }
      const room = sanitizeRoom(body.room);
      const stub = env.CHAT_ROOMS.get(env.CHAT_ROOMS.idFromName(room));
      const doUrl = new URL(`/upload?room=${encodeURIComponent(room)}`, request.url);
      const resp = await stub.fetch(
        new Request(doUrl.toString(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dataBase64: body.dataBase64, mime: body.mime, private: Boolean(body.private) }),
        }),
      );
      const out = await resp.text();
      return new Response(out, {
        status: resp.status,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store",
        },
      });
    }

    if (url.pathname.startsWith("/img/") && request.method === "GET") {
      const parts = url.pathname.slice(5).split("/");
      const room = sanitizeRoom(decodeURIComponent(parts[0] ?? "general"));
      const rawId = parts[1] ?? "";
      const m = rawId.match(/^([a-f0-9]{12,32})(?:\.(?:jpg|jpeg|png|webp|gif))?$/i);
      if (!m) {
        return new Response("Invalid image id", { status: 400 });
      }
      const id = m[1].toLowerCase();
      const key = url.searchParams.get("k") ?? "";
      const stub = env.CHAT_ROOMS.get(env.CHAT_ROOMS.idFromName(room));
      const doUrl = new URL(`/img/?room=${encodeURIComponent(room)}&id=${encodeURIComponent(id)}`, request.url);
      if (key) doUrl.searchParams.set("k", key);
      return stub.fetch(new Request(doUrl.toString(), { method: "GET" }));
    }

    if (url.pathname === "/ws") {
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return new Response("Expected WebSocket upgrade", { status: 426 });
      }
      if (!isOriginAllowed(request, env)) {
        return new Response("Origin not allowed", { status: 403 });
      }
      const room = sanitizeRoom(url.searchParams.get("room"));
      const id = env.CHAT_ROOMS.idFromName(room);
      const stub = env.CHAT_ROOMS.get(id);
      const forwardUrl = new URL(request.url);
      forwardUrl.searchParams.set("room", room);
      return stub.fetch(new Request(forwardUrl.toString(), request));
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      const rooms = parseDefaultRooms(env.DEFAULT_ROOMS);
      return new Response(renderWebHtml(rooms, env.BUILD_BRANCH ?? "1.2"), {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          ...SECURITY_HEADERS,
        },
      });
    }

    return new Response("Not found", { status: 404 });
  },
};
