import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/lib/format";
import { apiAdminDeleteMessage, apiAdminListMessages, apiAdminSetMessageRead } from "@/lib/api";

export const Route = createFileRoute("/_authenticated/admin/messages")({
  component: AdminMessages,
});

function AdminMessages() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-messages"],
    queryFn: apiAdminListMessages,
  });
  async function toggle(id: string, is_read: boolean): Promise<void> {
    try {
      await apiAdminSetMessageRead(id, is_read);
    } catch {
      return void toast.error("ناموفق");
    }
    qc.invalidateQueries({ queryKey: ["admin-messages"] });
  }
  async function del(id: string): Promise<void> {
    if (!confirm("حذف پیام؟")) return;
    try {
      await apiAdminDeleteMessage(id);
    } catch {
      return void toast.error("ناموفق");
    }
    qc.invalidateQueries({ queryKey: ["admin-messages"] });
  }
  return (
    <div className="space-y-5">
      <div className="border-b-2 border-ink pb-4">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> INBOX / 06
        </div>
        <h1 className="mt-1.5 font-display text-3xl font-bold">پیام‌های تماس</h1>
      </div>
      {error ? (
        <p className="text-destructive">بارگذاری پیام‌ها ناموفق بود.</p>
      ) : isLoading ? (
        <Skeleton className="h-64 rounded-none" />
      ) : !data?.length ? (
        <div className="card-tech p-8 text-center text-muted-foreground">پیامی نیست.</div>
      ) : (
        <div className="space-y-3">
          {data.map((m) => (
            <div
              key={m.id}
              className={`card-tech p-4 ${m.is_read ? "opacity-65" : "border-s-4 border-s-primary"}`}
            >
              <div className="flex flex-wrap justify-between gap-2 text-sm">
                <b className="font-display">
                  {m.name}{" "}
                  {m.subject && <span className="font-sans font-normal">— {m.subject}</span>}
                </b>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {formatDate(m.created_at)}
                </span>
              </div>
              <div className="mt-1 font-mono text-[11px] text-muted-foreground" dir="ltr">
                {[m.email, m.mobile].filter(Boolean).join(" · ")}
              </div>
              <p className="mt-3 whitespace-pre-wrap border-t border-dashed border-border pt-3 text-sm leading-7">
                {m.message}
              </p>
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-none border-ink"
                  onClick={() => toggle(m.id, !m.is_read)}
                >
                  {m.is_read ? "خوانده‌نشده" : "خوانده شد"}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  className="rounded-none"
                  onClick={() => del(m.id)}
                >
                  حذف
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
