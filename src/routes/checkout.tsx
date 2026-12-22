import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowLeft, Loader2, ShieldCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { quoteCart, createOrder, startPayment } from "@/lib/orders.functions";
import { checkoutSchema } from "@/lib/validation";
import { formatToman, toFa } from "@/lib/format";

export const Route = createFileRoute("/checkout")({
  head: () => ({
    meta: [
      { title: "تسویه‌حساب | بانک ریمپ" },
      {
        name: "description",
        content: "نهایی‌سازی سفارش و پرداخت امن فایل‌های ایسیو در بانک ریمپ.",
      },
      { property: "og:title", content: "تسویه‌حساب | بانک ریمپ" },
      { property: "og:description", content: "پرداخت امن از طریق درگاه زرین‌پال." },
    ],
  }),
  component: CheckoutPage,
});

function CheckoutPage() {
  const { user, profile, loading } = useAuth();
  const { lines, clear, ready: cartReady } = useCart();
  const navigate = useNavigate();
  const quote = useServerFn(quoteCart);
  const create = useServerFn(createOrder);
  const pay = useServerFn(startPayment);

  const [coupon, setCoupon] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!loading && !user)
      void navigate({ to: "/auth", search: { redirect: "/checkout" }, replace: true });
  }, [user, loading, navigate]);

  useEffect(() => {
    if (profile) {
      setName((v) => v || profile.full_name || "");
      setMobile((v) => v || profile.mobile || "");
      setEmail((v) => v || profile.email || "");
    }
  }, [profile]);

  const items = lines.map((l) => ({ productId: l.productId, quantity: l.quantity }));
  const quoteQuery = useQuery({
    queryKey: ["quote", items, appliedCoupon],
    queryFn: () =>
      quote({ data: { items, ...(appliedCoupon ? { couponCode: appliedCoupon } : {}) } }),
    enabled: !!user && items.length > 0,
  });

  const submit = useMutation({
    mutationFn: async () => {
      const parsed = checkoutSchema.safeParse({
        customerName: name,
        customerMobile: mobile,
        customerEmail: email,
        note,
        couponCode: appliedCoupon || undefined,
      });
      if (!parsed.success)
        throw new Error(parsed.error.issues[0]?.message ?? "اطلاعات نامعتبر است");
      const order = await create({ data: { ...parsed.data, items } });
      // The server already removed the cart rows; clear the in-memory cart too.
      await clear();
      const res = await pay({ data: { orderId: order.orderId } });
      if (res.alreadyPaid) {
        void navigate({ to: "/account/orders" });
        return;
      }
      if (res.redirectUrl) window.location.href = res.redirectUrl;
    },
    onError: (e: Error) => toast.error(e.message || "ثبت سفارش ناموفق بود"),
  });

  if (loading || !user || !cartReady) {
    return (
      <div className="container-x py-8">
        <div className="mb-6 border-b-2 border-ink pb-4">
          <div className="eyebrow flex items-center gap-3">
            <span className="h-px w-8 bg-primary" /> CHECKOUT / STEP 02
          </div>
          <h1 className="mt-2 font-display text-3xl font-bold">تسویه‌حساب</h1>
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="card-tech p-5">
            <div className="mb-5 flex items-center gap-3 border-b border-border pb-3">
              <span className="font-mono text-xs font-semibold text-primary">01</span>
              <h2 className="font-display text-lg font-bold">اطلاعات خریدار</h2>
            </div>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Skeleton className="h-3.5 w-24 rounded-none" />
                  <Skeleton className="h-9 w-full rounded-none" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-3.5 w-24 rounded-none" />
                  <Skeleton className="h-9 w-full rounded-none" />
                </div>
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-24 rounded-none" />
                <Skeleton className="h-9 w-full rounded-none" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-28 rounded-none" />
                <Skeleton className="h-[90px] w-full rounded-none" />
              </div>
              <p className="flex items-start gap-2 border border-dashed border-ink/30 bg-background p-3 text-xs leading-6 text-muted-foreground">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
                محصولات کاملاً دیجیتال هستند؛ بلافاصله پس از پرداخت موفق، لینک دانلود در بخش
                «سفارش‌ها و دانلودها» فعال می‌شود.
              </p>
            </div>
          </div>
          <aside className="ink-panel h-fit p-5 lg:sticky lg:top-28">
            <div className="mb-4 flex items-center gap-3 border-b border-paper/15 pb-3">
              <span className="font-mono text-xs font-semibold text-paper">02</span>
              <h2 className="font-display text-lg font-bold">خلاصه سفارش</h2>
            </div>
            <Skeleton className="h-28 w-full rounded-none bg-paper/15" />
          </aside>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="container-x flex justify-center py-16">
        <div className="card-tech w-full max-w-lg p-10 text-center">
          <span className="eyebrow">Checkout / 00</span>
          <h1 className="mt-2 font-display text-2xl font-bold">سبد خرید خالی است</h1>
          <Button asChild className="mt-6 rounded-none">
            <Link to="/shop" search={{}}>
              رفتن به فروشگاه <ArrowLeft />
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const q = quoteQuery.data;
  const blocking = q?.lines.some((l) => l.error) ?? false;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (blocking) {
      toast.error("ابتدا موارد مشکل‌دار سبد را اصلاح کنید");
      return;
    }
    submit.mutate();
  }

  return (
    <div className="container-x py-8">
      <div className="mb-6 border-b-2 border-ink pb-4">
        <div className="eyebrow flex items-center gap-3">
          <span className="h-px w-8 bg-primary" /> CHECKOUT / STEP 02
        </div>
        <h1 className="mt-2 font-display text-3xl font-bold">تسویه‌حساب</h1>
      </div>
      <form onSubmit={onSubmit} className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="card-tech p-5">
          <div className="mb-5 flex items-center gap-3 border-b border-border pb-3">
            <span className="font-mono text-xs font-semibold text-primary">01</span>
            <h2 className="font-display text-lg font-bold">اطلاعات خریدار</h2>
          </div>
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="c-name">نام و نام خانوادگی</Label>
                <Input
                  id="c-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="rounded-none border-ink/40 bg-background"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="c-mobile">شماره موبایل</Label>
                <Input
                  id="c-mobile"
                  dir="ltr"
                  inputMode="numeric"
                  placeholder="09121234567"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="rounded-none border-ink/40 bg-background"
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-email">ایمیل (اختیاری)</Label>
              <Input
                id="c-email"
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded-none border-ink/40 bg-background"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="c-note">توضیحات سفارش (اختیاری)</Label>
              <Textarea
                id="c-note"
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="rounded-none border-ink/40 bg-background"
              />
            </div>
            <p className="flex items-start gap-2 border border-dashed border-ink/30 bg-background p-3 text-xs leading-6 text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
              محصولات کاملاً دیجیتال هستند؛ بلافاصله پس از پرداخت موفق، لینک دانلود در بخش «سفارش‌ها
              و دانلودها» فعال می‌شود.
            </p>
          </div>
        </div>

        <aside className="ink-panel h-fit p-5 lg:sticky lg:top-28">
          <div className="mb-4 flex items-center gap-3 border-b border-paper/15 pb-3">
            <span className="font-mono text-xs font-semibold text-paper">02</span>
            <h2 className="font-display text-lg font-bold">خلاصه سفارش</h2>
          </div>
          {quoteQuery.isPending ? (
            <Skeleton className="h-28 w-full rounded-none bg-paper/15" />
          ) : quoteQuery.isError ? (
            <p className="text-sm text-primary">خطا در محاسبه سبد خرید</p>
          ) : (
            <>
              <ul className="space-y-2.5 text-sm">
                {q?.lines.map((l) => (
                  <li key={l.productId} className="flex justify-between gap-2">
                    <span className="line-clamp-1 text-paper/80">
                      {l.title || "محصول"} × {toFa(l.quantity)}
                    </span>
                    {l.error ? (
                      <span className="flex items-center gap-1 text-xs text-primary">
                        <TriangleAlert className="size-3" />
                        {l.error}
                      </span>
                    ) : (
                      <span className="num">{formatToman(l.unitPrice * l.quantity)}</span>
                    )}
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex gap-2">
                <Input
                  placeholder="کد تخفیف"
                  dir="ltr"
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value)}
                  className="rounded-none border-paper/25 bg-paper/10 font-mono text-xs text-paper placeholder:text-paper/40"
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="rounded-none bg-paper text-ink hover:bg-paper/90"
                  onClick={() => setAppliedCoupon(coupon.trim().toUpperCase())}
                >
                  اعمال
                </Button>
              </div>
              {q?.couponError && <p className="mt-2 text-xs text-primary">{q.couponError}</p>}
              {!!q?.discount && <p className="mt-2 text-xs text-primary">کد تخفیف اعمال شد.</p>}
              <div className="mt-4 space-y-1.5 border-t border-paper/15 pt-4 text-sm">
                <div className="flex justify-between text-paper/70">
                  <span>جمع اقلام</span>
                  <span className="num">{formatToman(q?.subtotal ?? 0)}</span>
                </div>
                {!!q?.discount && (
                  <div className="flex justify-between text-primary">
                    <span>تخفیف</span>
                    <span className="num">- {formatToman(q.discount)}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between pt-2 font-display text-lg font-bold">
                  <span>مبلغ قابل پرداخت</span>
                  <span className="num">{formatToman(q?.total ?? 0)}</span>
                </div>
              </div>
              <Button
                type="submit"
                size="lg"
                className="mt-5 w-full rounded-none"
                disabled={submit.isPending || blocking}
              >
                {submit.isPending && <Loader2 className="size-4 animate-spin" />} پرداخت با زرین‌پال
              </Button>
            </>
          )}
        </aside>
      </form>
    </div>
  );
}
