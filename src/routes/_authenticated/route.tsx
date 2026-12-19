import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { apiAuthMe } from "@/lib/api";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const me = await apiAuthMe().catch(() => null);
    if (!me) {
      const target = `${location.pathname}${location.searchStr ?? ""}`;
      throw redirect({
        to: "/auth",
        search: {
          redirect: target.startsWith("/") && !target.startsWith("/auth") ? target : undefined,
        },
      });
    }
    return { user: { id: me.id, email: me.email } };
  },
  component: () => <Outlet />,
});
