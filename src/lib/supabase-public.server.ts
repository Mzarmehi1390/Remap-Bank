import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Publishable-key client for public, RLS-respecting reads inside server functions. */
export function createPublicClient() {
  const url = process.env["SUPABASE_URL"]!;
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        const timeout = AbortSignal.timeout(8_000);
        const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
        return fetch(input, { ...init, headers: h, signal });
      },
    },
  });
}

export const IMAGE_BUCKET = "product-images";
export const FILE_BUCKET = "product-files";

/** Resolve signed URLs for product images (bucket is private; anon has SELECT policy). */
export async function signImagePaths(
  client: ReturnType<typeof createPublicClient>,
  paths: (string | null)[],
): Promise<Record<string, string>> {
  const unique = Array.from(new Set(paths.filter((p): p is string => !!p)));
  if (unique.length === 0) return {};
  const { data } = await client.storage.from(IMAGE_BUCKET).createSignedUrls(unique, 60 * 60 * 24 * 6);
  const map: Record<string, string> = {};
  for (const row of data ?? []) if (row.path && row.signedUrl) map[row.path] = row.signedUrl;
  return map;
}
