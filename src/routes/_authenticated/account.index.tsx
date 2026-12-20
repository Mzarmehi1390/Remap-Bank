import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { mobileSchema, nameSchema, passwordSchema } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/account/")({ component: ProfilePage });

function ProfilePage() {
  const { profile, user, updateProfile, changePassword: changePw } = useAuth();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "" });

  useEffect(() => {
    setName(profile?.full_name ?? "");
    setMobile(profile?.mobile ?? "");
  }, [profile]);

  async function save(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const n = nameSchema.safeParse(name);
    if (!n.success) return void toast.error(n.error.issues[0]?.message);
    let m: string | null = null;
    if (mobile.trim()) {
      const r = mobileSchema.safeParse(mobile);
      if (!r.success) return void toast.error(r.error.issues[0]?.message);
      m = r.data;
    }
    setBusy(true);
    try {
      await updateProfile(n.data, m);
      toast.success("پروفایل ذخیره شد");
    } catch (e) {
      toast.error((e as Error).message || "ذخیره ناموفق بود");
    }
    setBusy(false);
  }

  async function changePassword(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!pw.current) return void toast.error("رمز فعلی را وارد کنید");
    const p = passwordSchema.safeParse(pw.next);
    if (!p.success) return void toast.error(p.error.issues[0]?.message);
    if (!user?.email) return void toast.error("ایمیل حساب کاربری یافت نشد");
    setBusy(true);
    try {
      await changePw(pw.current, p.data);
      toast.success("رمز عبور تغییر کرد");
      setPw({ current: "", next: "" });
    } catch (e) {
      toast.error((e as Error).message || "تغییر رمز ناموفق بود");
    }
    setBusy(false);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={save} className="card-tech space-y-4 p-6">
        <div className="flex items-center gap-3 border-b border-border pb-3">
          <span className="font-mono text-xs font-semibold text-primary">01</span>
          <h2 className="font-display text-lg font-bold">اطلاعات شخصی</h2>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-email">ایمیل</Label>
          <Input
            id="pf-email"
            value={user?.email ?? ""}
            disabled
            dir="ltr"
            className="rounded-none border-ink/30 bg-surface font-mono text-xs"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-name">نام و نام خانوادگی</Label>
          <Input
            id="pf-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-none border-ink/40 bg-background"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-mobile">موبایل</Label>
          <Input
            id="pf-mobile"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            dir="ltr"
            inputMode="numeric"
            placeholder="09xxxxxxxxx"
            className="rounded-none border-ink/40 bg-background"
          />
        </div>
        <Button disabled={busy} className="rounded-none">
          ذخیره
        </Button>
      </form>
      <form onSubmit={changePassword} className="card-tech space-y-4 p-6">
        <div className="flex items-center gap-3 border-b border-border pb-3">
          <span className="font-mono text-xs font-semibold text-primary">02</span>
          <h2 className="font-display text-lg font-bold">تغییر رمز عبور</h2>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pw-current">رمز فعلی</Label>
          <Input
            id="pw-current"
            type="password"
            autoComplete="current-password"
            value={pw.current}
            onChange={(e) => setPw({ ...pw, current: e.target.value })}
            dir="ltr"
            className="rounded-none border-ink/40 bg-background"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pw-next">رمز جدید</Label>
          <Input
            id="pw-next"
            type="password"
            autoComplete="new-password"
            value={pw.next}
            onChange={(e) => setPw({ ...pw, next: e.target.value })}
            dir="ltr"
            className="rounded-none border-ink/40 bg-background"
          />
        </div>
        <p className="text-xs text-muted-foreground">حداقل ۸ کاراکتر.</p>
        <Button disabled={busy} variant="outline" className="rounded-none border-ink">
          تغییر رمز
        </Button>
      </form>
    </div>
  );
}
