import { QueryClient, dehydrate, hydrate } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    // After a navigation the router resets or restores the scroll position. On a
    // fresh page load that `scrollTo(0, 0)` ran right after hydration and forced
    // the browser to lay the whole page out synchronously (Lighthouse reported
    // 40-60 ms of forced reflow on every page). A fresh page is already at the
    // top, so only reset the scroll once the user has navigated in the app
    // (the history index is above 0 after a client-side navigation).
    scrollRestoration: ({ location }) => {
      const index = (location.state as { __TSR_index?: unknown } | undefined)?.__TSR_index;
      return typeof index === "number" && index > 0;
    },
    defaultPreloadStaleTime: 0,
    dehydrate: () =>
      ({
        dehydratedState: dehydrate(queryClient, { shouldDehydrateMutation: () => false }),
      }) as any, // eslint-disable-line @typescript-eslint/no-explicit-any
    hydrate: (dehydrated) => {
      if (dehydrated?.dehydratedState) hydrate(queryClient, dehydrated.dehydratedState);
    },
  });

  return router;
};
