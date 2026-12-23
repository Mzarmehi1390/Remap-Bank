import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Check, Loader2, ShieldCheck, Zap, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiRequestPasswordReset } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { signInSchema, signUpSchema, emailSchema } from "@/lib/validation";

// Hand-written instead of a zod schema: this route config ships in the initial
// client chunk on every page, and a schema here pulled zod into that chunk.
type AuthSearch = { redirect?: string | undefined; mode?: "signin" | "signup" | undefined };
function validateAuthSearch(input: Record<string, unknown>): AuthSearch {
  const redirect = input["redirect"];
  const mode = input["mode"];
  return {
    redirect: typeof redirect === "string" && redirect.length <= 200 ? redirect : undefined,
    mode: mode === "signin" || mode === "signup" ? mode : undefined,
  };
}

export const Route = createFileRoute("/auth")({
  validateSearch: validateAuthSearch,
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

const perks = [
  { icon: Zap, title: "دانلود فوری", desc: "بلافاصله پس از پرداخت، فایل در حساب شما آماده است." },
  {
    icon: FileCheck2,
    title: "آرشیو سفارش‌ها",
    desc: "همه فایل‌های خریداری‌شده یک‌جا و همیشه در دسترس.",
  },
  {
    icon: ShieldCheck,
    title: "خرید امن",
    desc: "پرداخت از طریق درگاه زرین‌پال و ثبت کامل تراکنش.",
  },
];

function AuthPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const search = Route.useSearch();

  useEffect(() => {
    if (!loading && user) {
      const r = search.redirect;
      const to =
        r && r.startsWith("/") && !r.startsWith("//") && !r.startsWith("/auth") ? r : "/account";
      void navigate({ to, replace: true });
    }
  }, [user, loading, navigate, search.redirect]);

  return (
    <div className="container-x py-8">
      <div className="grid border-2 border-ink bg-card lg:grid-cols-12">
        {/* Form column */}
        <div className="p-6 sm:p-10 lg:col-span-7">
          <div className="eyebrow flex items-center gap-3">
            <span className="h-px w-8 bg-primary" /> ACCOUNT ACCESS
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold sm:text-4xl">
            حساب کاربری بانک ریمپ
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            برای خرید و دانلود فایل‌ها وارد شوید یا حساب جدید بسازید.
          </p>
          <Tabs defaultValue={search.mode === "signup" ? "signup" : "signin"} className="mt-7">
            <TabsList className="grid w-full grid-cols-2 rounded-none border border-ink/30 bg-background p-0">
              <TabsTrigger
                value="signin"
                className="rounded-none py-2 data-[state=active]:bg-ink data-[state=active]:text-paper"
              >
                ورود
              </TabsTrigger>
              <TabsTrigger
                value="signup"
                className="rounded-none py-2 data-[state=active]:bg-ink data-[state=active]:text-paper"
              >
                ثبت‌نام
              </TabsTrigger>
            </TabsList>
            <TabsContent value="signin" className="pt-5">
              <SignInForm />
            </TabsContent>
            <TabsContent value="signup" className="pt-5">
              <SignUpForm />
            </TabsContent>
          </Tabs>
          <p className="mt-5 text-xs text-muted-foreground">
            با ورود،{" "}
            <Link to="/terms" className="text-primary underline underline-offset-4">
              قوانین و مقررات
            </Link>{" "}
            را می‌پذیرید.
          </p>
        </div>

        {/* Specification panel */}
        <aside className="ink-panel relative flex flex-col justify-between gap-8 overflow-hidden border-t-2 border-ink p-6 sm:p-10 lg:col-span-5 lg:border-t-0 lg:border-r-2">
          <div className="hazard absolute inset-x-0 top-0 h-2 opacity-25" aria-hidden="true" />
          <div className="pt-4">
            <div className="font-mono text-[10px] tracking-[0.24em] text-paper/60" dir="ltr">
              REMAP BANK / MEMBER ACCESS
            </div>
            <p className="mt-4 font-display text-2xl font-bold leading-snug">
              فایل‌های ایسیو،
              <br />
              همیشه در دسترس شما.
            </p>
          </div>
          <ul className="space-y-5">
            {perks.map((p) => (
              <li key={p.title} className="flex gap-4 border-t border-paper/15 pt-4">
                <p.icon className="mt-0.5 size-5 shrink-0 text-primary" strokeWidth={1.6} />
                <div>
                  <div className="text-sm font-semibold">{p.title}</div>
                  <div className="mt-1 text-xs leading-6 text-paper/60">{p.desc}</div>
                </div>
              </li>
            ))}
          </ul>
          <div
            className="flex items-center gap-2 font-mono text-[10px] tracking-widest text-paper/70"
            dir="ltr"
          >
            <Check className="size-3.5 text-primary" /> SECURE SESSION / TLS
          </div>
        </aside>
      </div>
    </div>
  );
}

function SignInForm() {
  const { signIn } = useAuth();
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
    try {
      await signIn(parsed.data.email, parsed.data.password);
      toast.success("خوش آمدید");
    } catch (e) {
      toast.error(friendly((e as Error).message));
    }
    setBusy(false);
  }

  async function onReset() {
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      toast.error("ابتدا ایمیل خود را وارد کنید");
      return;
    }
    setResetting(true);
    try {
      const r = await apiRequestPasswordReset(parsed.data);
      if (!r.mailConfigured) {
        toast.info("سرویس بازیابی رمز با ایمیل هنوز فعال نشده است؛ با پشتیبانی تماس بگیرید.");
      } else {
        toast.success("اگر این ایمیل در سایت ثبت شده باشد، لینک بازیابی ارسال می‌شود.");
      }
    } catch (e) {
      toast.error(friendly((e as Error).message));
    }
    setResetting(false);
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
          className="rounded-none border-ink/40 bg-background"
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
          className="rounded-none border-ink/40 bg-background"
          required
        />
      </div>
      <Button type="submit" className="w-full rounded-none" disabled={busy}>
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
  const { signUp } = useAuth();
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
    try {
      const r = await signUp(parsed.data.fullName, parsed.data.email, parsed.data.password);
      if (r.needsEmailConfirm) toast.success("ثبت‌نام انجام شد. لینک تأیید به ایمیل شما ارسال شد.");
      else toast.success("حساب شما ساخته شد");
    } catch (e) {
      toast.error(friendly((e as Error).message));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="su-name">نام و نام خانوادگی</Label>
        <Input
          id="su-name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className="rounded-none border-ink/40 bg-background"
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
          className="rounded-none border-ink/40 bg-background"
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
          className="rounded-none border-ink/40 bg-background"
          required
        />
        <p className="text-xs text-muted-foreground">حداقل ۸ کاراکتر.</p>
      </div>
      <Button type="submit" className="w-full rounded-none" disabled={busy}>
        {busy && <Loader2 className="size-4 animate-spin" />} ساخت حساب
      </Button>
    </form>
  );
}
