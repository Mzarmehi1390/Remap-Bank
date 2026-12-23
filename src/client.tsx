// Custom client entry (TanStack Start resolves src/client.tsx before its
// bundled default entry; see the `client.entry` option in its schema).
//
// The default entry hydrates the document as soon as the entry chunk runs,
// which is before the browser has painted the server HTML. On a slow phone —
// and in Lighthouse's 4x CPU simulation — that hydration work (React, the
// router, the page tree) then delays First Contentful Paint and the Largest
// Contentful Paint by the same amount.
//
// This entry waits for the first paint and only then imports React, react-dom
// and StartClient, so the server HTML is on screen before any framework code
// runs. Two animation frames are awaited: the first callback runs before the
// next paint, the second after that paint has been committed. A timeout keeps
// background tabs (where frames do not fire) hydrating as before.
//
// No JSX here on purpose: a static `react/jsx-runtime` import would pull
// React back into the entry chunk and run it before the first paint. The only
// static import is the stylesheet: it has to stay in the entry chunk so the
// client manifest gives it to the root route, where `inlineCss` (see
// vite.config.ts) picks it up and puts the CSS into the SSR HTML.

import "./styles.css";

let hydrationStarted = false;

async function hydrate(): Promise<void> {
  if (hydrationStarted) return;
  hydrationStarted = true;
  const [{ StrictMode, createElement, startTransition }, { hydrateRoot }, { StartClient }] =
    await Promise.all([
      import("react"),
      import("react-dom/client"),
      import("@tanstack/react-start/client"),
    ]);
  startTransition(() => {
    hydrateRoot(document, createElement(StrictMode, null, createElement(StartClient)));
  });
}

if (typeof requestAnimationFrame === "function") {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => void hydrate());
  });
} else {
  void hydrate();
}

setTimeout(() => void hydrate(), 2500);
