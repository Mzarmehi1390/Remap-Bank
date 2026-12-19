import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      const target = `${location.pathname}${location.searchStr ?? ""}`;
      throw redirect({
        to: "/auth",
        search: {
          redirect: target.startsWith("/") && !target.startsWith("/auth") ? target : undefined,
        },
      });
    }
    return { user: data.user };
  },
  component: () => <Outlet />,
});
