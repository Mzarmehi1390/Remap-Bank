import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { mobileSchema, nameSchema, passwordSchema } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/account/")({ component: ProfilePage });

function ProfilePage() {
  const { profile, user, refreshProfile } = useAuth();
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
    const { error } = await supabase.from("profiles").update({ full_name: n.data, mobile: m }).eq("id", user!.id);
    setBusy(false);
    if (error) return void toast.error("ذخیره ناموفق بود");
    toast.success("پروفایل ذخیره شد");
    await refreshProfile();
  }

  async function changePassword(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const p = passwordSchema.safeParse(pw.next);
    if (!p.success) return void toast.error(p.error.issues[0]?.message);
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: p.data, current_password: pw.current } as never);
    setBusy(false);
    if (error) return void toast.error(error.message.includes("current") ? "رمز فعلی اشتباه است" : "تغییر رمز ناموفق بود");
    toast.success("رمز عبور تغییر کرد");
    setPw({ current: "", next: "" });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form onSubmit={save} className="card-tech space-y-4 p-6">
        <h2 className="font-bold">اطلاعات شخصی</h2>
        <div><Label>ایمیل</Label><Input value={user?.email ?? ""} disabled dir="ltr" /></div>
        <div><Label>نام و نام خانوادگی</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><Label>موبایل</Label><Input value={mobile} onChange={(e) => setMobile(e.target.value)} dir="ltr" placeholder="09xxxxxxxxx" /></div>
        <Button disabled={busy}>ذخیره</Button>
      </form>
      <form onSubmit={changePassword} className="card-tech space-y-4 p-6">
        <h2 className="font-bold">تغییر رمز عبور</h2>
        <div><Label>رمز فعلی</Label><Input type="password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} dir="ltr" /></div>
        <div><Label>رمز جدید</Label><Input type="password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} dir="ltr" /></div>
        <Button disabled={busy} variant="outline">تغییر رمز</Button>
      </form>
    </div>
  );
}
