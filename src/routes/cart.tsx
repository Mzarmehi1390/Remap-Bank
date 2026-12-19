import { createFileRoute, Link } from "@tanstack/react-router";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useCart } from "@/lib/cart-context";
import { useAuth } from "@/lib/auth-context";
import { formatToman, toFa } from "@/lib/format";

export const Route = createFileRoute("/cart")({
  head: () => ({
    meta: [
      { title: "سبد خرید | بانک ریمپ" },
      {
        name: "description",
        content: "سبد خرید فایل‌های ریمپ، داموس و دامپ ایسیو شما در بانک ریمپ.",
      },
      { property: "og:title", content: "سبد خرید | بانک ریمپ" },
      { property: "og:description", content: "بررسی و نهایی‌سازی سفارش فایل‌های ایسیو." },
    ],
  }),
  component: CartPage,
});

function CartPage() {
  const { lines, products, ready, loadingProducts, subtotal, setQuantity, remove, clear, count } =
    useCart();
  const { user } = useAuth();

  if (!ready) {
    return (
      <div className="container-x space-y-3 py-10">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="container-x py-20 text-center">
        <ShoppingCart className="mx-auto size-12 text-muted-foreground" />
        <h1 className="mt-4 text-2xl font-bold">سبد خرید شما خالی است</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          از فروشگاه، فایل موردنظر ایسیو خود را انتخاب کنید.
        </p>
        <Button asChild className="mt-6">
          <Link to="/shop" search={{}}>
            رفتن به فروشگاه
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container-x py-10">
      <h1 className="text-2xl font-bold">سبد خرید ({toFa(count)} مورد)</h1>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          {loadingProducts && products.length === 0
            ? Array.from({ length: lines.length }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full rounded-xl" />
              ))
            : lines.map((l) => {
                const p = products.find((x) => x.id === l.productId);
                if (!p) return null;
                return (
                  <Card key={l.productId}>
                    <CardContent className="flex flex-wrap items-center gap-4 p-4">
                      <div className="size-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.title}
                            className="size-full object-cover"
                            loading="lazy"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-40 flex-1">
                        <Link
                          to="/product/$slug"
                          params={{ slug: p.slug }}
                          className="font-semibold hover:text-primary"
                        >
                          {p.title}
                        </Link>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {p.brand?.name} {p.model ? `• ${p.model}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 rounded-lg border p-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label="کاهش"
                          onClick={() => void setQuantity(l.productId, l.quantity - 1)}
                        >
                          <Minus className="size-4" />
                        </Button>
                        <span className="w-8 text-center num">{toFa(l.quantity)}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label="افزایش"
                          disabled={p.stock != null && l.quantity >= p.stock}
                          onClick={() => void setQuantity(l.productId, l.quantity + 1)}
                        >
                          <Plus className="size-4" />
                        </Button>
                      </div>
                      <div className="w-32 text-left font-semibold num">
                        {formatToman(p.price * l.quantity)}
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="حذف"
                        className="text-destructive"
                        onClick={() => void remove(l.productId)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
          <Button variant="outline" size="sm" onClick={() => void clear()}>
            خالی کردن سبد
          </Button>
        </div>

        <Card className="h-fit lg:sticky lg:top-24">
          <CardContent className="space-y-4 p-5">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">جمع کل</span>
              <span className="font-semibold num">{formatToman(subtotal)}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              کد تخفیف را در مرحله تسویه‌حساب وارد کنید. همه محصولات دیجیتال و بدون هزینه ارسال
              هستند.
            </p>
            <Button asChild className="w-full" size="lg">
              <Link to="/checkout">{user ? "ادامه و تسویه‌حساب" : "ورود و تسویه‌حساب"}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
