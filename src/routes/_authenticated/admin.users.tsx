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
      <h1 className="text-2xl font-bold">کاربران</h1>
      <Input
        placeholder="جستجوی ایمیل، نام یا موبایل"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        className="max-w-xs"
      />
      {error ? (
        <p className="text-destructive">بارگذاری کاربران ناموفق بود.</p>
      ) : isLoading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="card-tech overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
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
                  <td className="space-x-1 space-x-reverse whitespace-nowrap p-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        run(() => setRole({ data: { userId: u.id, makeAdmin: !u.isAdmin } }))
                      }
                    >
                      {u.isAdmin ? "حذف مدیر" : "مدیر کن"}
                    </Button>
                    <Button
                      size="sm"
                      variant={u.is_active ? "destructive" : "default"}
                      onClick={() =>
                        run(() => setActive({ data: { userId: u.id, isActive: !u.is_active } }))
                      }
                    >
                      {u.is_active ? "غیرفعال" : "فعال"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
