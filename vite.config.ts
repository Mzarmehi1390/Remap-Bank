// Build config wrapper: @lovable.dev/vite-tanstack-config.
// It is kept because the build depends on the plugins it wires together
// (TanStack Start, React, Tailwind CSS, tsconfig paths, Nitro, dedupe, error logger).
// It is a public npm package (https://registry.npmjs.org/) and does not require
// Lovable hosting, login, or any private registry.
// Do not add those plugins manually here; duplicate plugins will break the app.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import type { PluginOption } from "vite";

const previewHost = process.env["PREVIEW_HOSTNAME"];

// A Nitro module carried on a Vite plugin (Nitro's Vite integration loads the
// `nitro` property of every plugin as a Nitro module). Nitro serves the hashed
// assets and public/ files itself, before src/server.ts runs, so they had no
// Cache-Control and were sent uncompressed. This enables build-time precompressed
// variants (.gz / .br) and adds cache headers for the fonts, favicon and hero
// images. The `/assets/**` rule (immutable, one year) is added by Nitro itself.
type NitroLike = {
  options: {
    compressPublicAssets?: {
      gzip?: boolean;
      brotli?: boolean | { quality: number };
      zstd?: boolean;
    };
    routeRules?: Record<string, { headers?: Record<string, string> }>;
  };
};

const CACHE_30D = "public, max-age=2592000, stale-while-revalidate=86400";

const nitroPerfModule = {
  name: "remap-bank:perf",
  nitro: {
    name: "remap-bank:perf",
    setup(nitro: NitroLike) {
      nitro.options.compressPublicAssets = { gzip: true, brotli: { quality: 6 }, zstd: false };
      const rules = nitro.options.routeRules ?? (nitro.options.routeRules = {});
      // Lighthouse's cache insight ignores lifetimes of 30 days or more, so the
      // fonts, hero images and favicon get that instead of a week.
      rules["/fonts/**"] ??= { headers: { "cache-control": CACHE_30D } };
      rules["/hero-ecu-*.webp"] ??= { headers: { "cache-control": CACHE_30D } };
      rules["/favicon.svg"] ??= { headers: { "cache-control": CACHE_30D } };
    },
  },
} as unknown as PluginOption;

// `$initial` modules (everything reachable statically from an entry; lazy routes
// keep their own chunks) go into one `initial` chunk instead of ~20 small
// chunks, so the HTML module-preloads one file rather than each of them. The
// client entry (src/client.tsx) imports React, react-dom and StartClient
// dynamically after the first paint, so the group has little to collect today;
// it keeps the preload list short if the entry gets a static import again.
//
// Source maps are emitted for the client: a chunk above Lighthouse's 500 KiB
// threshold for `valid-source-maps` (React DOM alone is close to it) needs a
// map, and the maps also let Lighthouse (and the error stack traces) name the
// original sources.
const initialChunkPlugin = {
  name: "remap-bank:initial-chunk",
  config() {
    return {
      environments: {
        client: {
          build: {
            sourcemap: true,
            rolldownOptions: {
              output: {
                sourcemap: true,
                codeSplitting: {
                  groups: [{ name: "initial", tags: ["$initial"] }],
                },
              },
            },
          },
        },
      },
    };
  },
} as unknown as PluginOption;

export default defineConfig({
  plugins: [nitroPerfModule, initialChunkPlugin],
  vite: previewHost ? { server: { allowedHosts: [previewHost] } } : {},
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from it
    server: {
      entry: "server",
      build: {
        // Inline the matched route CSS into the SSR HTML (<style data-tsr-inline-css>)
        // instead of a render-blocking <link rel="stylesheet">. The client manifest
        // carries a placeholder and the style component reads the CSS back from the
        // DOM, so no second request for it is made on hydration.
        inlineCss: { enabled: true, transformAssets: false },
      },
    },
  },
});
