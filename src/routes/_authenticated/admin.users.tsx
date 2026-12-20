import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { adminSetUserActive, adminSetUserRole } from "@/lib/orders.functions";
import { apiAdminListUsers } from "@/lib/api";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/users")({ component: AdminUsers });

function AdminUsers() {
  const qc = useQueryClient();
  const setRole = useServerFn(adminSetUserRole);
  const setActive = useServerFn(adminSetUserActive);
  const [q, setQ] = useState("");
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-users", q],
    queryFn: () => apiAdminListUsers(q),
  });

  async function run(fn: () => Promise<unknown>) {
    try {
      await fn();
      toast.success("انجام شد");
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="border-b-2 border-ink pb-4">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> USERS / 04
        </div>
        <h1 className="mt-1.5 font-display text-3xl font-bold">کاربران</h1>
      </div>
      <Input
        aria-label="جستجوی کاربر"
        placeholder="جستجوی ایمیل، نام یا موبایل"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="max-w-xs rounded-none border-ink/40 bg-card"
      />
      {error ? (
        <p className="text-destructive">بارگذاری کاربران ناموفق بود.</p>
      ) : isLoading ? (
        <Skeleton className="h-64 rounded-none" />
      ) : (
        <div className="card-tech overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-ink/30 font-mono text-[11px] text-muted-foreground">
              <tr>
                <th className="p-3 text-right">نام</th>
                <th className="text-right">ایمیل</th>
                <th className="text-right">موبایل</th>
                <th className="text-right">عضویت</th>
                <th className="text-right">وضعیت</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data?.map((u) => (
                <tr key={u.id} className="border-t border-border">
                  <td className="p-3">
                    {u.full_name ?? "—"} {u.isAdmin && <Badge className="mr-1">مدیر</Badge>}
                  </td>
                  <td dir="ltr" className="text-right">
                    {u.email}
                  </td>
                  <td dir="ltr" className="text-right">
                    {u.mobile ?? "—"}
                  </td>
                  <td className="text-xs">{formatDate(u.created_at, false)}</td>
                  <td>
                    {u.is_active ? "فعال" : <span className="text-destructive">غیرفعال</span>}
                  </td>
                  <td className="whitespace-nowrap p-2">
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-none border-ink/40"
                        onClick={() =>
                          run(() => setRole({ data: { userId: u.id, makeAdmin: !u.isAdmin } }))
                        }
                      >
                        {u.isAdmin ? "حذف مدیر" : "مدیر کن"}
                      </Button>
                      <Button
                        size="sm"
                        variant={u.is_active ? "destructive" : "default"}
                        className="rounded-none"
                        onClick={() =>
                          run(() => setActive({ data: { userId: u.id, isActive: !u.is_active } }))
                        }
                      >
                        {u.is_active ? "غیرفعال" : "فعال"}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {!data?.length && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    کاربری یافت نشد.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
