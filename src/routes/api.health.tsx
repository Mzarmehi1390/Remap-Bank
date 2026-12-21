import { createFileRoute } from "@tanstack/react-router";
import { dbOne } from "@/lib/db";

export const Route = createFileRoute("/api/health")({
  server: {
    handlers: {
      GET: async () => {
        const start = Date.now();
        let dbOk = false;
        try {
          await dbOne("SELECT 1");
          dbOk = true;
        } catch {
          dbOk = false;
        }
        const status = dbOk ? "ok" : "degraded";
        return new Response(
          JSON.stringify({
            status,
            db: dbOk ? "connected" : "disconnected",
            uptime: process.uptime(),
            timestamp: new Date().toISOString(),
            responseTimeMs: Date.now() - start,
          }),
          {
            status: dbOk ? 200 : 503,
            headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
          },
        );
      },
    },
  },
});
