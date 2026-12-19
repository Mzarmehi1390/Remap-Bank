// Public origin for links sent to users (payment callback, password reset links).
// Set PUBLIC_URL in production (e.g. https://remapbank.ir). Behind a reverse
// proxy without forwarded host headers the request origin can be wrong, so the
// explicit setting wins when present.
export async function requestOrigin(fallbackRequest?: Request): Promise<string> {
  const configured = process.env["PUBLIC_URL"] || process.env["APP_URL"];
  if (configured && configured.trim()) return configured.trim().replace(/\/+$/, "");
  let req = fallbackRequest;
  if (!req) {
    const { getRequest } = await import("@tanstack/react-start/server");
    req = getRequest();
  }
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const hostHeader = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  return `${proto}://${hostHeader}`;
}
