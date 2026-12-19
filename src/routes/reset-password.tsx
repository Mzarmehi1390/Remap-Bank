import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CUSTOM_BACKEND } from "@/lib/backend";
import { useAuth } from "@/lib/auth-context";
import { apiResetPassword } from "@/lib/api";
import { passwordSchema } from "@/lib/validation";

const searchSchema = z.object({ token: z.string().max(200).optional().catch(undefined) });

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>) => searchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "بازیابی رمز عبور | بانک ریمپ" },
      { name: "description", content: "تعیین رمز عبور جدید برای حساب کاربری بانک ریمپ." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token } = Route.useSearch();
  if (CUSTOM_BACKEND) return <CustomReset token={token} />;
  return <SupabaseReset />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="container-x flex justify-center py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-glow">
            <KeyRound />
          </span>
          <h1 className="mt-3 text-2xl font-bold">بازیابی رمز عبور</h1>
          <p className="mt-1 text-sm text-muted-foreground">رمز عبور جدید حساب خود را وارد کنید.</p>
        </div>
        <Card>
          <CardContent className="p-5">{children}</CardContent>
        </Card>
      </div>
    </div>
  );
}

function NewPasswordForm({
  onSave,
  saving,
}: {
  onSave: (password: string) => Promise<void>;
  saving: boolean;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  async function onSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    const p = passwordSchema.safeParse(password);
    if (!p.success) return void toast.error(p.error.issues[0]?.message ?? "رمز عبور نامعتبر است");
    if (password !== confirm) return void toast.error("تکرار رمز عبور مطابقت ندارد");
    await onSave(p.data);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="rp-pass">رمز عبور جدید</Label>
        <Input
          id="rp-pass"
          type="password"
          dir="ltr"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <p className="text-xs text-muted-foreground">حداقل ۸ کاراکتر.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="rp-confirm">تکرار رمز عبور جدید</Label>
        <Input
          id="rp-confirm"
          type="password"
          dir="ltr"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />
      </div>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving && <Loader2 className="size-4 animate-spin" />} ذخیره رمز جدید
      </Button>
    </form>
  );
}

function CustomReset({ token }: { token: string | undefined }) {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);

  if (!token) {
    return (
      <div className="container-x flex justify-center py-12">
        <div className="w-full max-w-md">
          <div className="mb-6 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-glow">
              <KeyRound />
            </span>
            <h1 className="mt-3 text-2xl font-bold">تغییر رمز عبور</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              برای دریافت لینک بازیابی، در صفحه ورود روی «رمز عبور را فراموش کرده‌اید؟» بزنید. یا
              وارد حساب شوید و از بخش «اطلاعات حساب» رمز را عوض کنید.
            </p>
          </div>
          <Card>
            <CardContent className="flex flex-col gap-3 p-5 text-center">
              <Button asChild className="w-full">
                <Link to="/auth" search={{}}>
                  رفتن به صفحه ورود
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <Shell>
      <NewPasswordForm
        saving={saving}
        onSave={async (password) => {
          setSaving(true);
          try {
            await apiResetPassword(token, password);
            toast.success("رمز عبور با موفقیت تغییر کرد. دوباره وارد شوید.");
            void navigate({ to: "/auth", search: {}, replace: true });
          } catch (e) {
            toast.error((e as Error).message || "تغییر رمز ناموفق بود");
          }
          setSaving(false);
        }}
      />
    </Shell>
  );
}

function SupabaseReset() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [hashError, setHashError] = useState(false);

  // Supabase appends error details to the URL hash when a recovery link is invalid or expired.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (hash.get("error") || hash.get("error_description")) setHashError(true);
  }, []);

  return (
    <Shell>
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : !user || hashError ? (
        <div className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground">
            لینک بازیابی نامعتبر یا منقضی شده است. دوباره درخواست بازیابی رمز دهید.
          </p>
          <Button asChild className="w-full">
            <Link to="/auth" search={{}}>
              بازگشت به صفحه ورود
            </Link>
          </Button>
        </div>
      ) : (
        <NewPasswordForm
          saving={saving}
          onSave={async (password) => {
            setSaving(true);
            try {
              await apiResetPassword("", password);
              toast.success("رمز عبور با موفقیت تغییر کرد");
              // Drop the recovery tokens from the address bar.
              window.history.replaceState(null, "", "/reset-password");
              void navigate({ to: "/account", replace: true });
            } catch (e) {
              toast.error((e as Error).message || "تغییر رمز ناموفق بود");
            }
            setSaving(false);
          }}
        />
      )}
    </Shell>
  );
}
