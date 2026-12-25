import { ChatRoom } from "./room";
import { parseDefaultRooms, sanitizeRoom } from "./protocol";
import { renderWebHtml } from "./web";

export { ChatRoom };

export interface Env {
  CHAT_ROOMS: DurableObjectNamespace<ChatRoom>;
  DEFAULT_ROOMS?: string;
  MAX_MESSAGE_LENGTH?: string;
  ALLOWED_ORIGINS?: string;
  ADMIN_TOKEN?: string;
}

function isOriginAllowed(request: Request, env: Env): boolean {
  const origin = request.headers.get("Origin");
  if (!origin) return true; // native clients without Origin header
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
    "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json(
        {
          ok: true,
          service: "owlchat",
          version: "1.0.0",
          rooms: parseDefaultRooms(env.DEFAULT_ROOMS),
        },
        { headers: { "Cache-Control": "no-store" } },
      );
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
      return new Response(renderWebHtml(rooms), {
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
