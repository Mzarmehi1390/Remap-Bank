import "./lib/error-capture";

import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";
import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

// Text responses worth compressing (images, downloads and archives are already compressed).
const COMPRESSIBLE_TYPES = [
  "text/",
  "application/json",
  "application/javascript",
  "application/xml",
  "application/xhtml+xml",
  "image/svg+xml",
];
const MIN_COMPRESS_BYTES = 1024;

// Vite emits hashed file names under these prefixes, so they can be cached forever.
const IMMUTABLE_PREFIXES = ["/assets/", "/_build/"];
const STATIC_FILES = ["/favicon.svg", "/favicon.ico"];
// Lighthouse's cache insight only ignores lifetimes of 30 days or more.
const STATIC_CACHE = "public, max-age=2592000, stale-while-revalidate=86400";

function cacheControlFor(pathname: string): string | null {
  if (IMMUTABLE_PREFIXES.some((p) => pathname.startsWith(p)))
    return "public, max-age=31536000, immutable";
  if (pathname.startsWith("/fonts/")) return STATIC_CACHE;
  if (STATIC_FILES.includes(pathname) || /^\/hero-ecu-[\w-]+\.webp$/.test(pathname))
    return STATIC_CACHE;
  return null;
}

function responseHeaders(response: Response, request: Request): Headers {
  const headers = new Headers(response.headers);
  if (!headers.has("X-Content-Type-Options")) headers.set("X-Content-Type-Options", "nosniff");
  if (!headers.has("X-Frame-Options")) headers.set("X-Frame-Options", "SAMEORIGIN");
  if (!headers.has("Referrer-Policy"))
    headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (!headers.has("Permissions-Policy"))
    headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (!headers.has("Cross-Origin-Opener-Policy"))
    headers.set("Cross-Origin-Opener-Policy", "same-origin");
  const proto =
    request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.replace(":", "");
  if (proto === "https" && !headers.has("Strict-Transport-Security"))
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  if (!headers.has("Cache-Control")) {
    const cache = cacheControlFor(new URL(request.url).pathname);
    if (cache) headers.set("Cache-Control", cache);
  }
  return headers;
}

function acceptedEncoding(header: string): "br" | "gzip" | null {
  const value = header.toLowerCase();
  if (/(^|,)\s*br\s*(;|,|$)/.test(value)) return "br";
  if (/(^|,)\s*gzip\s*(;|,|$)/.test(value)) return "gzip";
  return null;
}

// Compresses text responses (brotli or gzip) and adds the security and cache
// headers. Without this, HTML, JS, CSS and JSON were sent to the browser
// uncompressed, which dominated the mobile Lighthouse timings.
async function finalizeResponse(response: Response, request: Request): Promise<Response> {
  const headers = responseHeaders(response, request);
  const contentType = (headers.get("content-type") ?? "").toLowerCase();
  const encoding = acceptedEncoding(request.headers.get("accept-encoding") ?? "");
  if (
    encoding === null ||
    response.body === null ||
    request.method === "HEAD" ||
    response.status === 204 ||
    response.status === 304 ||
    headers.has("content-encoding") ||
    !COMPRESSIBLE_TYPES.some((t) => contentType.includes(t))
  ) {
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  const raw = new Uint8Array(await response.arrayBuffer());
  if (raw.byteLength < MIN_COMPRESS_BYTES) {
    return new Response(raw, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  const body =
    encoding === "br"
      ? brotliCompressSync(raw, { params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 4 } })
      : gzipSync(raw, { level: 6 });
  headers.set("Content-Encoding", encoding);
  headers.set("Content-Length", String(body.byteLength));
  headers.delete("etag");
  const vary = headers.get("Vary");
  headers.set("Vary", vary ? `${vary}, Accept-Encoding` : "Accept-Encoding");
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const start = Date.now();
    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      const ms = Date.now() - start;
      if (ms > 1000)
        console.warn(`[slow] ${request.method} ${new URL(request.url).pathname} ${ms}ms`);
      if (response.status >= 500)
        console.error(
          `[error] ${request.method} ${new URL(request.url).pathname} ${response.status} ${ms}ms`,
        );
      const normalized = await normalizeCatastrophicSsrResponse(response);
      return await finalizeResponse(normalized, request);
    } catch (error) {
      console.error(error);
      return await finalizeResponse(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
        request,
      );
    }
  },
};
