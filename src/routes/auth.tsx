import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Cpu, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { signInSchema, signUpSchema, emailSchema } from "@/lib/validation";

const searchSchema = z.object({
  redirect: z.string().max(200).optional(),
  mode: z.enum(["signin", "signup"]).optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>) => searchSchema.parse(s),
  head: () => ({
    meta: [
      { title: "ورود و ثبت‌نام | بانک ریمپ" },
      {
        name: "description",
        content: "ورود یا ساخت حساب کاربری در بانک ریمپ برای خرید و دانلود فایل‌های ایسیو.",
      },
      { property: "og:title", content: "ورود و ثبت‌نام | بانک ریمپ" },
      {
        property: "og:description",
        content: "حساب کاربری بانک ریمپ؛ دسترسی به سفارش‌ها و دانلودها.",
      },
    ],
  }),
  component: AuthPage,
});

function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "ایمیل یا رمز عبور اشتباه است";
  if (m.includes("already registered") || m.includes("user already"))
    return "این ایمیل قبلاً ثبت شده است";
  if (m.includes("email not confirmed")) return "ایمیل شما هنوز تأیید نشده است";
  if (m.includes("rate limit") || m.includes("too many"))
    return "تعداد تلاش‌ها زیاد است، کمی بعد دوباره تلاش کنید";
  return message;
}

function AuthPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const search = Route.useSearch();

  useEffect(() => {
    if (!loading && user) {
      const to = search.redirect && search.redirect.startsWith("/") ? search.redirect : "/account";
      void navigate({ to, replace: true });
    }
  }, [user, loading, navigate, search.redirect]);

  return (
    <div className="container-x flex justify-center py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-glow">
            <Cpu />
          </span>
          <h1 className="mt-3 text-2xl font-bold">حساب کاربری بانک ریمپ</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            برای خرید و دانلود فایل‌ها وارد شوید.
          </p>
        </div>
        <Card>
          <CardContent className="p-5">
            <Tabs defaultValue={search.mode === "signup" ? "signup" : "signin"}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="signin">ورود</TabsTrigger>
                <TabsTrigger value="signup">ثبت‌نام</TabsTrigger>
              </TabsList>
              <TabsContent value="signin" className="pt-4">
                <SignInForm />
              </TabsContent>
              <TabsContent value="signup" className="pt-4">
                <SignUpForm />
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
        <p className="mt-4 text-center text-xs text-muted-foreground">
          با ورود،{" "}
          <Link to="/terms" className="text-primary hover:underline">
            قوانین و مقررات
          </Link>{" "}
          را می‌پذیرید.
        </p>
      </div>
    </div>
  );
}

function SignInForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = signInSchema.safeParse({ email, password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "اطلاعات نامعتبر است");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    setBusy(false);
    if (error) toast.error(friendly(error.message));
    else toast.success("خوش آمدید");
  }

  async function onReset() {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      toast.error("ابتدا ایمیل خود را وارد کنید");
      return;
    }
    setResetting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setResetting(false);
    if (error) toast.error(friendly(error.message));
    else toast.success("لینک بازیابی رمز عبور به ایمیل شما ارسال شد");
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="si-email">ایمیل</Label>
        <Input
          id="si-email"
          type="email"
          dir="ltr"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="si-pass">رمز عبور</Label>
        <Input
          id="si-pass"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy && <Loader2 className="size-4 animate-spin" />} ورود
      </Button>
      <Button
        type="button"
        variant="link"
        className="w-full text-xs"
        onClick={() => void onReset()}
        disabled={resetting}
      >
        رمز عبور را فراموش کرده‌اید؟
      </Button>
    </form>
  );
}

function SignUpForm() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = signUpSchema.safeParse({ fullName, email, password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "اطلاعات نامعتبر است");
      return;
    }
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: `${window.location.origin}/account`,
        data: { full_name: parsed.data.fullName },
      },
    });
    setBusy(false);
    if (error) {
      toast.error(friendly(error.message));
      return;
    }
    if (data.session) toast.success("حساب شما ساخته شد");
    else toast.success("ثبت‌نام انجام شد. لینک تأیید به ایمیل شما ارسال شد.");
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="su-name">نام و نام خانوادگی</Label>
        <Input
          id="su-name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="su-email">ایمیل</Label>
        <Input
          id="su-email"
          type="email"
          dir="ltr"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="su-pass">رمز عبور</Label>
        <Input
          id="su-pass"
          type="password"
          dir="ltr"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <p className="text-xs text-muted-foreground">حداقل ۸ کاراکتر.</p>
      </div>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy && <Loader2 className="size-4 animate-spin" />} ساخت حساب
      </Button>
    </form>
  );
}
