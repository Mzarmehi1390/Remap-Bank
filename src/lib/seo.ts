// Shared canonical URL helper for non-CMS routes.
// The root route loader stores the configured public base URL as the 4th
// element of its loader data. Route head functions read it from `matches`.
const DEFAULT_BASE_URL = "https://remapbank.ir";

type RootMatchLike = { routeId?: string; loaderData?: unknown };

export function siteBaseUrlFromMatches(matches: readonly RootMatchLike[] | undefined): string {
  const root = matches?.find((m) => m.routeId === "__root__");
  const data = root?.loaderData;
  const base = Array.isArray(data) && typeof data[3] === "string" ? data[3] : DEFAULT_BASE_URL;
  return base.replace(/\/+$/, "");
}
