import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, ShieldCheck, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { quoteCart, createOrder, startPayment } from "@/lib/orders.functions";
import { checkoutSchema } from "@/lib/validation";
import { formatToman, toFa } from "@/lib/format";

export const Route = createFileRoute("/checkout")({
  ssr: false,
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
      <div className="container-x py-16">
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="container-x py-20 text-center">
        <h1 className="text-2xl font-bold">سبد خرید خالی است</h1>
        <Button asChild className="mt-6">
          <Link to="/shop" search={{}}>
            رفتن به فروشگاه
          </Link>
        </Button>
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
    <div className="container-x py-10">
      <h1 className="text-2xl font-bold">تسویه‌حساب</h1>
      <form onSubmit={onSubmit} className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardContent className="space-y-4 p-5">
            <h2 className="font-semibold">اطلاعات خریدار</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="c-name">نام و نام خانوادگی</Label>
                <Input
                  id="c-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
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
              />
            </div>
            <p className="flex items-start gap-2 rounded-lg bg-surface p-3 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
              محصولات کاملاً دیجیتال هستند؛ بلافاصله پس از پرداخت موفق، لینک دانلود در بخش «سفارش‌ها
              و دانلودها» فعال می‌شود.
            </p>
          </CardContent>
        </Card>

        <Card className="h-fit lg:sticky lg:top-24">
          <CardContent className="space-y-4 p-5">
            <h2 className="font-semibold">خلاصه سفارش</h2>
            {quoteQuery.isPending ? (
              <Skeleton className="h-28 w-full" />
            ) : quoteQuery.isError ? (
              <p className="text-sm text-destructive">خطا در محاسبه سبد خرید</p>
            ) : (
              <>
                <ul className="space-y-2 text-sm">
                  {q?.lines.map((l) => (
                    <li key={l.productId} className="flex justify-between gap-2">
                      <span className="line-clamp-1">
                        {l.title || "محصول"} × {toFa(l.quantity)}
                      </span>
                      {l.error ? (
                        <span className="flex items-center gap-1 text-xs text-destructive">
                          <TriangleAlert className="size-3" />
                          {l.error}
                        </span>
                      ) : (
                        <span className="num">{formatToman(l.unitPrice * l.quantity)}</span>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <Input
                    placeholder="کد تخفیف"
                    dir="ltr"
                    value={coupon}
                    onChange={(e) => setCoupon(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setAppliedCoupon(coupon.trim().toUpperCase())}
                  >
                    اعمال
                  </Button>
                </div>
                {q?.couponError && <p className="text-xs text-destructive">{q.couponError}</p>}
                {!!q?.discount && <p className="text-xs text-primary">کد تخفیف اعمال شد.</p>}
                <div className="space-y-1 border-t pt-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">جمع اقلام</span>
                    <span className="num">{formatToman(q?.subtotal ?? 0)}</span>
                  </div>
                  {!!q?.discount && (
                    <div className="flex justify-between text-primary">
                      <span>تخفیف</span>
                      <span className="num">- {formatToman(q.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold">
                    <span>مبلغ قابل پرداخت</span>
                    <span className="num">{formatToman(q?.total ?? 0)}</span>
                  </div>
                </div>
                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={submit.isPending || blocking}
                >
                  {submit.isPending && <Loader2 className="size-4 animate-spin" />} پرداخت با
                  زرین‌پال
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
