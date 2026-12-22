// Build config wrapper: @lovable.dev/vite-tanstack-config.
// It is kept because the build depends on the plugins it wires together
// (TanStack Start, React, Tailwind CSS, tsconfig paths, Nitro, dedupe, error logger).
// It is a public npm package (https://registry.npmjs.org/) and does not require
// Lovable hosting, login, or any private registry.
// Do not add those plugins manually here; duplicate plugins will break the app.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const previewHost = process.env["PREVIEW_HOSTNAME"];

export default defineConfig({
  vite: previewHost ? { server: { allowedHosts: [previewHost] } } : {},
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from it
    server: { entry: "server" },
  },
});
