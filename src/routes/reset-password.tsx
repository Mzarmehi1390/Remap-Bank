import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiResetPassword } from "@/lib/api";
import { passwordSchema } from "@/lib/validation";

// Hand-written instead of a zod schema: this route config ships in the initial
// client chunk on every page, and a schema here pulled zod into that chunk.
type ResetSearch = { token?: string | undefined };
function validateResetSearch(input: Record<string, unknown>): ResetSearch {
  const token = input["token"];
  return { token: typeof token === "string" && token.length <= 200 ? token : undefined };
}

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  validateSearch: validateResetSearch,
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
  return <CustomReset token={token} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="container-x flex justify-center py-10 sm:py-16">
      <div className="w-full max-w-md">
        <div className="mb-5">
          <div className="eyebrow flex items-center gap-3">
            <span className="h-px w-8 bg-primary" /> PASSWORD RECOVERY
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold">بازیابی رمز عبور</h1>
          <p className="mt-2 text-sm text-muted-foreground">رمز عبور جدید حساب خود را وارد کنید.</p>
        </div>
        <div className="card-tech border-2 border-ink p-6">{children}</div>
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
          className="rounded-none border-ink/40 bg-background"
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
          className="rounded-none border-ink/40 bg-background"
          required
        />
      </div>
      <Button type="submit" className="w-full rounded-none" disabled={saving}>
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
      <div className="container-x flex justify-center py-10 sm:py-16">
        <div className="w-full max-w-md">
          <div className="mb-5">
            <span className="grid size-11 place-items-center bg-ink text-primary">
              <KeyRound className="size-5" />
            </span>
            <h1 className="mt-4 font-display text-3xl font-bold">تغییر رمز عبور</h1>
            <p className="mt-2 text-sm leading-7 text-muted-foreground">
              برای دریافت لینک بازیابی، در صفحه ورود روی «رمز عبور را فراموش کرده‌اید؟» بزنید. یا
              وارد حساب شوید و از بخش «اطلاعات حساب» رمز را عوض کنید.
            </p>
          </div>
          <div className="card-tech border-2 border-ink p-5 text-center">
            <Button asChild className="w-full rounded-none">
              <Link to="/auth" search={{}}>
                رفتن به صفحه ورود
              </Link>
            </Button>
          </div>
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
