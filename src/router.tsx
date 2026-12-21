import { QueryClient, dehydrate, hydrate } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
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
