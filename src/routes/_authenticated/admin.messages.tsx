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
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">پیام‌های تماس</h1>
      {error ? (
        <p className="text-destructive">بارگذاری پیام‌ها ناموفق بود.</p>
      ) : isLoading ? (
        <Skeleton className="h-64" />
      ) : !data?.length ? (
        <p className="text-muted-foreground">پیامی نیست.</p>
      ) : (
        data.map((m) => (
          <div key={m.id} className={`card-tech p-4 ${m.is_read ? "opacity-70" : ""}`}>
            <div className="flex flex-wrap justify-between gap-2 text-sm">
              <b>
                {m.name} {m.subject && `— ${m.subject}`}
              </b>
              <span className="text-xs text-muted-foreground">{formatDate(m.created_at)}</span>
            </div>
            <div className="text-xs text-muted-foreground" dir="ltr">
              {[m.email, m.mobile].filter(Boolean).join(" · ")}
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm">{m.message}</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" onClick={() => toggle(m.id, !m.is_read)}>
                {m.is_read ? "خوانده‌نشده" : "خوانده شد"}
              </Button>
              <Button size="sm" variant="destructive" onClick={() => del(m.id)}>
                حذف
              </Button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
